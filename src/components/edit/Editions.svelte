<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, failed, toast } from '@/state/app.svelte'
  import { change, librarian } from '@/state/edit.svelte'
  import { authedFetch } from '@/lib/api'
  import { librarianService as api, type Edition } from '@/services/librarianService'
  import type { MediaItem } from '@/types'
  import Cover from '@/ui/Cover.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Popover from '@/ui/Popover.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import MediaPicker from '@/components/media/MediaPicker.svelte'
  import EditionForm from './EditionForm.svelte'

  // A book's printings: the ones there are, more of them, one thing's put with another's.
  let { item, onchange }: { item: MediaItem; onchange: () => void } = $props()
  const ref = $derived(item.uuid ?? item.id)
  const latin = (s?: string) => !/[Ѐ-ӿ]/.test(s ?? '')
  let list = $state.raw<Edition[] | null>(null)
  let doing = $state<{ what: 'edit' | 'move'; id: number } | 'add' | 'find' | null>(null)
  let busy = $state(false)
  let same = $state<number[] | null>(null)
  let find = $state({ title: '', author: '' })
  const load = () => authedFetch(`/api/media/${item.id}/editions`).then(async (r) => (list = r.ok ? ((await r.json()).editions ?? []) : []), () => (list = []))
  $effect(() => void load())
  async function act(run: () => Promise<unknown>) {
    busy = true
    try {
      await run()
      doing = null
      await load()
      onchange()
    } catch (e) {
      failed(e)
    }
    busy = false
  }
  async function set(r: ReturnType<typeof change>) {
    const x = await r
    if (!x) return
    doing = null
    if (x === 'sent') return toast(t('suggestionSent'))
    await load()
    onchange()
  }
  const add = (e: Partial<Edition>) => set(change(() => api.addEdition(item.id, e), 'add_edition', ref, e))
  const save = (was: Edition) => (e: Partial<Edition>) => set(change(() => api.updateEdition(item.id, was.id, { ...e, is_primary: was.is_primary }), 'update_edition', `${ref}/${was.id}`, e))
  async function drop(e: Edition) {
    if (librarian() && !(await ask({ title: t('removeEdition'), message: e.title || item.title, confirm: t('delete'), danger: true }))) return
    await set(change(() => api.deleteEdition(item.id, e.id), 'delete_edition', `${ref}/${e.id}`, {}))
  }
  /** What one of them lacks comes from the others, which go. */
  const merge = (keep: Edition) => act(async () => {
    const all = [keep, ...list!.filter((e) => same!.includes(e.id) && e !== keep)]
    const first = <K extends keyof Edition>(k: K) => all.map((e) => e[k]).find((v) => v) as Edition[K] | undefined
    await api.updateEdition(item.id, keep.id, { title: first('title'), publisher: first('publisher'), language: first('language'), published_year: first('published_year'), pages: first('pages'), isbn13: first('isbn13'), isbn10: first('isbn10'), cover_url: first('cover_url'), description: first('description'), is_primary: all.some((e) => e.is_primary) })
    for (const e of all.slice(1)) await api.deleteEdition(item.id, e.id)
    same = null
  })
  const line = (e: Edition) => [e.publisher, e.published_year, e.language?.toUpperCase(), e.pages && t('pagesCount', { count: e.pages })].filter(Boolean).join(' · ')
</script>

