<script lang="ts">
  import { untrack } from 'svelte'
  import { i18n, t } from '@/state/i18n.svelte'
  import { app, failed, toast } from '@/state/app.svelte'
  import { auth, signedIn } from '@/state/auth.svelte'
  import { prefs } from '@/state/prefs.svelte'
  import { page as ownPage } from '@/state/router.svelte'
  import { authedFetch } from '@/lib/api'
  import { day, dayToUnix, today } from '@/lib/dates'
  import { langNames } from '@/lib/mediaLangs'
  import type { CreditPerson, Edition, MediaCredits } from '@/lib/mediaMap'
  import { picture, openUrl } from '@/lib/native'
  import { coverColor } from '@/lib/coverColor'
  import { TYPE_META } from '@/lib/typeMeta'
  import { isLibrarian } from '@/services/librarianService'
  import { libraryService } from '@/services/libraryService'
  import { tagService } from '@/services/tagService'
  import type { AppliedTag, MediaItem } from '@/types'
  import Avatar from '@/ui/Avatar.svelte'
  import Cover from '@/ui/Cover.svelte'
  import DateField from '@/ui/DateField.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import PillSelect from '@/ui/PillSelect.svelte'
  import Rail from '@/ui/Rail.svelte'
  import Search from '@/ui/Search.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Stars from '@/ui/Stars.svelte'
  import Editor from '@/components/text/Editor.svelte'
  import RichText from '@/components/text/RichText.svelte'
  import MediaEditor from '@/components/edit/MediaEditor.svelte'
  import Awards from '@/components/media/Awards.svelte'
  import Connections from '@/components/media/Connections.svelte'
  import EpisodeDialog from '@/components/media/EpisodeDialog.svelte'
  import Episodes from '@/components/media/Episodes.svelte'
  import History from '@/components/media/History.svelte'
  import Note from '@/components/media/Note.svelte'
  import Recommendations from '@/components/media/Recommendations.svelte'
  import Reviews from '@/components/media/Reviews.svelte'
  import ShareMedia from '@/components/media/ShareMedia.svelte'
  import StatusButton from '@/components/media/StatusButton.svelte'

  // A book, a film or a series: what it is, what you did with it, what others say.
  let { id, editing = false }: { id: string; editing?: boolean } = $props()
  const at = ownPage()

  type Other = { language: string; title: string; overview: string }
  const PER = 12
  let item = $state<MediaItem | null>(null)
  let loading = $state(true)
  let credits = $state.raw<MediaCredits | null>(null)
  let editions = $state.raw<Edition[]>([])
  let editionCount = $state(0)
  let editionPage = 0
  let isbn = $state('')
  let titles = $state.raw<Other[]>([])
  let tags = $state.raw<AppliedTag[]>([])
  let average = $state({ value: 0, count: 0 })
  let version = $state(0)
  let tint = $state<string | null>(null)
  let wholeCast = $state(false)
  let wholeText = $state(false)
  let writing = $state(false)
  let review = $state('')
  let open = $state<'share' | 'edit' | null>(untrack(() => editing) ? 'edit' : null)
  let episode = $state(at.get('episode'))

  const book = $derived(item?.type === 'book')
  const get = async <T,>(what: string) => {
    const r = await authedFetch(`/api/media/${id}/${what}`)
    return r.ok ? ((await r.json()) as T) : null
  }
  async function load() {
    try {
      item = (await libraryService.getItem(id)) ?? null
    } catch (e) {
      failed(e)
    }
    loading = false
    version++
  }
  $effect(() => {
    void auth.user?.id
    void load()
  })
  $effect(() => {
    void version
    void tagService.getAppliedTags(id).then((x) => (tags = x), () => {})
  })
  $effect(() => {
    if (item?.type === 'book') void get<{ editions?: Edition[]; total?: number }>(`editions?page=0&limit=${PER}`).then((d) => ((editions = d?.editions ?? []), (editionCount = d?.total ?? editions.length)), () => {})
    else if (item) void get<{ titles?: Other[] }>('alt-titles').then((d) => (titles = d?.titles ?? []), () => {})
  })
  async function moreEditions() {
    const d = await get<{ editions?: Edition[] }>(`editions?page=${++editionPage}&limit=${PER}`)
    editions = [...editions, ...(d?.editions ?? []).filter((e) => !editions.some((x) => x.id === e.id))]
  }

  // The printing shown: the one in the address, else the one being read, else the main one.
  const edition = $derived(editions.find((e) => e.uuid && e.uuid === at.get('e')) ?? editions.find((e) => e.id === item?.editionId) ?? editions.find((e) => e.is_primary))
  const languages = $derived([...new Set(titles.map((x) => x.language).filter(Boolean))])
  const language = $derived(at.get('lang') || (languages.includes(prefs.mediaLang) ? prefs.mediaLang : ''))
  const other = $derived.by(() => {
    const hits = titles.filter((x) => x.language === language && x.title)
    return language ? (hits.find((x) => x.overview) ?? hits[0]) : undefined
  })
  const title = $derived(other?.title || edition?.title || item?.title || '')
  const coverUrl = $derived(edition?.cover_url || item?.coverUrl)
  const about = $derived(edition?.description || other?.overview || item?.description || '')
  const pages = $derived(item?.customPages || edition?.pages || item?.pages)
  /** As it is shown here, for the dialogs. */
  const shown = $derived(item && { ...$state.snapshot(item), title, coverUrl, pages })
  $effect(() => void get<MediaCredits>(`credits${edition?.language ? `?lang=${edition.language}` : ''}`).then((c) => c && (credits = c), () => {}))
  $effect(() => {
    if (coverUrl) void coverColor(picture(coverUrl)!).then((c) => (tint = c))
  })

  async function pickEdition(e: Edition) {
    const off = edition?.id === e.id && (at.get('e') || item?.editionId)
    at.set({ e: off ? null : (e.uuid ?? null), lang: off ? null : (e.language ?? null) })
    if (!item) return
    item.editionId = off ? undefined : e.id
    if (item.status) await libraryService.setEdition(item.id, off ? 0 : e.id).catch(failed)
  }
  const patch = async (change: Partial<MediaItem>) => {
    if (!item || !signedIn('shelf')) return
    const was = $state.snapshot(item)
    Object.assign(item, change)
    await libraryService.updateItem(item.id, change).then(() => app.shelfVersion++, (e) => ((item = was), failed(e)))
  }
  const rate = (v?: number) => patch({ rating: v }).then(() => void version++)
  async function saveReview() {
    if (!item) return
    const text = review
    writing = false
    item.review = text
    await libraryService.setReview(item.id, text).then(() => (toast(t('saved')), void version++), failed)
  }
  function dates(started: string, finished: string) {
    if (!item) return
    item.startedAt = started ? new Date(dayToUnix(started) * 1000).toISOString() : undefined
    item.finishedAt = finished ? new Date(dayToUnix(finished) * 1000).toISOString() : undefined
    libraryService.setReadDates(item.id, { started_at: dayToUnix(started), finished_at: dayToUnix(finished) }).then(() => void version++, failed)
  }

  const makers = $derived((book ? credits?.authors : credits?.directors) ?? [])
  const genres = $derived([item?.genre ?? []].flat())
  const facets = $derived([...new Set(tags.map((x) => x.facetKey))].map((k) => tags.filter((x) => x.facetKey === k)))
  const cast = $derived(credits?.cast ?? [])
  const shownCast = $derived(wholeCast ? cast : cast.slice(0, 9))
  const facts = $derived.by(() => {
    if (!item || !book) return []
    const lang = (c?: string) => c && langNames(c).native
    return ([
      ['ISBN', edition?.isbn13 || edition?.isbn10 || item.isbn], [t('pages'), pages], [t('publisher'), edition?.publisher], [t('publishedYear'), edition?.published_year],
      [t('language'), lang(edition?.language)], [t('firstPublished'), item.year], [t('originalLanguage'), lang(item.originalLanguage)], [t('originalTitle'), item.titleEn !== item.title && item.titleEn],
    ] as [string, unknown][]).filter(([, v]) => v)
  })
  const line = $derived(item ? [t(TYPE_META[item.type].labelKey), item.year, book ? pages && t('pagesCount', { count: pages }) : item.duration] .filter(Boolean).join(' · ') : '')
  const shownEditions = $derived.by(() => {
    const n = isbn.replace(/[^0-9Xx]/g, '')
    return n ? editions.filter((e) => e.isbn13?.includes(n) || e.isbn10?.includes(n)) : editions
  })
