<script lang="ts">
  import { untrack } from 'svelte'
  import { t } from '@/state/i18n.svelte'
  import { app, ask, failed, toast } from '@/state/app.svelte'
  import { change, edit, librarian } from '@/state/edit.svelte'
  import { navigate } from '@/state/router.svelte'
  import { mediaPath } from '@/lib/paths'
  import { librarianService as api } from '@/services/librarianService'
  import type { MediaItem } from '@/types'
  import Cover from '@/ui/Cover.svelte'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import MediaPicker, { type Pick } from '@/components/media/MediaPicker.svelte'
  import ConnectionsEdit from './ConnectionsEdit.svelte'
  import CoverField from './CoverField.svelte'
  import Credits from './Credits.svelte'
  import Editions from './Editions.svelte'
  import EpisodesEdit from './EpisodesEdit.svelte'
  import Genres from './Genres.svelte'
  import SuggestNote from './SuggestNote.svelte'

  // Everything the catalogue holds about one thing. `onClose` tells whether any of it changed.
  let { item, onClose }: { item: MediaItem; onClose: (changed: boolean) => void } = $props()
  type Tab = 'about' | 'people' | 'editions' | 'episodes' | 'links' | 'more'
  let tab = $state<Tab>('about')
  let changed = false
  const touched = () => (changed = true)
  const book = $derived(item.type === 'book')
  const list = (g?: string | string[]) => (Array.isArray(g) ? g : (g ?? '').split(',')).map((x) => x.trim()).filter(Boolean)
  let f = $state(untrack(() => ({ title: item.title, original: item.titleEn ?? '', cover: item.coverUrl ?? '', year: item.year ? String(item.year) : '', duration: item.duration ?? '', tmdb: item.tmdbId ? String(item.tmdbId) : '', genre: list(item.genre), text: item.description ?? '' })))
  let busy = $state(false)
  let looking = $state(false)

  async function save() {
    busy = true
    const data: Partial<MediaItem> = { type: item.type, title: f.title.trim(), titleEn: f.original.trim() || undefined, author: item.author, director: book ? undefined : item.director || item.author, coverUrl: f.cover || undefined, year: parseInt(f.year) || undefined, genre: f.genre, description: f.text || undefined, pages: item.pages, isbn: item.isbn, duration: f.duration || undefined, tmdbId: parseInt(f.tmdb) || undefined }
    const r = await change(() => api.updateMedia(item.id, data), 'update_media', item.uuid ?? item.id, {
      type: data.type, title: data.title, original_title: data.titleEn ?? '', author: data.author || data.director || '', director: data.director ?? '', year: data.year ?? 0, genre_names: f.genre, cover_url: data.coverUrl ?? '', description: data.description ?? '', pages: data.pages ?? 0, duration_min: parseInt(f.duration) || 0, isbn: data.isbn ?? '',
    })
    busy = false
    if (!r) return
    toast(t(r === 'done' ? 'saved' : 'suggestionSent'))
    onClose(changed || r === 'done')
  }
  async function describe() {
    looking = true
    await api.findDescription(item.id).then((d) => (d.description ? (f.text ||= d.description) : toast(t('descriptionFindEmpty'))), () => toast(t('descriptionFindError'), true))
    looking = false
  }

  type Alt = Awaited<ReturnType<typeof api.getAltTitles>>
  let alts = $state.raw<Alt | null>(null)
  const loadAlts = () => api.getAltTitles(item.id).then((a) => (alts = a), () => (alts = []))
  $effect(() => { if (tab === 'more' && !book) void loadAlts() })
  async function bringAlts() {
    busy = true
    await api.importAltTitles(item.id).then(() => (touched(), loadAlts()), failed)
    busy = false
  }
  async function into(keep: Pick) {
    if (!(await ask({ title: t('mergeIntoTitle'), message: `${t('confirmMergeInto', { title: item.title })}\n→ ${keep.title}`, confirm: t('merge'), danger: true }))) return
    await api.mergeMedia(keep.id, { id: item.id }).then(() => { toast(t('mergeIntoDone')); app.shelfVersion++; onClose(false); navigate(mediaPath(keep), { replace: true }) }, failed)
  }
  async function absorb(dup: Pick) {
    if (!(await ask({ title: t('mergeDuplicateTitle'), message: `${dup.title} → ${item.title}`, confirm: t('merge'), danger: true }))) return
    await api.mergeMedia(item.id, { id: dup.id }).then(() => (toast(t('mergeIntoDone')), touched()), failed)
  }
  async function drop() {
    if (!(await ask({ title: t('deleteEntry'), message: t('confirmDeleteEntry'), confirm: t('delete'), danger: true }))) return
    await api.deleteMedia(item.id).then(() => { app.shelfVersion++; onClose(false); navigate('/librarians', { replace: true }) }, failed)
  }
  let merging = $state<'into' | 'from' | null>(null)
</script>

