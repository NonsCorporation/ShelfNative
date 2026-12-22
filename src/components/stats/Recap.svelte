<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import { page as ownPage } from '@/state/router.svelte'
  import { authedFetch } from '@/lib/api'
  import { picture } from '@/lib/native'
  import { mediaPath } from '@/lib/paths'
  import { buildRecap, fmtDuration, fmtInt } from '@/lib/recap'
  import { TYPE_META } from '@/lib/typeMeta'
  import type { MediaItem, MediaType } from '@/types'
  import Avatar from '@/ui/Avatar.svelte'
  import Cover from '@/ui/Cover.svelte'
  import DateField from '@/ui/DateField.svelte'
  import Fan from '@/ui/Fan.svelte'
  import Icon, { type IconName } from '@/ui/Icon.svelte'
  import Rail from '@/ui/Rail.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import MediaCard from '@/components/media/MediaCard.svelte'
  import Months from './Months.svelte'
  import Step from './Step.svelte'
  import Stories from './Stories.svelte'

  // What a stretch of time came to: how many, how long, whom you read, whom you watched.
  let { items }: { items: MediaItem[] } = $props()
  type YM = { y: number; m: number }
  type Mode = 'month' | 'months' | 'year' | 'custom'
  const at = ownPage()
  const now = new Date()
  const ym = (k: string, or: YM): YM => { const m = /^(\d{4})-(\d{2})$/.exec(at.get(k)); return m ? { y: +m[1], m: +m[2] - 1 } : or }
  const put = (v: YM) => `${v.y}-${String(v.m + 1).padStart(2, '0')}`
  const mode = $derived((['months', 'year', 'custom'] as const).find((m) => m === at.get('pmode')) ?? 'month') as Mode
  const month = $derived(ym('month', { y: now.getFullYear(), m: now.getMonth() }))
  const from = $derived(ym('mfrom', { y: now.getFullYear(), m: 0 }))
  const to = $derived(ym('mto', { y: now.getFullYear(), m: now.getMonth() }))
  const year = $derived(Number(at.get('year')) || now.getFullYear())
  const dfrom = $derived(at.get('dfrom') || `${now.getFullYear()}-01-01`)
  const dto = $derived(at.get('dto') || now.toLocaleDateString('sv'))
  const type = $derived(at.get('rtype') as MediaType | '')
  const first = $derived(Math.min(now.getFullYear(), ...items.flatMap((i) => (i.finishedAt ? [new Date(i.finishedAt).getFullYear()] : []))))

  const period = $derived.by(() => {
    const start = (y: number, m: number) => Math.floor(new Date(y, m, 1).getTime() / 1000)
    const say = (v: YM, month: 'long' | 'short' = 'short') => new Date(v.y, v.m, 1).toLocaleString(i18n.language, { month, year: 'numeric' })
    if (mode === 'months') {
      const [a, b] = from.y * 12 + from.m > to.y * 12 + to.m ? [to, from] : [from, to]
      return { from: start(a.y, a.m), to: start(b.y, b.m + 1), label: `${say(a)} – ${say(b)}` }
    }
    if (mode === 'year') return { from: start(year, 0), to: start(year + 1, 0), label: String(year) }
    if (mode === 'custom') {
      const a = new Date(`${dfrom}T00:00`), b = new Date(`${dto}T00:00`)
      const day = (d: Date) => d.toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' })
      return { from: a.getTime() / 1000, to: b.getTime() / 1000 + 86400, label: `${day(a)} – ${day(b)}` }
    }
    return { from: start(month.y, month.m), to: start(month.y, month.m + 1), label: say(month, 'long') }
  })
  const recap = $derived(buildRecap(type ? items.filter((i) => i.type === type) : items, period))
  const label = $derived(type ? `${period.label} · ${t(TYPE_META[type].labelKey)}` : period.label)
  const chips = $derived<{ icon: IconName; n: string | number; label: string; color: string }[]>([
    ...(type ? [] : ([['book', recap.counts.books, 'statBooks'], ['movie', recap.counts.movies, 'statMovies'], ['series', recap.counts.series, 'seriesPlural']] as const).filter((x) => x[1]).map(([k, n, l]) => ({ icon: TYPE_META[k].icon, n, label: t(l), color: TYPE_META[k].color }))),
    ...(recap.pages ? [{ icon: 'library' as const, n: fmtInt(recap.pages, i18n.language), label: t('statsPages'), color: '#e07fa5' }] : []),
    ...(recap.minutes ? [{ icon: 'clock' as const, n: fmtDuration(recap.minutes), label: t('recapTimeSpent'), color: '#4fd1c5' }] : []),
    ...(recap.ratedCount ? [{ icon: 'star' as const, n: recap.avgRating.toFixed(1), label: t('recapAvg'), color: '#f5b53d' }] : []),
    ...(recap.reviewCount ? [{ icon: 'comment' as const, n: recap.reviewCount, label: t('reviewsTitle'), color: '#c9c7d6' }] : []),
  ])
  const best = $derived([...new Map([...recap.topRated, ...[...recap.items].reverse()].filter((i) => i.coverUrl).map((i) => [i.id, i])).values()].slice(0, 5))

  // The days (or months) of it, with what was finished on each.
  const rhythm = $derived.by(() => {
    if (!recap.items.length) return null
    const a = new Date(period.from * 1000), z = new Date(period.to * 1000 - 1000)
    const nth = (d: Date) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - a.getTime()) / 86_400_000)
    const daily = nth(z) < 62
    const months = (d: Date) => (d.getFullYear() - a.getFullYear()) * 12 + d.getMonth() - a.getMonth()
    const n = (daily ? nth(z) : months(z)) + 1
    if (n <= 0 || n > 240) return null
    const cells = Array.from({ length: n }, (_, k) => ({
      label: daily ? new Date(a.getFullYear(), a.getMonth(), a.getDate() + k).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' }) : new Date(a.getFullYear(), a.getMonth() + k, 1).toLocaleDateString(i18n.language, { month: 'short', year: 'numeric' }),
      items: [] as MediaItem[],
    }))
    for (const i of recap.items) {
      const d = new Date(i.finishedAt!)
      cells[daily ? nth(d) : months(d)]?.items.push(i)
    }
    return { cells, max: Math.max(...cells.map((c) => c.items.length)) }
  })

  const top = $derived(recap.authors[0])
  let photo = $state('')
  $effect(() => {
    photo = ''
    const id = top?.makerUuid
    if (!id) return
    let gone = false
    void authedFetch(`/api/people/${id}`).then(async (r) => { if (r.ok && !gone) photo = (await r.json()).person?.photo_url ?? '' }, () => {})
    return () => (gone = true)
  })

  // Who was in the films and series, asked for a few at a time.
  type Who = { uuid?: string; name: string; photo_url?: string }
  let casts = $state.raw<Record<string, Who[]>>({})
  const asked = new Set<string>()
  $effect(() => {
    const ids = recap.items.filter((i) => i.type !== 'book' && !asked.has(i.id)).map((i) => i.id)
    ids.forEach((id) => asked.add(id))
    void (async () => {
      for (let k = 0; k < ids.length; k += 6) {
        const got = await Promise.all(ids.slice(k, k + 6).map((id) => authedFetch(`/api/media/${id}/credits`).then(async (r) => [id, r.ok ? ((await r.json()).cast ?? []).flatMap((c: { person?: Who }) => c.person ?? []) : []] as const, () => [id, []] as const)))
        casts = { ...casts, ...Object.fromEntries(got) }
      }
    })()
  })
  const actors = $derived.by(() => {
    const all = new Map<string, Who & { works: MediaItem[] }>()
    for (const i of recap.items) {
      if (i.type === 'book') continue
      for (const p of casts[i.id]?.length ? casts[i.id] : (i.actors ?? []).map((n) => ({ name: n.trim() }) as Who)) {
        if (!p.name) continue
        const key = p.uuid || p.name.toLowerCase()
        const a = all.get(key) ?? { ...p, works: [] }
        a.works.push(i)
        all.set(key, a)
      }
    }
    return [...all.values()].sort((a, b) => b.works.length - a.works.length || a.name.localeCompare(b.name)).slice(0, 12)
  })
  const day = (i: MediaItem) => new Date(i.finishedAt!).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' })
  let stories = $state(false)
