<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed, toast } from '@/state/app.svelte'
  import { change, librarian } from '@/state/edit.svelte'
  import { mediaPath } from '@/lib/paths'
  import { catalogService } from '@/services/catalogService'
  import { connectionService as api } from '@/services/connectionService'
  import type { AdaptationCandidate, Connections, Franchise, MediaItem, MediaSummary, RelationKind, Series } from '@/types'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import MediaPicker, { type Pick } from '@/components/media/MediaPicker.svelte'
  import Finder from './Finder.svelte'
  import SeriesEdit from './SeriesEdit.svelte'

  // What it belongs to and what it is tied to: a series, a universe, the book of the film.
  let { item, onchange }: { item: MediaItem; onchange: () => void } = $props()
  const id = $derived(Number(item.id))
  const ref = $derived(item.uuid ?? item.id)
  let conn = $state.raw<Connections | null>(null)
  let busy = $state('')
  let wide = $state('')
  const load = () => api.getConnections(item.id).then((c) => (conn = c), () => {})
  $effect(() => void load())
  async function set(r: ReturnType<typeof change>) {
    const x = await r
    if (x === 'sent') toast(t('suggestionSent'))
    if (x === 'done') { await load(); onchange() }
    return !!x
  }

  let series = $state.raw<Series | null>(null)
  let place = $state({ position: '', label: '' })
  async function join() {
    const s = series!
    const position = parseFloat(place.position) || 0
    if (await set(change(() => api.setSeriesItem(s.uuid, { media_id: id, position, label: place.label || undefined }), 'add_series_item', ref, { series_id: s.id, series_uuid: s.uuid, series_name: s.name, media_id: id, position, label: place.label }))) {
      series = null
      place = { position: '', label: '' }
    }
  }
  /** A series goes into a universe as a whole; something in none, by itself. */
  const inUniverse = (uuid: number | null) => Promise.all(conn!.series.map(async (m) => {
    const s = (await api.getSeries(m.series.uuid))?.series
    if (s && (uuid || s.franchise_id)) await api.updateSeries(s.uuid, { name: s.name, type: s.type, description: s.description, role: s.role, franchise_id: uuid, parent_series_id: s.parent_series_id ?? null })
  }))
  const enter = (f: Franchise) => set(change(() => (conn?.series.length ? inUniverse(f.id) : api.setFranchiseMember(f.uuid, { media_id: id, order: 0 })), 'add_franchise_member', ref, { franchise_id: f.id, franchise_uuid: f.uuid, franchise_name: f.name, media_id: id, order: 0 }))
  const leave = (f: Franchise) => set(change(async () => { await api.removeFranchiseMember(f.uuid, id).catch(() => {}); await inUniverse(null) }, 'remove_franchise_member', ref, { franchise_id: f.id, franchise_name: f.name, media_id: id }))

  const KINDS: { v: string; label: string; en: string; kind: RelationKind; swap: boolean }[] = $derived([
    { v: 'based_on', label: t('relIsBasedOn'), en: 'Based on / adapted from', kind: 'adaptation', swap: true },
    { v: 'adapted_into', label: t('relIsAdaptedInto'), en: 'Adapted into', kind: 'adaptation', swap: false },
    { v: 'novelization_of', label: t('relIsNovelOf'), en: 'Novelization of', kind: 'novelization', swap: true },
    { v: 'novelized_as', label: t('relIsNovelizedAs'), en: 'Novelized as', kind: 'novelization', swap: false },
    { v: 'remake', label: t('relIsRemake'), en: 'Remake / version of', kind: 'remake', swap: false },
    { v: 'companion', label: t('relIsCompanion'), en: 'Companion to', kind: 'companion', swap: false },
    { v: 'crossover', label: t('relIsCrossover'), en: 'Crossover with', kind: 'crossover', swap: false },
  ])
  const says = (kind: RelationKind, out: boolean) => (KINDS.find((k) => k.kind === kind && k.swap !== out) ?? KINDS.find((k) => k.kind === kind))?.label ?? kind
  let linking = $state(false)
  let other = $state.raw<Pick | null>(null)
  let rel = $state({ v: 'based_on', part: '', note: '' })
  async function tie() {
    const o = other!, k = KINDS.find((x) => x.v === rel.v)!
    const [from, to] = k.swap ? [Number(o.id), id] : [id, Number(o.id)]
    const part = parseInt(rel.part) || undefined
    const me = { uuid: ref, title: undefined, type: item.type }
    const [a, b] = k.swap ? [o, me] : [me, o]
    if (await set(change(() => api.createRelation({ from_media_id: from, to_media_id: to, kind: k.kind, part, note: rel.note.trim() || undefined }), 'add_relation', ref, { from_media_id: from, to_media_id: to, kind: k.kind, part, note: rel.note.trim(), from_uuid: a.uuid, from_title: a.title, from_type: a.type, to_uuid: b.uuid, to_title: b.title, to_type: b.type, direction_label: k.en }))) {
      other = null
      linking = false
      rel = { v: 'based_on', part: '', note: '' }
    }
  }

  async function run(what: string, f: () => Promise<unknown>) {
    busy = what
    await f().catch(failed)
    busy = ''
  }
  const auto = () => run('auto', async () => {
    const r = await api.autoConnect(item.id)
    toast(r.series ? `${r.series}: ${t('autoFoundResult', { linked: r.linked, skipped: r.skipped })}` : t('autoFoundNone'))
    if (r.series) { await load(); onchange() }
  })
  let ideas = $state.raw<AdaptationCandidate[] | null>(null)
  const ask = () => run('ai', async () => (ideas = (await api.suggestAdaptations(item.id)).candidates))
  const fill = (i: number, title: string) => run(`fill${i}`, async () => {
    const found = (await catalogService.searchFill(title, { limit: 1 })).items.filter((x) => x.id !== item.id).map((x): MediaSummary => ({ id: Number(x.id), uuid: x.uuid ?? x.id, type: x.type, title: x.title, author: x.author, director: x.director, year: x.year, cover_url: x.coverUrl }))
    ideas = ideas!.map((c, k) => (k === i ? { ...c, matches: [...c.matches, ...found] } : c))
  })
  const adapt = (m: MediaSummary) => run(`link${m.id}`, async () => {
    // From the book to the film.
    const back = m.type === 'book' && item.type !== 'book'
    await api.createRelation({ from_media_id: back ? m.id : id, to_media_id: back ? id : m.id, kind: 'adaptation' })
    ideas = ideas!.map((c) => ({ ...c, matches: c.matches.filter((x) => x.id !== m.id) }))
    await load()
    onchange()
  })
