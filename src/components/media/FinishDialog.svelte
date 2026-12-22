<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { day, dayToUnix, today } from '@/lib/dates'
  import { libraryService } from '@/services/libraryService'
  import { tagService } from '@/services/tagService'
  import type { MediaItem, TagTaxonomyFacet, TagTaxonomyGroup } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import DateField from '@/ui/DateField.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Stars from '@/ui/Stars.svelte'
  import Editor from '@/components/text/Editor.svelte'
  import Head from './Head.svelte'

  let { item, onClose, onDone }: { item: MediaItem; onClose: () => void; onDone: () => void } = $props()

  const book = $derived(item.type === 'book')
  // svelte-ignore state_referenced_locally
  let rating = $state(item.rating ?? 0)
  let review = $state('')
  // svelte-ignore state_referenced_locally
  let started = $state(day(item.startedAt ?? item.dateAdded ?? ''))
  // svelte-ignore state_referenced_locally
  let finished = $state((item.finishedAt && day(item.finishedAt)) || today())
  let share = $state(true)
  let busy = $state(false)
  let groups = $state<TagTaxonomyGroup[]>([])
  let tags = $state<number[]>([])
  let tagsOpen = $state(false)
  let before = $state(0)

  // svelte-ignore state_referenced_locally
  const { id } = item
  libraryService.getItem(id).then((full) => {
    if (!full) return
    rating = full.rating ?? rating
    review = full.review ?? ''
    started = day(full.startedAt ?? full.dateAdded ?? '')
    if (full.finishedAt) finished = day(full.finishedAt)
  }, () => {})
  tagService.getTaxonomy().then((g) => (groups = g), () => {})
  tagService.getMyVotes(id).then((ids) => (tags = ids), () => {})
  libraryService.getHistory(id).then((e) => (before = e.filter((x) => x.type === 'finished').length), () => {})

  function toggle(f: TagTaxonomyFacet, tag: number) {
    if (tags.includes(tag)) tags = tags.filter((x) => x !== tag)
    else tags = [...(f.multi ? tags : tags.filter((x) => !f.tags.some((y) => y.id === x))), tag]
  }
  async function save() {
    busy = true
    try {
      const end = dayToUnix(finished)
      await libraryService.finish(id, { rating, review, finishedAt: end || undefined, share })
      const start = item.type === 'movie' ? 0 : dayToUnix(started)
      await libraryService.setReadDates(id, { started_at: end && start > end ? 0 : start, finished_at: end })
      await tagService.setMyVotes(id, $state.snapshot(tags)).catch(() => {})
      onDone()
    } catch (e) {
      failed(e)
    }
    busy = false
  }
</script>

<Dialog title={t('shelfDone')} {onClose} action={{ label: busy ? t('saving') : t('save'), run: save, disabled: busy }} width={500}>
  <div class="col">
    <Head {item} />
    {#if before}<p class="accent small">{t(book ? 'rereadHint' : 'rewatchHint', { n: before + 1 })}</p>{/if}
    <div class="row between"><span class="label">{t('rating')}</span><Stars value={rating} size={30} onchange={(v) => (rating = v)} onclear={() => (rating = 0)} /></div>
    <div class="field"><span>{t('yourReview')}</span><Editor bind:value={review} placeholder={t('reviewPlaceholder', { type: t(book ? 'book' : item.type === 'series' ? 'series' : 'film').toLowerCase() })} /></div>
    <div class="dates">
      {#if item.type !== 'movie'}<div class="field"><span>{t(book ? 'dateStarted' : 'dateStartedWatching')}</span><DateField bind:value={started} max={finished || today()} /></div>{/if}
      <div class="field"><span>{t(book ? 'dateRead' : 'dateWatched')}</span><DateField bind:value={finished} min={item.type === 'movie' ? undefined : started || undefined} max={today()} /></div>
    </div>
    {#if groups.length}
      <button class="row between tags" onclick={() => (tagsOpen = !tagsOpen)} aria-expanded={tagsOpen} title={t('tagsInfoTooltip')}>
        <span class="label">{t('tags')}{tags.length ? ` · ${tags.length}` : ''}</span><Icon name={tagsOpen ? 'fold' : 'unfold'} size={16} />
      </button>
      {#if tagsOpen}
        <p class="muted tiny">{t('tagsInfoTooltip')}</p>
        {#each groups as g (g.key)}
          {#each g.facets as f (f.key)}
            <span class="tiny muted">{g.label} · {f.label}</span>
            <div class="row wrap picks">{#each f.tags as tag (tag.id)}<button class="chip" class:picked={tags.includes(tag.id)} style:--c={f.color} onclick={() => toggle(f, tag.id)}>{tag.label}</button>{/each}</div>
          {/each}
        {/each}
      {/if}
    {/if}
    <label class="row between"><span>{t('shareToFeed')}</span><input type="checkbox" role="switch" bind:checked={share} /></label>
  </div>
</Dialog>

<style>
  .col { gap: 1rem; }
  .dates { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.8rem; }
  .tags { width: 100%; }
  .picks { gap: 0.35rem; margin-top: -0.6rem; }
  .chip { min-height: 28px; font-size: 0.8rem; }
  .picked { color: var(--c); background: color-mix(in srgb, var(--c) 20%, transparent); }
</style>