</script>

{#snippet people(label: string, list: { person: CreditPerson; character?: string }[])}
  {#if list.length}
    <section>
      <h2>{label}</h2>
      <div class="people">
        {#each list as c, i (c.person.uuid + i)}
          <a class="row" href="/p/{c.person.uuid}"><Avatar id={c.person.uuid} url={c.person.photo_url} name={c.person.name} size={38} /><span class="grow"><span class="strong small cut">{c.person.name}</span>{#if c.character}<span class="muted tiny cut">{c.character}</span>{/if}</span></a>
        {/each}
        {#if list === shownCast && cast.length > list.length}<button class="btn ghost small" onclick={() => (wholeCast = true)}>{t('nMore', { n: cast.length - list.length })}</button>{/if}
      </div>
    </section>
  {/if}
{/snippet}
{#snippet actions()}
  <IconButton icon="heart" label={t(item!.favorite ? 'saved' : 'save')} size={20} filled={item!.favorite} pressed={item!.favorite} onclick={() => patch({ favorite: !item!.favorite })} />
  <IconButton icon="share" label={t('share')} size={20} onclick={() => (open = 'share')} />
  {#if auth.user}<IconButton icon="pencil" label={t(isLibrarian(auth.user.role) ? 'edit' : 'suggestEdit')} size={20} onclick={() => (open = 'edit')} />{/if}
{/snippet}

{#if loading}<Skeleton count={4} />
{:else if !item || !shown}<Empty icon="search" title={t('itemNotFound')} />
{:else}
  {@const it = item}
  <div class="glow" style:--tint={tint ?? 'transparent'}></div>
  <div class="media">
    <div class="art"><Cover url={coverUrl} {title} author={it.author} eager /></div>
    <header class="col">
      <div class="row wrap small muted"><Icon name={TYPE_META[it.type].icon} size={15} />{line}
        {#if languages.length}<PillSelect label={t('language')} value={language} options={[{ id: '', label: t('originalLang') }, ...languages.map((l) => ({ id: l, label: langNames(l).native }))]} onchange={(l) => at.set({ lang: l || null })} />{/if}
      </div>
      <h1 class="text">{title}</h1>
      {#if makers.length || it.author || it.director}
        <p class="by">{t(book ? 'by' : 'directedBy')} {#if makers.length}{#each makers as m, i (m.person.uuid)}{i ? ', ' : ''}<a href="/p/{m.person.uuid}">{m.person.name}</a>{/each}{:else if it.makerUuid}<a href="/p/{it.makerUuid}">{book ? it.author : it.director || it.author}</a>{:else}<span class="strong">{book ? it.author : it.director || it.author}</span>{/if}</p>
      {/if}
      {#if average.count}<div class="row"><span class="score nums">{(average.value / 2).toFixed(1)}</span><div><Stars value={average.value} size={15} /><span class="muted tiny">{t('ratingsCountLabel', { n: average.count.toLocaleString(i18n.language) })}</span></div></div>{:else}<span class="muted small">{t('noRatingsReviews')}</span>{/if}
    </header>
    <aside>
      <StatusButton wide item={shown} status={it.status} onchange={() => void load()} />
      <div class="row acts">{@render actions()}</div>
      <div class="col rate">
        <span class="label">{t('rating')}</span>
        <Stars value={it.rating} size={30} onchange={rate} onclear={() => rate(undefined)} />
      </div>
      {#if auth.user && it.status}
        <Note id={it.id} note={it.note} onchange={(n) => (it.note = n)} />
        <details>
          <summary class="row between"><span class="label">{t('historyTitle')}</span><Icon name="chevron" size={15} /></summary>
          <div class="col past">
            <div class="two">
              {#if it.type !== 'movie'}<div class="field"><span>{t(book ? 'dateStarted' : 'dateStartedWatching')}</span><DateField value={day(it.startedAt ?? '')} max={day(it.finishedAt ?? '') || today()} onchange={(d) => dates(d, day(it.finishedAt ?? ''))} /></div>{/if}
              <div class="field"><span>{t(book ? 'dateFinished' : 'dateFinishedWatching')}</span><DateField value={day(it.finishedAt ?? '')} min={day(it.startedAt ?? '') || undefined} max={today()} onchange={(d) => dates(day(it.startedAt ?? ''), d)} /></div>
            </div>
            <History item={it} {version} />
          </div>
        </details>
      {/if}
    </aside>

    <div class="body">
      <section>
        <p class="text about" class:cut4={!wholeText}>{about || t('noDescription')}</p>
        {#if about.length > 420}<button class="accent small strong start" onclick={() => (wholeText = !wholeText)}>{t(wholeText ? 'showLess' : 'showAll')}</button>{/if}
        {#if genres.length}<div class="row wrap tags">{#each genres as g (g)}<a class="tag" href="/search?genre={encodeURIComponent(g)}">{g}</a>{/each}</div>{/if}
      </section>
      <Awards subject="media" id={it.id} edit={isLibrarian(auth.user?.role)} />
      {#if facets.length}
        <section>
          <h2>{t('userOpinions')}</h2>
          {#each facets as f (f[0].facetKey)}<div class="row wrap tags"><span class="muted small facet">{f[0].facetLabel}</span>{#each f as x (x.id)}<span class="tag" style:color={x.color} style:background="color-mix(in srgb, {x.color} 13%, transparent)">{x.label}</span>{/each}</div>{/each}
        </section>
      {/if}
      {#if it.type === 'series'}<Episodes id={it.id} />{/if}
      {@render people(t('cast'), shownCast)}
      {@render people(t('writers'), credits?.writers ?? [])}
      {@render people(t('translators'), credits?.translators ?? [])}
      {#if facts.length || it.workId}
        <section>
          <h2>{t('details')}</h2>
          <dl>{#each facts as [k, v] (k)}<div><dt class="muted small">{k}</dt><dd class="text">{v}</dd></div>{/each}{#if it.workId}<div><dt class="muted small">OpenLibrary</dt><dd><button class="accent" onclick={() => openUrl(`https://openlibrary.org${it.workId}`)}>{it.workId.replace('/works/', '')}</button></dd></div>{/if}</dl>
        </section>
      {/if}
      {#if book && editions.length}
        <section>
          <div class="row between"><h2>{t('editions')} <span class="muted small nums">{editionCount}</span></h2>{#if editionCount > 4}<div class="isbn"><Search bind:value={isbn} placeholder={t('findByIsbn')} /></div>{/if}</div>
          <p class="muted small">{t('selectEditionHint')}</p>
          <Rail>
            {#each shownEditions as e (e.id)}
              <button class="edition" class:on={edition?.id === e.id} onclick={() => pickEdition(e)}>
                <span class="ec"><Cover url={e.cover_url || it.coverUrl} title={e.title || it.title} author={it.author} />{#if edition?.id === e.id}<i><Icon name="check" size={14} /></i>{/if}</span>
                <span class="strong small clamp2">{e.title || it.title}</span>
                <span class="muted tiny clamp2">{[e.language?.toUpperCase(), e.publisher, e.published_year, e.pages && t('pagesCount', { count: e.pages })].filter(Boolean).join(' · ')}</span>
              </button>
            {/each}
            {#if !isbn && editions.length < editionCount}<button class="btn soft" onclick={moreEditions}>{t('loadMore')}</button>{/if}
          </Rail>
        </section>
      {/if}
      <Connections id={it.id} />
      <Recommendations id={it.id} />
      {#if auth.user}
        <section>
          <h2>{t('yourReview')}</h2>
          {#if writing}
            <Editor bind:value={review} autofocus placeholder={t('reviewPlaceholder', { type: t(TYPE_META[it.type].labelKey).toLowerCase() })} />
            <div class="row end"><button class="btn ghost" onclick={() => (writing = false)}>{t('cancel')}</button><button class="btn primary" onclick={saveReview}>{t('save')}</button></div>
          {:else if it.review}
            <RichText html={it.review} /><button class="accent small strong start" onclick={() => ((review = it.review ?? ''), (writing = true))}>{t('edit')}</button>
          {:else}<button class="input muted write" onclick={() => ((review = ''), (writing = true))}>{t('reviewPlaceholder', { type: t(TYPE_META[it.type].labelKey).toLowerCase() })}</button>{/if}
        </section>
      {/if}
      <Reviews item={it} anchor={at.get('review')} {version} onaverage={(value, count) => !average.count && (average = { value, count })} />
    </div>
  </div>
  {#if open === 'share'}<ShareMedia item={shown} onClose={() => (open = null)} />{:else if open === 'edit' && item}<MediaEditor {item} onClose={(changed) => { open = null; if (changed) void load() }} />{/if}
{/if}
{#if episode}<EpisodeDialog uuid={episode} onClose={() => { episode = ''; at.set({ episode: null }) }} />{/if}

<style>
  .glow { position: absolute; inset: 0 0 auto; height: 380px; pointer-events: none; background: linear-gradient(color-mix(in srgb, var(--tint) 26%, transparent), transparent); z-index: -1; }
  .media { display: grid; gap: 1.6rem 2.6rem; max-width: 1060px; margin: 0.8rem auto 0; }
  .media { grid-template: 'art head' auto 'side body' 1fr / 232px minmax(0, 1fr); }
  .art { grid-area: art; }
  .art :global(.cover) { box-shadow: 0 16px 44px rgb(0 0 0 / 0.28); }
  header { grid-area: head; gap: 0.6rem; justify-content: center; }
  header .row { gap: 0.6rem; }
  h1 { font-size: 2.1rem; line-height: 1.15; }
  .by a { font-weight: 600; }
  .by a:hover { color: var(--accent); }
  header .row > div { display: grid; gap: 0.15rem; }
  .score { font-size: 1.9rem; font-weight: 700; }
  aside { grid-area: side; display: flex; flex-direction: column; gap: 1.2rem; }
  .acts { justify-content: center; gap: 0.6rem; }
  .rate { align-items: center; gap: 0.35rem; }
  .body { grid-area: body; display: flex; flex-direction: column; gap: 2.2rem; min-width: 0; }
  section { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; }
  .about { line-height: 1.6; white-space: pre-line; }
  .cut4 { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 6; line-clamp: 6; overflow: hidden; }
  .start { align-self: flex-start; }
  .tags { gap: 0.4rem; }
  .facet { min-width: 110px; }
  .people { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 0.7rem 1rem; }
  .people .row { gap: 0.7rem; }
  .people a:hover .strong { color: var(--accent); }
  .people .grow > span { display: block; }
  dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 0.9rem 1.2rem; margin: 0; }
  dd { margin: 0.1rem 0 0; font-weight: 540; overflow-wrap: anywhere; }
  .isbn { width: 190px; }
  .edition { display: flex; flex-direction: column; gap: 0.35rem; text-align: left; }
  .ec { position: relative; border-radius: 9px; }
  .on .ec { box-shadow: 0 0 0 3px var(--bg), 0 0 0 5.5px var(--accent); }
  .ec i { position: absolute; top: 7px; right: 7px; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; color: var(--bg); background: var(--accent); }
  .write { text-align: left; min-height: 3.4rem; }
  .two { display: grid; gap: 0.7rem; }
  details summary { list-style: none; cursor: pointer; min-height: 30px; }
  details[open] summary :global(svg) { rotate: 90deg; }
  .past { gap: 1.3rem; padding-top: 0.6rem; }
  @container screen (max-width: 720px) {
    .media { grid-template: 'art head' auto 'side side' auto 'body body' auto / 118px minmax(0, 1fr); gap: 1.3rem 1.1rem; margin-top: 0.3rem; }
    h1 { font-size: 1.45rem; }
    .rate { flex-direction: row; justify-content: space-between; }
    .facet { min-width: 100%; }
  }
</style>
