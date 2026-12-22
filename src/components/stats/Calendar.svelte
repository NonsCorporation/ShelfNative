<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import { page as ownPage } from '@/state/router.svelte'
  import { textOn } from '@/lib/bannerColor'
  import { coverColor } from '@/lib/coverColor'
  import { picture } from '@/lib/native'
  import { mediaPath } from '@/lib/paths'
  import { libraryService, type PageEntry, type ReadingSpan } from '@/services/libraryService'
  import type { MediaItem, MediaType } from '@/types'
  import Cover from '@/ui/Cover.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Tabs from '@/ui/Tabs.svelte'

  // A month, with a line in its cover's colour across the days each thing was read or watched, and the cover itself on
  // the day it was finished. Or the whole year, as squares.
  let { items }: { items: MediaItem[] } = $props()
  const at = ownPage()
  const now = new Date()
  const ym = $derived(/^(\d{4})-(\d{2})$/.exec(at.get('at')))
  const Y = $derived(ym ? +ym[1] : now.getFullYear())
  const M = $derived(ym ? +ym[2] - 1 : now.getMonth())
  const year = $derived(at.get('view') === 'year')
  const type = $derived(at.get('type') as MediaType | '')
  function go(by: number) {
    const d = year ? new Date(Y + by, M, 1) : new Date(Y, M + by, 1)
    at.set({ at: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` })
  }
  const name = $derived(year ? String(Y) : new Date(Y, M, 1).toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' }))
  const present = $derived(Y === now.getFullYear() && M === now.getMonth())

  let spans = $state.raw<ReadingSpan[]>([])
  let pages = $state.raw<PageEntry[]>([])
  $effect(() => {
    const from = new Date(Y, 0, 1).getTime() / 1000, to = new Date(Y + 1, 0, 1).getTime() / 1000 - 1
    let gone = false
    void libraryService.getCalendar(from, to).then((d) => gone || (spans = d.reading), () => {})
    void libraryService.getPagesRead(from, to).then((d) => gone || (pages = d), () => {})
    return () => (gone = true)
  })

  const COLORS = ['#e0a458', '#f472b6', '#7c8cff', '#4fd1c5', '#fb7185', '#a78bfa', '#34d399', '#fbbf24']
  const length = $derived(new Date(Y, M + 1, 0).getDate())
  let colors = $state<Record<string, string>>({})
  const read = $derived.by(() => {
    const start = new Date(Y, M, 1).getTime(), end = new Date(Y, M + 1, 1).getTime() - 1
    const until = new Date().setHours(23, 59, 59, 0)
    const inMonth = (n?: number) => { const d = n && new Date(n * 1000); return d && d.getFullYear() === Y && d.getMonth() === M ? d.getDate() : null }
    const all = new Map<number, { id: number; title: string; to: string; cover?: string; days: Set<number>; begun: number | null; ended: number | null }>()
    for (const s of spans) {
      const m = s.media
      if (!m || (type && m.type !== type)) continue
      const a = Math.max(s.started_at * 1000, start), b = Math.min(s.finished_at ? s.finished_at * 1000 : until, end)
      if (a > b) continue
      const e = all.get(m.id) ?? { id: m.id, title: m.title, to: mediaPath({ type: m.type, uuid: m.uuid, id: String(m.id) }), cover: m.cover_url || undefined, days: new Set<number>(), begun: null, ended: null }
      for (let d = new Date(a).getDate(); d <= new Date(b).getDate(); d++) e.days.add(d)
      e.begun = inMonth(s.started_at) ?? e.begun
      e.ended = inMonth(s.finished_at) ?? e.ended
      all.set(m.id, e)
    }
    return [...all.values()].map((b) => ({ ...b, first: Math.min(...b.days), last: Math.max(...b.days) })).sort((a, b) => a.first - b.first || a.title.localeCompare(b.title))
  })
  $effect(() => {
    for (const b of read) if (b.cover && !colors[b.cover]) void coverColor(picture(b.cover)!).then((c) => c && (colors[b.cover!] = c), () => {})
  })
  const tinted = $derived(read.map((b, i) => ({ ...b, color: (b.cover && colors[b.cover]) || COLORS[i % COLORS.length] })))
  let hidden = $state<number[]>([])
  let over = $state<number | null>(null)
  // Each in the first lane that is free by then.
  const laid = $derived.by(() => {
    const ends: number[] = []
    return tinted.filter((b) => !hidden.includes(b.id)).map((b) => {
      let lane = ends.findIndex((e) => e < b.first)
      if (lane < 0) lane = ends.length
      ends[lane] = b.last
      return { ...b, lane }
    })
  })
  const FULL = 3, THIN = 3
  const lanes = $derived(Math.max(0, ...laid.map((b) => b.lane + 1)))
  const weeks = $derived.by(() => {
    const lead = (new Date(Y, M, 1).getDay() + 6) % 7
    const cells = [...Array<null>(lead).fill(null), ...Array.from({ length }, (_, i) => i + 1)] as (number | null)[]
    while (cells.length % 7) cells.push(null)
    return Array.from({ length: cells.length / 7 }, (_, w) => {
      const days = cells.slice(w * 7, w * 7 + 7)
      const runs: { b: (typeof laid)[number]; from: number; n: number; begins: boolean; ends: boolean }[] = []
      for (const b of laid) {
        if (b.lane >= FULL + THIN) continue
        for (let c = 0, from = -1; c <= 7; c++) {
          const on = c < 7 && days[c] !== null && b.days.has(days[c]!)
          if (on && from < 0) from = c
          if (!on && from >= 0) {
            runs.push({ b, from, n: c - from, begins: b.begun === days[from], ends: b.ended === days[c - 1] })
            from = -1
          }
        }
      }
      const done = days.map((d) => (d ? laid.filter((b) => b.ended === d) : []))
      return { days, runs, done }
    })
  })
  const read_ = $derived.by(() => {
    const n: Record<number, number> = {}
    for (const p of pages) {
      const d = new Date(p.at * 1000)
      if (d.getFullYear() === Y && d.getMonth() === M) n[d.getDate()] = (n[d.getDate()] ?? 0) + p.pages
    }
    return n
  })
  const sum = $derived(Object.values(read_).reduce((a, b) => a + b, 0))
  const top = (lane: number) => (lane < FULL ? 30 + lane * 22 : 30 + FULL * 22 + (lane - FULL) * 6)
  const height = $derived(Math.max(104, 34 + Math.min(lanes, FULL) * 22 + Math.min(THIN, Math.max(0, lanes - FULL)) * 6 + 30))
  const names = $derived(Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(i18n.language, { weekday: 'short' })))

  const added = $derived.by(() => {
    const n: Record<string, number> = {}
    for (const i of items) {
      const d = i.dateAdded && new Date(i.dateAdded)
      if (d && d.getFullYear() === Y) n[d.toLocaleDateString('sv')] = (n[d.toLocaleDateString('sv')] ?? 0) + 1
    }
    return n
  })
  const squares = $derived.by(() => {
    const lead = (new Date(Y, 0, 1).getDay() + 6) % 7
    const n = Math.round((new Date(Y + 1, 0, 1).getTime() - new Date(Y, 0, 1).getTime()) / 86_400_000)
    return [...Array<null>(lead).fill(null), ...Array.from({ length: n }, (_, i) => new Date(Y, 0, 1 + i))]
  })
</script>

<div class="row between wrap">
  <div class="row"><IconButton icon="back" label={t('prev')} onclick={() => go(-1)} /><h2>{name}</h2><span class="flip"><IconButton icon="back" label={t('next')} onclick={() => go(1)} /></span>{#if !present}<button class="btn small" onclick={() => at.set({ at: null })}>{t('today')}</button>{/if}</div>
  <div class="row wrap">
    {#if !year}<Tabs value={type} options={[{ id: '', label: t('all') }, { id: 'book', label: t('books') }, { id: 'movie', label: t('movies') }, { id: 'series', label: t('seriesPlural') }]} onpick={(v) => at.set({ type: v })} />{/if}
    <Tabs value={year ? 'year' : 'month'} options={[{ id: 'month', label: t('recapModeMonth'), icon: 'calendar' }, { id: 'year', label: t('recapModeYear'), icon: 'grid' }]} onpick={(v) => at.set({ view: v === 'year' ? v : null })} />
  </div>
</div>
{#if year}
  <div class="card squares">
    <div class="months tiny muted">{#each { length: 12 } as _, m (m)}<span style:left="{(Math.floor((((new Date(Y, 0, 1).getDay() + 6) % 7) + Math.round((new Date(Y, m, 1).getTime() - new Date(Y, 0, 1).getTime()) / 86_400_000)) / 7) / 53) * 100}%">{new Date(Y, m, 1).toLocaleString(i18n.language, { month: 'short' })}</span>{/each}</div>
    <div class="year">{#each squares as d, i (i)}{#if d}{@const n = added[d.toLocaleDateString('sv')] ?? 0}<i class="s{Math.min(3, n)}" title="{d.toLocaleDateString(i18n.language)}: {n}"></i>{:else}<i></i>{/if}{/each}</div>
  </div>
{:else}
  {#if read.length}<p class="muted small nums"><b>{read.length}</b> {t('calStatTracked')} · <b>{read.filter((b) => b.ended).length}</b> {t('calStatFinished')}{#if sum}{' '}· <b>{sum.toLocaleString(i18n.language)}</b> {t('calStatPages')}{/if}</p>{/if}
  <div class="month">
    <div class="names tiny muted strong">{#each names as n (n)}<span>{n}</span>{/each}</div>
    {#each weeks as w, wi (wi)}
      <div class="week" style:min-height="{height}px">
        {#each w.days as d, di (di)}<div class="day" class:none={!d}>{#if d}<span class="num nums" class:now={present && d === now.getDate()}>{d}</span>{#if read_[d] && (!type || type === 'book')}<span class="pages tiny muted nums" title={t('pagesReadCount', { count: read_[d] })}><Icon name="book" size={11} />{read_[d]}</span>{/if}{/if}</div>{/each}
        {#each w.runs as r (`${r.b.id}-${r.from}`)}
          {@const n = r.n - (r.ends ? 0.5 : 0)}
          {@const thin = r.b.lane >= FULL}
          {#if !(r.begins && r.ends && r.n === 1)}<a class="run" class:thin class:begins={r.begins} class:dim={over !== null && over !== r.b.id} href={r.b.to} title={r.b.title} onmouseenter={() => (over = r.b.id)} onmouseleave={() => (over = null)} style:left="{(r.from / 7) * 100}%" style:width="{(n / 7) * 100}%" style:top="{top(r.b.lane)}px" style:background={r.b.color} style:color={textOn(r.b.color)}>{#if !thin && n > 1}<span class="cut">{r.b.title}</span>{/if}</a>{/if}
        {/each}
        {#each w.done as list, di (di)}{#each list as b, i (b.id)}<a class="end" class:dim={over !== null && over !== b.id} href={b.to} title={b.title} style:left="calc({((di + 0.5) / 7) * 100}% + {(i - (list.length - 1) / 2) * 20}px)" style:z-index={3 + i} onmouseenter={() => (over = b.id)} onmouseleave={() => (over = null)}><Cover url={b.cover} title={b.title} /></a>{/each}{/each}
      </div>
    {/each}
  </div>
  {#if tinted.length}
    <div class="row wrap key">{#each tinted as b (b.id)}{@const off = hidden.includes(b.id)}<button class="chip" class:off aria-pressed={!off} onmouseenter={() => (over = off ? null : b.id)} onmouseleave={() => (over = null)} onclick={() => ((hidden = off ? hidden.filter((x) => x !== b.id) : [...hidden, b.id]), (over = null))}><i style:background={b.color}></i>{b.title}</button>{/each}
      <button class="small strong accent" onclick={() => (hidden = hidden.length ? [] : tinted.map((b) => b.id))}>{t(hidden.length ? 'selectAll' : 'deselectAll')}</button></div>
  {:else}<p class="muted center">{t('nothingInProgress')}</p>{/if}
{/if}

<style>
  h2 { min-width: 9rem; text-align: center; font-size: 1.3rem; text-transform: capitalize; }
  .flip { scale: -1 1; }
  .month { border-radius: 18px; overflow: hidden; border: 1px solid var(--line); }
  .names { display: grid; grid-template-columns: repeat(7, 1fr); padding: 0.5rem 0; text-align: center; text-transform: capitalize; background: var(--card); }
  .week { position: relative; display: grid; grid-template-columns: repeat(7, 1fr); border-top: 1px solid var(--line); }
  .day { display: flex; justify-content: space-between; align-items: flex-start; padding: 0.3rem 0.4rem; border-left: 1px solid var(--line); }
  .day:first-child { border-left: 0; }
  .none { background: var(--card); }
  .num { font-size: 0.8rem; font-weight: 560; min-width: 21px; line-height: 21px; text-align: center; }
  .now { border-radius: 50%; color: var(--bg); background: var(--accent); }
  .pages { display: flex; align-items: center; gap: 0.15rem; line-height: 21px; }
  .run { position: absolute; display: flex; align-items: center; height: 19px; padding: 0 0.5rem; font-size: 0.74rem; font-weight: 600; transition: opacity 120ms ease; }
  .run.begins { margin-left: 4px; border-radius: 6px 0 0 6px; }
  .run.thin { height: 4px; padding: 0; }
  .dim { opacity: 0.25; }
  .end { position: absolute; top: 54%; width: 46px; translate: -50% -50%; border-radius: 6px; box-shadow: 0 0 0 2px var(--bg), 0 4px 12px rgb(0 0 0 / 0.3); transition: opacity 120ms ease, scale 120ms ease; }
  .end:hover { scale: 1.12; }
  .end :global(.cover) { border-radius: 5px; }
  .key i { width: 11px; height: 11px; border-radius: 4px; }
  .off { opacity: 0.45; text-decoration: line-through; }
  .squares { overflow-x: auto; padding: 1.2rem; }
  .months { position: relative; height: 1.3rem; min-width: 660px; }
  .months span { position: absolute; }
  .year { display: grid; grid-auto-flow: column; grid-template-rows: repeat(7, 1fr); grid-template-columns: repeat(53, 1fr); gap: 3px; min-width: 660px; }
  .year i { aspect-ratio: 1; border-radius: 3px; }
  .s0 { background: var(--fill); }
  .s1 { background: color-mix(in srgb, var(--accent) 38%, transparent); }
  .s2 { background: color-mix(in srgb, var(--accent) 66%, transparent); }
  .s3 { background: var(--accent); }
  @container screen (max-width: 620px) { .pages { display: none; } .end { width: 34px; } .run { padding: 0 0.25rem; font-size: 0.66rem; } .day { padding: 0.2rem; } }
</style>
