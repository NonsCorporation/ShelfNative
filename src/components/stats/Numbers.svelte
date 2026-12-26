<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import { STATUS_COLOR } from '@/lib/shelf'
  import { TYPE_META } from '@/lib/typeMeta'
  import type { MediaItem, MediaType } from '@/types'
  import Icon, { type IconName } from '@/ui/Icon.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import Step from './Step.svelte'

  // The whole library in numbers: by month, by rating, on average.
  let { items, finished }: { items: MediaItem[]; finished: { at: number; type: MediaType }[] } = $props()
  const this_ = new Date().getFullYear()
  let year = $state(this_)
  let axis = $state<'' | MediaType>('')
  let types = $state<MediaType[]>(['book', 'movie', 'series'])
  const rated = $derived(items.filter((i) => i.rating))
  const mean = (l: MediaItem[]) => (l.length ? l.reduce((s, i) => s + i.rating!, 0) / l.length / 2 : 0)
  const done = $derived(items.filter((i) => i.status === 'done'))
  const avg = $derived(mean(rated))
  const cells = $derived<[IconName, string, string | number, string?][]>([
    ['checkAll', t('statFinished'), done.length], ['book', t('statBooks'), done.filter((i) => i.type === 'book').length, TYPE_META.book.color], ['film', t('statMovies'), done.filter((i) => i.type === 'movie').length, TYPE_META.movie.color], ['tv', t('seriesPlural'), done.filter((i) => i.type === 'series').length, TYPE_META.series.color],
    ['star', t('statAvg'), avg ? avg.toFixed(2) : '—', 'var(--gold)'], ['library', t('statsPages'), done.reduce((s, i) => s + (i.type === 'book' ? (i.pages ?? 0) : 0), 0).toLocaleString(i18n.language)], ['heart', t('favorites'), items.filter((i) => i.favorite).length, '#d3638a'], ['comment', t('reviewsTitle'), items.filter((i) => i.review?.trim()).length],
  ])
  const months = $derived.by(() => {
    const n = Array<number>(12).fill(0)
    for (const e of finished) {
      const d = new Date(e.at * 1000)
      if (d.getFullYear() === year && (!axis || e.type === axis)) n[d.getMonth()]++
    }
    return n
  })
  const total = $derived(months.reduce((a, b) => a + b, 0))
  const max = $derived(Math.max(1, ...months))
  const first = $derived(Math.min(this_, ...finished.map((e) => new Date(e.at * 1000).getFullYear())))
  const chosen = $derived(rated.filter((i) => types.includes(i.type)))
  const buckets = $derived([10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((r) => ({ r, n: chosen.filter((i) => i.rating === r).length })).filter((b) => b.n))
  const tone = (r: number) => `hsl(${18 + ((r - 1) / 9) * 26} ${55 + ((r - 1) / 9) * 35}% ${36 + ((r - 1) / 9) * 22}%)`
  const C = 2 * Math.PI * 42
  const ring = $derived.by(() => {
    let at = 0
    return buckets.map((b) => { const len = (b.n / chosen.length) * C; const s = { ...b, len, at }; at += len; return s })
  })
  const shelves = $derived((['done', 'active', 'wishlist', 'dnf'] as const).map((s) => ({ s, n: items.filter((i) => i.status === s).length, label: t({ done: 'shelfDone', active: 'shelfActive', wishlist: 'shelfWishlist', dnf: 'shelfDNF' }[s]) })).filter((x) => x.n))
</script>

<div class="cells card">{#each cells as [icon, label, value, color] (label)}<div><span class="muted small row"><i style:color><Icon name={icon} size={16} /></i>{label}</span><b class="nums">{value}</b></div>{/each}</div>
<section class="card col">
  <div class="row between wrap"><h2>{t('statsFinishedByMonth')}</h2><div class="row wrap"><Tabs value={axis} options={[{ id: '', label: t('filterAll') }, { id: 'book', label: t('books') }, { id: 'movie', label: t('movies') }, { id: 'series', label: t('seriesPlural') }]} onpick={(v) => (axis = v)} /><Step value={year} min={first} max={this_} onpick={(y) => (year = y)} /></div></div>
  <div class="bars" style:--c={axis ? TYPE_META[axis].color : 'var(--accent)'}>{#each months as n, m (m)}{@const name = new Date(2020, m, 1).toLocaleString(i18n.language, { month: 'short' })}<div title="{name}: {n}"><span class="nums small strong">{n || ''}</span><i class:some={n} class:peak={n === max && n} style:height="{n ? 6 + (n / max) * 130 : 3}px"></i><span class="tiny muted cut">{name}</span></div>{/each}</div>
  <p class="muted small">{t('statsYearTotal', { n: total, year })} · {t('statsPerMonthAvg', { n: (total / 12).toFixed(1) })}</p>
</section>
<div class="two">
  <section class="card col">
    <div class="row between wrap"><h2>{t('statsRatings')}</h2><div class="row types">{#each ['book', 'movie', 'series'] as const as k (k)}{@const on = types.includes(k)}<button class="chip" class:picked={on} aria-pressed={on} title={t(TYPE_META[k].labelKey)} style:--c={TYPE_META[k].color} onclick={() => (types = on ? types.filter((x) => x !== k) : [...types, k])}><Icon name={TYPE_META[k].icon} size={15} /></button>{/each}</div></div>
    {#if !chosen.length}<p class="muted center none">{t('statsNoData')}</p>
    {:else}
      <div class="row split">
        <div class="ring"><svg viewBox="0 0 100 100" aria-hidden="true">{#each ring as s (s.r)}<circle cx="50" cy="50" r="42" fill="none" stroke={tone(s.r)} stroke-width="11" stroke-dasharray="{Math.max(s.len - 1.5, 0.5)} {C}" stroke-dashoffset={-s.at} />{/each}</svg><div><b class="nums">{mean(chosen).toFixed(2)}</b><span class="muted tiny">{t('statAvg')}</span></div></div>
        <ul class="grow">{#each buckets as b (b.r)}<li class="row small nums"><span>★ {(b.r / 2).toFixed(1)}</span><i class="grow"><b style:width="{(b.n / chosen.length) * 100}%" style:background={tone(b.r)}></b></i><span class="muted">{b.n}</span></li>{/each}</ul>
      </div>
    {/if}
  </section>
  <section class="card col">
    <h2>{t('statsAverages')}</h2>
    <div class="avgs">{#each [[(total / 12).toFixed(1), t('statsAvgPerMonthYear', { year })], [(finished.length / Math.max(1, this_ - first + 1)).toFixed(1), t('statsAvgPerYear')], [avg ? avg.toFixed(2) : '—', t('statsAvgRatingAll')], [items.length ? `${Math.round((rated.length / items.length) * 100)}%` : '—', t('statsRatedShare')]] as [n, l] (l)}<div><b class="nums">{n}</b><span class="muted small">{l}</span></div>{/each}</div>
    <div class="col"><span class="label">{t('shelves')}</span><div class="mix">{#each shelves as s (s.s)}<i style:flex={s.n} style:background={STATUS_COLOR[s.s]} title="{s.label}: {s.n}"></i>{/each}</div>
      <div class="row wrap small">{#each shelves as s (s.s)}<span class="row key"><i style:background={STATUS_COLOR[s.s]}></i>{s.label} <span class="muted nums">{s.n}</span></span>{/each}</div></div>
  </section>
</div>

<style>
  .cells { display: grid; grid-template-columns: repeat(4, 1fr); padding: 0; overflow: hidden; gap: 1px; background: var(--line); }
  .cells div { display: grid; gap: 0.2rem; padding: 0.95rem 1.1rem; background: color-mix(in srgb, var(--fg) 4%, var(--bg)); }
  .cells .row { gap: 0.4rem; }
  .cells i { display: grid; }
  .cells b { font-size: 1.55rem; font-weight: 680; letter-spacing: -0.02em; }
  section { gap: 1rem; padding: 1.2rem; }
  .bars { display: grid; grid-template-columns: repeat(12, 1fr); gap: 0.5rem; align-items: end; height: 180px; }
  .bars div { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; min-width: 0; gap: 0.25rem; }
  .bars i { width: 100%; border-radius: 7px; background: var(--fill); }
  .bars .some { background: color-mix(in srgb, var(--c) 62%, transparent); }
  .bars .peak { background: var(--c); }
  .bars .cut { max-width: 100%; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  .types { gap: 0.3rem; }
  .picked { color: #fff; background: var(--c); }
  .split { gap: 1.4rem; }
  .ring { position: relative; width: 140px; flex-shrink: 0; }
  svg { display: block; transform: rotate(-90deg); }
  .ring div { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
  .ring b { font-size: 1.6rem; line-height: 1.1; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { padding: 0.14rem 0; }
  li > span:last-child { width: 1.6rem; text-align: right; }
  li i { height: 8px; border-radius: 9px; background: var(--fill); overflow: hidden; }
  li b { display: block; height: 100%; border-radius: 9px; }
  .avgs { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  .avgs div { display: grid; }
  .avgs b { font-size: 1.5rem; font-weight: 680; }
  .mix { display: flex; gap: 3px; height: 12px; }
  .mix i { border-radius: 5px; }
  .key { gap: 0.35rem; }
  .key i { width: 8px; height: 8px; border-radius: 50%; }
  .none { padding: 2rem 0; }
  @container screen (max-width: 760px) { .two { grid-template-columns: minmax(0, 1fr); } .cells { grid-template-columns: 1fr 1fr; } .bars { gap: 0.25rem; } }
</style>