</script>

<section class="col">
  <div class="row wrap picks">
    <Tabs value={mode} options={[{ id: 'month', label: t('recapModeMonth') }, { id: 'months', label: t('recapModeMonths') }, { id: 'year', label: t('recapModeYear') }, { id: 'custom', label: t('recapModeCustom') }]} onpick={(m) => at.set({ pmode: m === 'month' ? null : m })} />
    {#if mode === 'month'}<Months value={month} min={first} max={now.getFullYear()} onpick={(v) => at.set({ month: put(v) })} />
    {:else if mode === 'months'}<Months value={from} min={first} max={now.getFullYear()} onpick={(v) => at.set({ mfrom: put(v) })} /><span class="muted">–</span><Months value={to} min={first} max={now.getFullYear()} onpick={(v) => at.set({ mto: put(v) })} />
    {:else if mode === 'year'}<Step value={year} min={first} max={now.getFullYear()} onpick={(y) => at.set({ year: y })} />
    {:else}<div class="date"><DateField bind:value={() => dfrom, (v) => at.set({ dfrom: v })} max={dto} clearable={false} /></div><span class="muted">–</span><div class="date"><DateField bind:value={() => dto, (v) => at.set({ dto: v })} min={dfrom} clearable={false} /></div>{/if}
    <span class="grow"></span>
    <Tabs value={type} options={[{ id: '', label: t('filterAll') }, { id: 'book', label: t('books') }, { id: 'movie', label: t('movies') }, { id: 'series', label: t('seriesPlural') }]} onpick={(v) => at.set({ rtype: v })} />
  </div>

  <div class="hero">
    {#if best[0]}<img class="wash" src={picture(best[0].coverUrl)} alt="" />{/if}
    <div class="in">
      <div class="grow col">
        <p class="label2">{label}</p>
        {#if !recap.counts.total}<p>{t('recapEmpty')}</p>
        {:else}
          <p class="row big"><b class="nums">{recap.counts.total}</b><span>{t('recapFinishedTotal')}</span></p>
          <div class="row wrap chips">{#each chips as c (c.label)}<span><i style:color={c.color}><Icon name={c.icon} size={17} /></i><b class="nums">{c.n}</b> {c.label}</span>{/each}</div>
          <div><button class="btn make" onclick={() => (stories = true)}><Icon name="share" size={16} />{t('recapCreateCards')}</button></div>
        {/if}
      </div>
      {#if best.length}<div class="fan"><Fan covers={best.map((i) => i.coverUrl!)} title={label} width={78} height={136} /></div>{/if}
    </div>
    {#if rhythm}
      <div class="rhythm">
        <div class="bars">{#each rhythm.cells as c, k (k)}<span title={c.items.length ? `${c.label} · ${c.items.map((i) => i.title).join(', ')}` : c.label}><i style:height="{c.items.length ? 22 + (c.items.length / rhythm.max) * 78 : 7}%" class:on={c.items.length}></i></span>{/each}</div>
        <div class="row between tiny"><span>{rhythm.cells[0].label}</span><span>{rhythm.cells.at(-1)!.label}</span></div>
      </div>
    {/if}
  </div>

  {#if recap.counts.total}
    <div class="two">
      {#if recap.topRated.length}
        <div class="card col"><h3>{t('recapTopRated')}</h3>
          <ol>{#each recap.topRated as i, k (i.id)}<li><a class="row" href={mediaPath(i)}><span class="n nums">{k + 1}</span><span class="c"><Cover url={i.coverUrl} title={i.title} author={i.author} /></span><span class="grow"><span class="strong clamp2">{i.title}</span><span class="muted small cut">{i.author}</span></span><span class="gold strong nums">★ {((i.rating ?? 0) / 2).toFixed(1)}</span></a></li>{/each}</ol></div>
      {/if}
      {#if top}
        <div class="card col"><h3>{t('recapMostReadAuthor')}</h3>
          <a class="row who" href={top.makerUuid ? `/p/${top.makerUuid}` : undefined}>{#if photo}<img src={picture(photo)} alt="" />{:else}<Avatar id={top.makerUuid} name={top.name} size={84} />{/if}<span class="grow"><span class="name">{top.name}</span><span class="muted small">{t('recapAuthorCount', { n: top.count })}</span></span></a>
          <div class="row wrap">{#each recap.authors.slice(1, 6) as a (a.name)}<a class="chip" href={a.makerUuid ? `/p/${a.makerUuid}` : undefined}>{a.name} · {a.count}</a>{/each}</div></div>
      {/if}
    </div>
    {#if type !== 'book' && actors.length}
      <h2>{t('statsMostWatchedActors')}</h2>
      <Rail size={190}>{#each actors as a (a.uuid || a.name)}<a class="card row actor" href={a.uuid ? `/p/${a.uuid}` : undefined} title={a.works.map((w) => w.title).join(', ')}><Avatar id={a.uuid} url={a.photo_url} name={a.name} size={46} /><span class="grow"><span class="strong clamp2">{a.name}</span><span class="muted tiny">{t('statsActorCount', { n: a.works.length })}</span></span></a>{/each}</Rail>
    {/if}
    <h2>{t('recapWhatYouFinished')} <span class="muted small nums">{recap.items.length}</span></h2>
    <div class="covers">{#each recap.items as i (i.id)}<div><MediaCard item={i} /><span class="muted tiny">{day(i)}</span></div>{/each}</div>
  {/if}
</section>
{#if stories}<Stories {recap} {label} {photo} onClose={() => (stories = false)} />{/if}

<style>
  section { gap: 1.3rem; }
  .picks { gap: 0.6rem; }
  .date { width: 170px; }
  .hero { position: relative; overflow: hidden; border-radius: 26px; color: #fff; background: #15151c; }
  .wash { position: absolute; inset: -40px; width: calc(100% + 80px); height: calc(100% + 80px); object-fit: cover; filter: blur(38px) brightness(0.42) saturate(1.3); }
  .in { position: relative; display: flex; gap: 1.4rem; align-items: center; padding: 1.8rem 2rem 1.2rem; }
  .label2 { font-size: 0.85rem; font-weight: 600; opacity: 0.75; text-transform: capitalize; }
  .big { align-items: baseline; gap: 0.8rem; }
  .big b { font-size: 4.4rem; line-height: 1; font-weight: 750; letter-spacing: -0.04em; }
  .big span { font-size: 1.05rem; opacity: 0.8; }
  .chips { gap: 0.4rem 1.2rem; font-size: 0.88rem; }
  .chips span { display: inline-flex; align-items: center; gap: 0.35rem; opacity: 0.94; }
  .chips i { display: grid; }
  .make { margin-top: 0.6rem; color: #15151c; background: #fff; border: 0; }
  .make:hover:not(:disabled) { background: #e9e9ee; }
  .fan { width: 290px; flex-shrink: 0; }
  .rhythm { position: relative; padding: 0 2rem 1.2rem; }
  .bars { display: flex; align-items: flex-end; gap: 3px; height: 54px; margin-bottom: 0.35rem; }
  .bars span { display: flex; align-items: flex-end; flex: 1; height: 100%; }
  .bars i { display: block; width: 100%; border-radius: 4px; background: rgb(255 255 255 / 0.16); }
  .bars .on { background: #fff; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; align-items: start; }
  ol { margin: 0; padding: 0; list-style: none; }
  li a { padding: 0.35rem; margin: 0 -0.35rem; border-radius: 11px; }
  li a:hover { background: var(--fill); }
  .n { width: 1.4rem; font-size: 1.2rem; font-weight: 700; color: var(--muted); text-align: center; }
  .c { width: 38px; flex-shrink: 0; }
  .grow > span { display: block; }
  .grow > .clamp2 { display: -webkit-box; }
  .who { gap: 1rem; padding: 0.4rem 0; }
  .who img { width: 84px; height: 84px; object-fit: cover; border-radius: 50%; }
  .name { font-size: 1.25rem; font-weight: 680; }
  .actor { height: 100%; padding: 0.7rem; }
  @container screen (max-width: 760px) { .two { grid-template-columns: minmax(0, 1fr); } .fan { display: none; } .in { padding: 1.4rem 1.3rem 1rem; } .rhythm { padding: 0 1.3rem 1.1rem; } .bars { gap: 2px; } .picks > .grow { display: none; } }
</style>
