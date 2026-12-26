<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { app, ask, failed, toast } from '@/state/app.svelte'
  import { page as ownPage } from '@/state/router.svelte'
  import { mediaPath } from '@/lib/paths'
  import { TYPE_META } from '@/lib/typeMeta'
  import { catalogService, type CatalogItem } from '@/services/catalogService'
  import { librarianService } from '@/services/librarianService'
  import { libraryService } from '@/services/libraryService'
  import type { MediaItem } from '@/types'
  import Cover from '@/ui/Cover.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Search from '@/ui/Search.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import MediaEditor from '@/components/edit/MediaEditor.svelte'
  import LinkDialog from '@/components/import/LinkDialog.svelte'
  import SearchDialog from '@/components/import/SearchDialog.svelte'
  import BulkImport from './BulkImport.svelte'
  import NewEntry from './NewEntry.svelte'

  // What the catalogue holds: find, correct, add, and make one of two.
  const at = ownPage()
  let q = $state(at.get('q'))
  let found = $state.raw<CatalogItem[] | null>(null)
  let open = $state<'new' | 'search' | 'link' | 'bulk' | null>(null)
  let editing = $state.raw<MediaItem | null>(null)
  let turn = 0
  async function look() {
    const mine = ++turn
    const s = q.trim()
    at.set({ q: s || null })
    if (!s) return void (found = null)
    const got = await catalogService.getCatalog(s).catch((e) => (failed(e), []))
    if (mine !== turn) return
    found = got
  }
  $effect(() => {
    void q
    const timer = setTimeout(look, 300)
    return () => clearTimeout(timer)
  })
  const edit = (id: string) => ((open = null), libraryService.getItem(id).then((i) => (editing = i ?? null), failed))

  let merging = $state(false)
  let chosen = $state.raw<CatalogItem[]>([])
  let busy = $state(false)
  const has = (i: CatalogItem) => chosen.some((c) => c.id === i.id)
  const choose = (i: CatalogItem) => (chosen = has(i) ? chosen.filter((c) => c.id !== i.id) : [...chosen, i])
  const stop = () => ((merging = false), (chosen = []))
  async function keep(k: CatalogItem) {
    const rest = chosen.filter((c) => c.id !== k.id)
    if (!(await ask({ title: t('mergeEntries'), message: `${rest.map((r) => r.title).join(', ')} → ${k.title}`, confirm: t('merge'), danger: true }))) return
    busy = true
    try {
      for (const d of rest) await librarianService.mergeMedia(k.id, { id: d.id })
      toast(t('mergeIntoDone'))
      app.shelfVersion++
      stop()
    } catch (e) { failed(e) }
    busy = false
    void look()
  }
  const sub = (i: CatalogItem) => [t(TYPE_META[i.type].labelKey), i.type === 'book' ? i.author : i.director || i.author, i.year].filter(Boolean).join(' · ')
</script>

<Search bind:value={q} placeholder={t('searchCatalogPlaceholder')} />
<div class="scroll-x">
  <button class="btn soft" disabled={merging} onclick={() => (open = 'new')}><Icon name="plus" size={16} />{t('addEntry')}</button>
  <button class="btn soft" disabled={merging} onclick={() => (open = 'search')}><Icon name="download" size={16} />{t('importEntry')}</button>
  <button class="btn soft" disabled={merging} onclick={() => (open = 'link')}><Icon name="link" size={16} />{t('importLinkButton')}</button>
  <button class="btn soft" disabled={merging} onclick={() => (open = 'bulk')}><Icon name="film" size={16} />{t('bulkTitle')}</button>
  <button class="btn soft" aria-pressed={merging} onclick={() => (merging ? stop() : (merging = true))}><Icon name={merging ? 'close' : 'merge'} size={16} />{t(merging ? 'cancel' : 'mergeEntries')}</button>
</div>

{#if merging}
  <div class="card col">
    <p class="small">{t(chosen.length < 2 ? 'mergePick' : 'mergeKeep')}</p>
    {#if chosen.length > 1}{#each chosen as c (c.id)}<div class="row"><span class="c"><Cover url={c.coverUrl} title={c.title} /></span><span class="grow"><span class="strong small">{c.title}</span><br /><span class="muted tiny">{sub(c)}</span></span><button class="btn small" disabled={busy} onclick={() => keep(c)}>{t('keepLabel')}</button></div>{/each}{/if}
  </div>
{/if}

{#if q.trim() && !found}<Skeleton count={5} />
{:else if !found}<Empty icon="search" title={t('searchToBegin')} />
{:else if !found.length}<Empty icon="search" title={t('noResults')} />
{:else}
  <div class="list">
    {#each found as i (i.id)}
      {#snippet body()}<span class="c"><Cover url={i.coverUrl} title={i.title} /></span><span class="grow"><span class="strong clamp2">{i.title}</span><span class="muted small cut block">{sub(i)}</span></span>{/snippet}
      <div class="row item">
        {#if merging}<button class="row grow pick" aria-pressed={has(i)} onclick={() => choose(i)}><span class="box" class:on={has(i)}>{#if has(i)}<Icon name="check" size={14} />{/if}</span>{@render body()}</button>
        {:else}<a class="row grow" href={mediaPath(i)}>{@render body()}</a><IconButton icon="pencil" label={t('edit')} onclick={() => edit(i.id)} />{/if}
      </div>
    {/each}
  </div>
{/if}

{#if open === 'new'}<NewEntry onClose={() => (open = null)} onmade={edit} />
{:else if open === 'search'}<SearchDialog onClose={() => (open = null)} onimported={edit} />
{:else if open === 'link'}<LinkDialog onClose={() => (open = null)} onimported={(id, created) => { if (!created) toast(t('importLinkExisting')); void edit(id) }} />
{:else if open === 'bulk'}<BulkImport onClose={() => (open = null)} />{/if}
{#if editing}<MediaEditor item={editing} onClose={(changed) => { editing = null; if (changed) void look() }} />{/if}

<style>
  .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 0.3rem 1.4rem; }
  .item { padding: 0.45rem 0; }
  .row { gap: 0.8rem; }
  .c { width: 42px; flex-shrink: 0; }
  .block { display: block; }
  .pick { text-align: left; }
  .box { display: grid; place-items: center; width: 22px; height: 22px; flex-shrink: 0; border-radius: 7px; border: 2px solid var(--line); }
  .box.on { background: var(--accent); border-color: transparent; color: var(--bg); }
</style>
