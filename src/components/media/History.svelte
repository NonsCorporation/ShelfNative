<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { showDate } from '@/lib/dates'
  import { reviewToPlainText } from '@/lib/reviewText'
  import { libraryService, type HistoryEvent, type HistoryKind, type ReadCycle } from '@/services/libraryService'
  import type { MediaItem } from '@/types'
  import Icon, { type IconName } from '@/ui/Icon.svelte'

  // Each time you read or watched it, and everything you did with it.
  let { item, version = 0 }: { item: MediaItem; version?: number } = $props()
  let events = $state<HistoryEvent[]>([])
  let cycles = $state<ReadCycle[]>([])
  const book = $derived(item.type === 'book')

  $effect(() => {
    void version
    const { id } = item
    libraryService.getHistory(id).then((r) => (events = tidy(r)), () => {})
    libraryService.getReadCycles(id).then((r) => (cycles = r.reverse()), () => {})
  })

  // Finishing also rates and reviews: that is one thing, not three.
  function tidy(rows: HistoryEvent[]): HistoryEvent[] {
    const all = rows.filter((e) => !(e.type === 'progress' && e.note === 'finished'))
    const rated = all.find((e) => e.type === 'rated')
    const reviewed = all.find((e) => e.type === 'reviewed')
    const last = all.findIndex((e) => e.type === 'finished')
    const seen = new Set<string>()
    return all.flatMap((e, i) => {
      if (e.type === 'rated' || e.type === 'reviewed') {
        if (last >= 0 || seen.has(e.type)) return []
        seen.add(e.type)
      }
      return [i === last ? { ...e, value: e.value || rated?.value, note: e.note || reviewed?.note } : e]
    })
  }
  const ICON: Record<HistoryKind, IconName> = { added: 'bookmark', started: 'play', progress: 'stats', finished: 'done', dnf: 'stop', rated: 'star', reviewed: 'comment' }
  const nth = (i: number) => events.slice(i).filter((e) => e.type === 'finished').length
  function label(e: HistoryEvent, i: number) {
    if (e.type === 'finished') return nth(i) > 1 ? t(book ? 'histFinishedReread' : 'histFinishedRewatch', { n: nth(i) }) : t('histFinished')
    if (e.type === 'rated') return t('histRated', { rating: ((e.value ?? 0) / 2).toFixed(1) })
    return t({ added: 'histAdded', started: 'histStarted', dnf: 'didNotFinish', reviewed: 'histReviewed', progress: 'histProgress' }[e.type])
  }
  const detail = (e: HistoryEvent) => [e.page && t('pageN', { page: e.page }), e.progress_pct && `${e.progress_pct}%`, e.note && reviewToPlainText(e.note)].filter(Boolean).join(' · ')
  const times = $derived(cycles.filter((c) => c.outcome === 'finished').length)
  const OUT = { finished: ['done', 'var(--done)'], dnf: ['stop', 'var(--muted)'], reading: ['clock', 'var(--gold)'] } as const
  const cycle = (c: ReadCycle) =>
    c.outcome === 'reading' ? t(book ? 'readingNow' : 'watchingNow') : c.outcome === 'dnf' ? t('readAttempt', { n: c.index }) : c.index === 1 ? t(book ? 'readOnce' : 'watchedOnce') : t(book ? 'rereadN' : 'rewatchN', { n: c.index })
  const range = (c: ReadCycle) => (c.started_at && c.ended_at ? `${showDate(c.started_at)} – ${showDate(c.ended_at)}` : c.ended_at ? showDate(c.ended_at) : c.started_at ? `${t('since')} ${showDate(c.started_at)}` : '')
</script>

{#if cycles.length}
  <section>
    <h3>{t(book ? 'yourReads' : 'yourWatches')}{#if times > 1}<span class="muted small"> · {t(book ? 'readNTimes' : 'watchedNTimes', { n: times })}</span>{/if}</h3>
    {#each cycles as c (c.index)}
      <div class="row one"><span class="dot" style:color={OUT[c.outcome][1]}><Icon name={OUT[c.outcome][0]} size={16} /></span><div class="grow"><span class="strong small">{cycle(c)}</span> <span class="muted small">{range(c)}</span>{#if c.note}<p class="muted small">{c.note}</p>{/if}</div></div>
    {/each}
  </section>
{/if}
{#if events.length}
  <section>
    <h3>{t('historyTitle')}</h3>
    {#each events as e, i (i)}
      <div class="row one">
        <span class="dot"><Icon name={ICON[e.type] ?? 'clock'} size={15} /></span>
        <div class="grow"><span class="small">{label(e, i)}{#if e.type === 'finished' && e.value}<span class="gold strong"> ★ {(e.value / 2).toFixed(1)}</span>{/if}</span>{#if detail(e)}<p class="muted small clamp3">{detail(e)}</p>{/if}</div>
        <span class="muted tiny nums">{showDate(e.at, true)}</span>
      </div>
    {/each}
  </section>
{/if}

<style>
  section { display: flex; flex-direction: column; gap: 0.55rem; }
  .one { align-items: flex-start; }
  .dot { display: grid; place-items: center; width: 27px; height: 27px; flex-shrink: 0; margin-top: -2px; border-radius: 50%; color: var(--muted); background: color-mix(in srgb, currentColor 14%, transparent); }
</style>