<Dialog title={t(librarian() ? 'editBook' : 'suggestEdit')} width={760} onClose={() => onClose(changed)} action={tab === 'about' ? { label: t(librarian() ? 'save' : 'send'), run: save, disabled: busy || !f.title.trim() } : undefined}>
  <div class="row top"><span class="c"><Cover url={f.cover} title={item.title} /></span><span class="grow"><b class="clamp2">{item.title}</b><span class="muted small">{[book ? item.author : item.director || item.author, item.year].filter(Boolean).join(' · ')}</span></span></div>
  {#if !librarian()}<p class="card muted small">{t('suggestHow')}</p>{/if}
  <div class="tabs"><Tabs line value={tab} onpick={(v) => (tab = v)} options={[
    { id: 'about', label: t('metadata') }, { id: 'people', label: t('castAndCrew') },
    ...(book ? [{ id: 'editions' as const, label: t('editionsTitle') }] : item.type === 'series' ? [{ id: 'episodes' as const, label: t('episodesTitle') }] : []),
    { id: 'links', label: t('connectionsEditorTitle') }, ...(librarian() ? [{ id: 'more' as const, label: t('more') }] : [])]} /></div>
  {#if tab === 'about'}
    <div class="col">
      {#if book}<p class="muted small">{t('titlesInEditions')}</p>{:else}<label class="field"><span>{t('title')}</span><input class="input" bind:value={f.title} /></label>{/if}
      <label class="field"><span>{t('originalTitle')}</span><input class="input" bind:value={f.original} /></label>
      {#if !book}<CoverField bind:value={f.cover} />{/if}
      <div class="three"><label class="field"><span>{t('firstPublished')}</span><input class="input" inputmode="numeric" bind:value={f.year} /></label>{#if !book}<label class="field"><span>{t('duration')}</span><input class="input" bind:value={f.duration} placeholder={t('durationPlaceholder')} /></label><label class="field"><span>TMDB ID</span><input class="input" inputmode="numeric" bind:value={f.tmdb} /></label>{/if}</div>
      <Genres bind:value={f.genre} id={item.id} />
      <div class="field"><label for="edit-text">{t('synopsis')}</label><textarea id="edit-text" class="input" rows="7" bind:value={f.text}></textarea></div>
      {#if librarian() && !f.text.trim()}<div><button class="btn small" disabled={looking} onclick={describe}><Icon name="search" size={15} />{t(looking ? 'descriptionFindLoading' : 'descriptionFindButton')}</button></div>{/if}
    </div>
  {:else if tab === 'people'}<Credits {item} onchange={touched} />
  {:else if tab === 'editions'}<Editions {item} onchange={touched} />
  {:else if tab === 'episodes'}<EpisodesEdit {item} onchange={touched} />
  {:else if tab === 'links'}<ConnectionsEdit {item} onchange={touched} />
  {:else}
    {#if !book}<section class="col"><div class="row between wrap"><h3>{t('altTitles')} <span class="muted nums">{alts?.length || ''}</span></h3><button class="btn small" disabled={busy} onclick={bringAlts}><Icon name="download" size={15} />{t(busy ? 'importing' : 'importFromTmdb')}</button></div>
      <div class="alts">{#each alts ?? [] as a (a.id)}<details><summary class="row small"><span class="tag">{(a.language || a.country_code).toUpperCase()}</span><b class="grow">{a.title}</b>{#if a.title_type}<span class="muted">{a.title_type}</span>{/if}</summary>{#if a.overview}<p class="muted small">{a.overview}</p>{/if}</details>{/each}</div></section>{/if}
    {#if item.type !== 'series'}
      {#each [['from', 'mergeDuplicateTitle', 'mergeDuplicateHint'], ['into', 'mergeIntoTitle', 'mergeIntoHint']] as const as [k, title, hint] (k)}
        <section class="col"><h3>{t(title)}</h3><p class="muted small">{t(hint)}</p>{#if merging === k}<MediaPicker type={item.type} exclude={item.id} limit={8} onpick={k === 'into' ? into : absorb} />{:else}<div><button class="btn small" onclick={() => (merging = k)}><Icon name="merge" size={15} />{t('merge')}</button></div>{/if}</section>
      {/each}
    {/if}
    <section><button class="btn danger" onclick={drop}><Icon name="trash" size={16} />{t('deleteEntry')}</button></section>
  {/if}
</Dialog>
{#if edit.note}<SuggestNote />{/if}

<style>
  label[for] { font-size: 0.8rem; color: var(--muted); font-weight: 560; }
  .top { gap: 0.9rem; } .top .grow > * { display: block; } .top .clamp2 { display: -webkit-box; }
  .c { width: 46px; flex-shrink: 0; }
  .card { margin-top: 0.8rem; }
  .tabs { margin: 0.9rem 0 1.1rem; }
  .three { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 0.8rem; }
  section { margin-bottom: 1.8rem; }
  .alts { max-height: 320px; overflow-y: auto; } summary { cursor: pointer; padding: 0.35rem 0; list-style: none; }
</style>