</script>

{#if librarian() && item.type === 'movie'}<div class="card row between wrap"><span class="grow"><b class="small">{t('autoFindConnections')}</b><br /><span class="muted small">{t('autoFindConnectionsHint')}</span></span><button class="btn small" disabled={!!busy} onclick={auto}>{t(busy === 'auto' ? 'autoFinding' : 'find')}</button></div>{/if}
<section class="col">
  <h3>{t('seriesMembership')}</h3>
  {#each conn?.series ?? [] as m (m.series.id)}
    <div class="card">
      <div class="row"><b class="grow small">{m.series.name}</b><span class="muted small nums">{[m.position ? `#${m.position} / ${m.total}` : '', m.label].filter(Boolean).join(' · ')}</span>{#if librarian()}<IconButton icon="pencil" size={16} label="{t('edit')}: {m.series.name}" pressed={wide === m.series.uuid} onclick={() => (wide = wide === m.series.uuid ? '' : m.series.uuid)} />{/if}<IconButton icon="close" size={16} label="{t('removeLabel')}: {m.series.name}" onclick={() => set(change(() => api.removeSeriesItem(m.series.uuid, id), 'remove_series_item', ref, { series_id: m.series.id, series_name: m.series.name, media_id: id }))} /></div>
      {#if wide === m.series.uuid}<div class="in"><SeriesEdit uuid={m.series.uuid} onchange={() => { void load(); onchange() }} ondelete={() => { wide = ''; void load(); onchange() }} /></div>{/if}
    </div>
  {/each}
  {#if series}
    <div class="card row wrap"><b class="grow small">{series.name}</b><input class="input n" type="number" step="0.5" placeholder={t('position')} aria-label={t('position')} bind:value={() => place.position, (v) => (place.position = String(v ?? ''))} />
      <select class="input" aria-label={t('labelOptional')} bind:value={place.label}><option value="">{t('labelOptional')}</option>{#each ['spinoff', 'prequel', 'sequel', 'interquel'] as r (r)}<option value={r}>{t(`role_${r}`)}</option>{/each}</select>
      <button class="btn ghost small" onclick={() => (series = null)}>{t('cancel')}</button><button class="btn primary small" onclick={join}>{t('add')}</button></div>
  {:else}<Finder placeholder={t('addToSeries')} find={api.searchSeries} make={librarian() ? (name) => api.createSeries({ name, type: item.type }) : undefined} making={(name) => t('createSeriesNamed', { name })} onpick={(s: Series) => (series = s)} />{/if}
</section>
<section class="col">
  <h3>{t('franchiseMembership')}</h3>
  {#each conn?.franchises ?? [] as f (f.franchise.id)}<div class="card row"><span class="grow small"><b>{f.franchise.name}</b>{#if f.saga}<span class="muted"> · {f.saga}</span>{/if}</span><IconButton icon="close" size={16} label="{t('removeLabel')}: {f.franchise.name}" onclick={() => leave(f.franchise)} /></div>{/each}
  <Finder placeholder={t('addToFranchise')} find={api.searchFranchises} make={librarian() ? (name) => api.createFranchise({ name }) : undefined} making={(name) => t('createFranchiseNamed', { name })} onpick={(f: Franchise) => enter(f)} />
  {#if conn && !conn.series.length}<p class="muted small">{t('universeNeedsSeriesHint')}</p>{/if}
</section>
<section class="col">
  <h3>{t('workRelations')}</h3>
  {#each conn?.relations ?? [] as r (r.id)}<div class="card row"><span class="grow small"><span class="muted">{says(r.kind, r.direction !== 'incoming')}</span><br /><a class="strong" href={mediaPath({ type: r.media.type, uuid: r.media.uuid, id: String(r.media.id) })}>{r.media.title}</a>{#if r.part}<span class="muted"> · {t('partLabel')} {r.part}</span>{/if}</span><IconButton icon="close" size={16} label="{t('removeLabel')}: {r.media.title}" onclick={() => set(change(() => api.deleteRelation(r.id), 'delete_relation', `${ref}/${r.id}`, { kind: r.kind, other_title: r.media.title }))} /></div>{/each}
  {#if librarian()}
    <div class="card col"><div class="row between wrap"><span class="grow"><b class="small">{t('autoFindAdaptation')}</b><br /><span class="muted small">{t('autoFindAdaptationHint')}</span></span><button class="btn small" disabled={!!busy} onclick={ask}><Icon name="sparkles" size={15} />{t(busy === 'ai' ? 'autoFinding' : 'find')}</button></div>
      {#if ideas && !ideas.length}<p class="muted small">{t('autoFindAdaptationNone')}</p>{/if}
      {#each ideas ?? [] as c, i (i)}<div class="small idea"><b>{c.title}</b>{c.year ? ` (${c.year})` : ''}<p class="muted">{c.reason}</p>
        {#each c.matches as m (m.id)}<div class="row"><span class="grow">{m.title}{m.year ? ` (${m.year})` : ''}</span><button class="btn small" disabled={!!busy} onclick={() => adapt(m)}>{t('linkAsAdaptation')}</button></div>
        {:else}<div class="row between"><span class="muted">{t('autoFindAdaptationNoMatch')}</span><button class="btn small" disabled={!!busy} onclick={() => fill(i, c.title)}>{t(busy === `fill${i}` ? 'autoFindAdaptationFilling' : 'autoFindAdaptationFill')}</button></div>{/each}</div>{/each}</div>
  {/if}
  {#if other}
    <div class="card col"><select class="input" aria-label={t('relationKind')} bind:value={rel.v}>{#each KINDS as k (k.v)}<option value={k.v}>{k.label}</option>{/each}</select><b class="small">{other.title}</b>
      <div class="row"><input class="input n" type="number" placeholder={t('partLabel')} aria-label={t('partLabel')} bind:value={() => rel.part, (v) => (rel.part = String(v ?? ''))} /><input class="input grow" placeholder={t('noteOptional')} aria-label={t('noteOptional')} bind:value={rel.note} /></div>
      <div class="row end"><button class="btn ghost small" onclick={() => (other = null)}>{t('cancel')}</button><button class="btn primary small" onclick={tie}>{t('add')}</button></div></div>
  {:else if linking}<MediaPicker exclude={item.id} types limit={8} onpick={(m) => (other = m)} />
  {:else}<div><button class="btn small" onclick={() => (linking = true)}><Icon name="link" size={15} />{t('linkWork')}</button></div>{/if}
</section>

<style>
  section { margin-top: 1.4rem; }
  .card { padding: 0.6rem 0.9rem; }
  .in { margin: 0.8rem 0 0.4rem; }
  .n { width: 5.5rem; }
  .card select { width: auto; }
  .idea { padding-top: 0.6rem; border-top: 1px solid var(--line); }
</style>
