<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { loadMine } from '@/state/library.svelte'
  import { mediaPath } from '@/lib/paths'
  import { connectionService } from '@/services/connectionService'
  import type { FranchisePageData, MediaSummary, SeriesPageData } from '@/types'
  import Cover from '@/ui/Cover.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Dialog from '@/ui/Dialog.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import SeriesEdit from '@/components/edit/SeriesEdit.svelte'
  import { back } from '@/state/router.svelte'
  import { librarian } from '@/state/edit.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Poster from '@/components/media/Poster.svelte'
  import Shelve from '@/components/media/Shelve.svelte'
  import type { CatalogItem } from '@/services/catalogService'

  // A series, in order; or a universe, with the series in it.
  let { id, universe = false }: { id: string; universe?: boolean } = $props()
  let series = $state.raw<SeriesPageData | null>(null)
  let whole = $state.raw<FranchisePageData | null>(null)
  let ready = $state(false)
  let editing = $state(false)
  $effect(() => {
    void loadMine()
    void (universe ? connectionService.getFranchise(id).then((d) => void (whole = d)) : connectionService.getSeries(id).then((d) => void (series = d))).finally(() => (ready = true))
  })
  const item = (m: MediaSummary) => ({ id: String(m.id), uuid: m.uuid, type: m.type, title: m.title, author: m.author ?? '', director: m.director, coverUrl: m.cover_url, year: m.year })
  const role = (r?: string) => (r && r !== 'main' ? t(`role_${r}`) : '')
  const groups = $derived.by(() => {
    const by = new Map<string, FranchisePageData['members']>()
    for (const m of whole?.members ?? []) by.set(m.saga || '', [...(by.get(m.saga || '') ?? []), m])
    return [...by]
  })
</script>

{#if series}
  <div class="page col">
    <div class="col head"><span class="muted small row"><Icon name="library" size={16} />{[t('seriesTitle'), role(series.series.role)].filter(Boolean).join(' · ')}</span><div class="row between"><h1>{series.series.name}</h1>{#if librarian()}<IconButton icon="pencil" label={t('edit')} onclick={() => (editing = true)} />{/if}</div><span class="muted small">{t('seriesEntries', { n: series.items.length })}</span>{#if series.series.description}<p>{series.series.description}</p>{/if}
      {#if series.franchise}<a class="chip" href="/franchise/{series.franchise.uuid}"><Icon name="globe" size={15} />{series.franchise.name}</a>{/if}</div>
    <ol>
      {#each series.items as it (it.media.id)}
        <li><span class="n nums muted">{it.label ? '–' : it.position}</span><a class="c" href={mediaPath(item(it.media))}><Cover url={it.media.cover_url} title={it.media.title} author={it.media.author} /></a>
          <a class="grow" href={mediaPath(item(it.media))}>{#if it.label}<span class="tag">{role(it.label) || it.label}</span><br />{/if}<span class="strong">{it.media.title}</span><br /><span class="muted small">{[it.media.author || it.media.director, it.media.year].filter(Boolean).join(' · ')}</span></a>
          <Shelve item={item(it.media)} /></li>
      {:else}<Empty icon="library" title={t('noEntriesYet')} />{/each}
    </ol>
  </div>
{:else if whole}
  <div class="col wide">
    <div class="col head"><span class="muted small row"><Icon name="globe" size={16} />{t('franchiseTitle')}</span><h1>{whole.franchise.name}</h1><span class="muted small">{t('franchiseWorks', { n: whole.members.length })}</span>{#if whole.franchise.description}<p>{whole.franchise.description}</p>{/if}</div>
    {#if whole.series.length}<div class="row wrap">{#each whole.series as s (s.id)}<a class="chip" href="/series/{s.uuid}"><Icon name="library" size={15} />{s.name}{#if role(s.role)}<span class="tiny">{role(s.role)}</span>{/if}</a>{/each}</div>{/if}
    {#each groups as [saga, members] (saga)}
      <section class="col">{#if saga}<h2>{saga}</h2>{/if}<div class="covers">{#each members as m (m.media.id)}<Poster item={item(m.media) as CatalogItem} typed>{#snippet below()}<span class="muted small cut">{[role(m.role), m.media.year].filter(Boolean).join(' · ')}</span>{/snippet}</Poster>{/each}</div></section>
    {/each}
  </div>
{:else if ready}<Empty icon="library" title={t('itemNotFound')} />{:else}<Skeleton count={5} />{/if}
{#if editing}<Dialog title={t('edit')} width={680} onClose={() => (editing = false)}><SeriesEdit uuid={id} onchange={() => connectionService.getSeries(id).then((d) => (series = d))} ondelete={() => { editing = false; back() }} /></Dialog>{/if}

<style>
  .page { max-width: 720px; margin: 0 auto; }
  .page, .wide { gap: 1.6rem; }
  .head { gap: 0.35rem; }
  .chip { width: fit-content; margin-top: 0.4rem; }
  ol { margin: 0; padding: 0; list-style: none; }
  li { display: flex; align-items: center; gap: 1rem; padding: 0.7rem 0; border-top: 1px solid var(--line); }
  .n { width: 1.6rem; text-align: right; font-weight: 600; }
  .c { width: 56px; flex-shrink: 0; }
</style>