<div class="row between wrap">
  <h3>{t('editionsTitle')} <span class="muted nums">{list?.length ?? ''}</span></h3>
  <div class="row">
    <button class="btn small" onclick={() => (doing = 'add')}><Icon name="plus" size={15} />{t('addEdition')}</button>
    {#if librarian()}<Popover menu label={t('more')} icon="more" width={250}>
      <button onclick={() => { doing = 'find'; find = { title: item.title, author: item.author ?? '' } }}><Icon name="search" />{t('autoFindEditions')}</button>
      {#if list?.some((e) => latin(e.title))}<button onclick={() => act(async () => { for (const e of list!.filter((x) => latin(x.title))) await api.rusifyEdition(e.id) })}><Icon name="translate" />{t('rusifyAll')}</button>{/if}
      {#if (list?.length ?? 0) > 1}<button onclick={() => act(async () => { const n = await api.deduplicateEditions(item.id); toast(t('dedupDone', { n })) })}><Icon name="barcode" />{t('dedupIsbn')}</button><button onclick={() => (same = [])}><Icon name="merge" />{t('dedupPick')}</button>{/if}
    </Popover>{/if}
  </div>
</div>
{#if doing === 'find'}
  <form class="card col" onsubmit={(e) => { e.preventDefault(); void act(async () => { const n = await api.autoFindEditions(item.id, find.title.trim() || undefined, find.author.trim() || undefined); toast(t('editionsFound', { n })) }) }}>
    <p class="muted small">OpenLibrary · Google Books · FantLab</p>
    <input class="input" bind:value={find.title} placeholder={t('editionTitle')} aria-label={t('editionTitle')} /><input class="input" bind:value={find.author} placeholder={t('author')} aria-label={t('author')} />
    <div class="row end"><button type="button" class="btn ghost" onclick={() => (doing = null)}>{t('cancel')}</button><button class="btn primary" disabled={busy || !(find.title.trim() || find.author.trim())}>{t(busy ? 'importing' : 'autoFindEditions')}</button></div>
  </form>
{:else if doing === 'add'}<EditionForm label={t('addEdition')} onsave={add} oncancel={() => (doing = null)} />{/if}
{#if same}<div class="card row between small"><span>{t(same.length < 2 ? 'dedupHint' : 'dedupKeep')}</span><button class="btn small" onclick={() => (same = null)}>{t('cancel')}</button></div>{/if}
{#if !list}<Skeleton count={3} />{:else if !list.length}<p class="muted">{t('noEditionsYet')}</p>{/if}
<div class="list">
  {#each list ?? [] as e (e.id)}
    {#if typeof doing === 'object' && doing?.id === e.id}
      {#if doing.what === 'edit'}<EditionForm edition={e} label={t('save')} onsave={save(e)} oncancel={() => (doing = null)} />
      {:else}<div class="card col"><div class="row between"><b>{t('moveEditionTitle')}</b><button class="btn small" onclick={() => (doing = null)}>{t('cancel')}</button></div><p class="muted small">{t('moveEditionHint')}</p><MediaPicker type="book" exclude={item.id} limit={8} onpick={(m) => act(() => api.moveEdition(item.id, e.id, Number(m.id)))} />
        <div><button class="btn small" disabled={busy} onclick={() => act(async () => api.moveEdition(item.id, e.id, await api.createMedia({ type: 'book', title: e.title || item.title, author: item.author })))}><Icon name="plus" size={15} />{t('createBook', { title: e.title || item.title })}</button></div></div>{/if}
    {:else}
      <div class="row one">
        {#if same}<input type="checkbox" aria-label={e.title || item.title} checked={same.includes(e.id)} onchange={() => (same = same!.includes(e.id) ? same!.filter((x) => x !== e.id) : [...same!, e.id])} />{/if}
        <span class="c"><Cover url={e.cover_url} title={e.title || item.title} /></span>
        <span class="grow"><b class="small">{e.title || item.title}</b>{#if e.is_primary}&nbsp;<span class="tag">{t('mainEdition')}</span>{/if}<br /><span class="muted small">{line(e)}</span>{#if e.isbn13 || e.isbn10}<br /><span class="muted tiny nums">ISBN {e.isbn13 || e.isbn10}</span>{/if}</span>
        {#if same}{#if same.length > 1 && same.includes(e.id)}<button class="btn small primary" disabled={busy} onclick={() => merge(e)}>{t('keepThis')}</button>{/if}
        {:else}<Popover menu label="{t('actions')}: {e.title || item.title}" icon="more" width={220}>
          <button onclick={() => (doing = { what: 'edit', id: e.id })}><Icon name="pencil" />{t('edit')}</button>
          {#if librarian()}{#if !e.is_primary}<button onclick={() => act(() => api.updateEdition(item.id, e.id, { ...e, is_primary: true }))}><Icon name="star" />{t('makeMain')}</button>{/if}
            {#if latin(e.title)}<button onclick={() => act(() => api.rusifyEdition(e.id))}><Icon name="translate" />{t('rusify')}</button>{/if}
            <button onclick={() => (doing = { what: 'move', id: e.id })}><Icon name="swap" />{t('moveEditionTitle')}</button>{/if}
          <button class="danger" onclick={() => drop(e)}><Icon name="trash" />{t('delete')}</button>
        </Popover>{/if}
      </div>
    {/if}
  {/each}
</div>

<style>.list { display: grid; gap: 0.3rem; } .one { padding: 0.4rem 0; } .c { width: 40px; flex-shrink: 0; }</style>
