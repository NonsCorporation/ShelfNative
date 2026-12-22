<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { app, ask, failed } from '@/state/app.svelte'
  import { auth } from '@/state/auth.svelte'
  import { openMedia } from '@/state/media.svelte'
  import { prefs, setPref } from '@/state/prefs.svelte'
  import { page as ownPage, scroller } from '@/state/router.svelte'
  import { shelf as mine } from '@/state/shelf.svelte'
  import { collectionService } from '@/services/collectionService'
  import { libraryService, type LibrarySearchQuery } from '@/services/libraryService'
  import { fetchPublicProfile } from '@/services/userService'
  import type { Collection, MediaItem, MediaType, ShelfStatus } from '@/types'
  import Shelves, { type ShelfKey } from '@/components/library/Shelves.svelte'
  import CollectionDialog from '@/components/library/CollectionDialog.svelte'
  import AddToCollection from '@/components/library/AddToCollection.svelte'
  import ExportDialog from '@/components/import/ExportDialog.svelte'
  import ImportDialog from '@/components/import/ImportDialog.svelte'
  import ScanDialog from '@/components/import/ScanDialog.svelte'
  import MediaCard from '@/components/media/MediaCard.svelte'
  import MediaRow from '@/components/media/MediaRow.svelte'
  import StatusButton from '@/components/media/StatusButton.svelte'
  import DateField from '@/ui/DateField.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon, { type IconName } from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Pages from '@/ui/Pages.svelte'
  import Popover from '@/ui/Popover.svelte'
  import Search from '@/ui/Search.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'

  // Your shelf, or someone else's (`id`: their name) to look through and compare with your own.
  let { id = '' }: { id?: string } = $props()
  // svelte-ignore state_referenced_locally
  const theirs = !!id && id !== auth.user?.username && id !== auth.user?.uuid

  const at = ownPage()
  const PER_PAGE = 48
  const SORTS = { activity: 'sortActivity', added: 'sortAdded', date_end: 'sortDateEnd', rating: 'sortRating', reviewed: 'sortReviewed', title: 'sortTitle', year: 'sortYear' } as const
  type Sort = keyof typeof SORTS
  const TYPES = [['', 'all'], ['book', 'books'], ['movie', 'movies'], ['series', 'seriesPlural']] as const

  const shelf = $derived((at.get('shelf') || 'all') as ShelfKey)
  const collection = $derived(Number(at.get('collection')) || null)
  const type = $derived(at.get('type') as MediaType | '')
  const sort = $derived((at.get('sort') || 'activity') as Sort)
  const up = $derived(at.get('dir') === 'asc')
  const page = $derived(Math.max(1, Number(at.get('page')) || 1))
  const FILTERS = ['genre', 'year', 'author', 'director', 'actor', 'added_from', 'added_to', 'finished_from', 'finished_to'] as const
  const f = $derived(Object.fromEntries(FILTERS.map((k) => [k, at.get(k)])) as Record<(typeof FILTERS)[number], string>)
  const compare = $derived(at.get('compare') as '' | 'shared' | 'theirs')
  const rated = $derived(at.get('rated') === '1')
  const reviewed = $derived(at.get('reviewed') === '1')
  const filters = $derived(FILTERS.filter((k) => f[k]).length + Number(rated) + Number(reviewed) + Number(!!compare))
  const set = (changes: Record<string, string | null>) => at.set({ page: null, ...changes })

  let query = $state(at.get('q'))
  let typing: ReturnType<typeof setTimeout>
  const typed = () => (clearTimeout(typing), (typing = setTimeout(() => set({ q: query.trim() }), 250)))
  const q = $derived(at.get('q'))

  let owner = $state<{ id: number; name: string } | null>(null)
  let missing = $state(false)
  let theirCollections = $state<Collection[]>([])
  // svelte-ignore state_referenced_locally
  if (theirs)
    void fetchPublicProfile(id).then(async (p) => {
      if (!p) return void (missing = true)
      owner = { id: p.id, name: p.name || p.username }
      theirCollections = await collectionService.getUserCollections(p.id).catch(() => [])
    })
  const collections = $derived(theirs ? theirCollections : mine.collections)
  const inside = $derived(collections.find((c) => c.id === collection))

  let items = $state.raw<MediaItem[]>([])
  let total = $state(0)
  let loading = $state(true)
  let version = $state(0)
  /** Mine, by id, beside someone else's. */
  let own = $state<Record<string, { status?: ShelfStatus; rating?: number }>>({})
  let stats = $state<{ total: number; books: number; movies: number; done: number; avg: string } | null>(null)

  // The server searches, sorts and cuts into pages, except for what it cannot filter by: then all of it is brought here.
  const server = $derived(!FILTERS.some((k) => f[k]) && shelf !== 'favorites' && sort !== 'reviewed' && !(theirs && (collection || compare)))
  $effect(() => {
    void version
    void app.shelfVersion
    if (theirs && !owner) return
    const who = owner?.id
    const ask: LibrarySearchQuery | null = server
      ? { status: shelf === 'all' ? undefined : (shelf as ShelfStatus), type: type || undefined, collectionId: collection ?? undefined, query: q || undefined, ratedOnly: rated, reviewedOnly: reviewed, sort: sort === 'date_end' ? 'finished' : sort === 'reviewed' ? 'added' : sort, dir: up ? 'asc' : 'desc', page: page - 1, perPage: PER_PAGE }
      : null
    let gone = false
    void (async () => {
      try {
        const got = ask ? await libraryService.searchLibrary(ask, who) : await (who ? libraryService.getUserItems(who) : libraryService.getItems()).then((all) => ({ items: all, total: all.length }))
        if (gone) return
        items = got.items
        total = got.total
        if (theirs && auth.user) {
          const [st, ra] = await Promise.all([libraryService.getStatuses(got.items.map((i) => i.id)), libraryService.getMyRatings()])
          if (!gone) own = Object.fromEntries([...st].map(([k, status]) => [k, { status, rating: ra.get(k) }]))
        }
      } catch (e) {
        if (!gone) failed(e)
      }
      if (!gone) loading = false
    })()
    return () => (gone = true)
  })
  $effect(() => {
    void version
    void app.shelfVersion
    if (theirs && !owner) return
    const who = owner?.id
    const n = (q: Omit<LibrarySearchQuery, 'page' | 'perPage'>) => libraryService.countLibrary(q, who)
    void Promise.all([n({}), n({ type: 'book' }), n({ type: 'movie' }), n({ status: 'done' }), libraryService.getRatingAverage(who)]).then(([total, books, movies, done, r]) => (stats = { total, books, movies, done, avg: r.count ? (r.average / 2).toFixed(1) : '—' }), () => {})
  })

  const has = (hay: string | undefined, n: string) => !n || !!hay?.toLowerCase().includes(n.toLowerCase())
  const found = $derived.by(() => {
    if (server) return items
    const day = (d?: string) => (d ?? '').slice(0, 10)
    const l = items.filter(
      (i) =>
        (shelf === 'all' || (shelf === 'favorites' ? i.favorite : (i.status ?? 'wishlist') === shelf)) &&
        (!collection || i.collectionIds?.includes(collection)) && (!type || i.type === type) && (has(i.title, q) || has(i.author, q)) &&
        (!f.year || String(i.year) === f.year.trim()) && has([i.genre].flat().join(','), f.genre) &&
        (!f.author || (i.type === 'book' && has(i.author, f.author))) && (!f.director || (i.type !== 'book' && has(i.director, f.director))) && (!f.actor || !!i.actors?.some((a) => has(a, f.actor))) &&
        (!rated || !!i.rating) && (!reviewed || !!i.review?.trim()) &&
        (!f.added_from || day(i.dateAdded) >= f.added_from) && (!f.added_to || day(i.dateAdded) <= f.added_to) &&
        ((!f.finished_from && !f.finished_to) || (!!i.finishedAt && (!f.finished_from || day(i.finishedAt) >= f.finished_from) && (!f.finished_to || day(i.finishedAt) <= f.finished_to))) &&
        (!compare || (compare === 'shared') === !!own[i.id]),
    )
    const by: Record<Sort, (a: MediaItem, b: MediaItem) => number> = {
      rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0),
      title: (a, b) => a.title.localeCompare(b.title),
      year: (a, b) => (b.year ?? 0) - (a.year ?? 0),
      reviewed: (a, b) => Number(!!b.review?.trim()) - Number(!!a.review?.trim()) || (b.dateAdded ?? '').localeCompare(a.dateAdded ?? ''),
      activity: (a, b) => (b.lastActivityAt ?? b.dateAdded ?? '').localeCompare(a.lastActivityAt ?? a.dateAdded ?? ''),
      date_end: (a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''),
      added: (a, b) => (b.dateAdded ?? '').localeCompare(a.dateAdded ?? ''),
    }
    l.sort(by[sort])
    return up ? l.reverse() : l
  })
  const count = $derived(server ? total : found.length)
  const pages = $derived(Math.max(1, Math.ceil(count / PER_PAGE)))
  const shown = $derived(server ? found : found.slice((page - 1) * PER_PAGE, page * PER_PAGE))
  const makers = (book: boolean) => [...new Set(items.filter((i) => (i.type === 'book') === book).map((i) => (book ? i.author : i.director)).filter(Boolean))].sort() as string[]

  // How far along the ones being read or watched are.
  let progress = $state<Record<string, { label: string; pct: number }>>({})
  $effect(() => {
    if (theirs) return
    for (const i of shown.filter((x) => x.status === 'active' && x.type !== 'movie'))
      void (async () => {
        if (i.type === 'book') {
          const last = (await libraryService.getProgress(i.id))[0]
          if (last?.page) progress[i.id] = { label: i.pages ? t('pageShort', { n: last.page, total: i.pages }) : t('pageOnly', { n: last.page }), pct: i.pages ? Math.min(100, (last.page / i.pages) * 100) : last.progress_pct }
        } else {
          const { watched, total } = await libraryService.getEpisodeStats(i.id)
          if (watched) progress[i.id] = { label: t('epShort', { n: watched, total }), pct: total ? (watched / total) * 100 : 0 }
        }
      })().catch(() => {})
  })

  // Doing something to several at once.
  let picked = $state<string[] | null>(null)
  let busy = $state(false)
  const pick = (k: string) => (picked = picked!.includes(k) ? picked!.filter((x) => x !== k) : [...picked!, k])
  const allPicked = $derived(!!picked && shown.length > 0 && shown.every((i) => picked!.includes(i.id)))
  async function batch(to: ShelfStatus | 'remove') {
    const ids = $state.snapshot(picked!)
    if (to === 'remove' && !(await ask({ title: t('removeFromShelf'), message: t('batchRemoveConfirm', { n: ids.length }), confirm: t('remove') }))) return
    busy = true
    await (to === 'remove' ? libraryService.bulkRemove(ids) : libraryService.bulkSetStatus(ids, to)).catch(failed)
    busy = false
    picked = null
    version++
  }
  const BATCH: { id: ShelfStatus | 'remove'; label: string; icon: IconName }[] = [
    { id: 'done', label: 'batchMarkFinished', icon: 'done' },
    { id: 'active', label: 'batchMarkReading', icon: 'clock' },
    { id: 'wishlist', label: 'batchMarkWishlist', icon: 'bookmark' },
    { id: 'dnf', label: 'batchMarkDNF', icon: 'stop' },
    { id: 'remove', label: 'batchRemove', icon: 'trash' },
  ]

  let settings = $state<Collection | null>(null)
  let adding = $state(false)
  // `?add=import` from the settings.
  const moving = $derived(theirs ? '' : at.get('add'))
  const stop = (changed = false) => { at.set({ add: null }); if (changed) version++ }
  const heading = $derived(owner ? t('libraryOf', { name: owner.name }) : inside ? inside.name : shelf === 'all' ? t('library') : t({ wishlist: 'shelfWishlist', active: 'shelfActive', done: 'shelfDone', dnf: 'shelfDNF', favorites: 'favorites' }[shelf]))
  const pickShelf = (s: ShelfKey) => set({ shelf: s === 'all' ? null : s, collection: null })
  const pickCollection = (c: number | null) => set({ collection: c ? String(c) : null, shelf: null })
  const turnPage = (p: number) => (at.set({ page: p === 1 ? null : String(p) }), scroller()?.scrollTo({ top: 0 }))
</script>

{#snippet side()}
  <Shelves {shelf} {collection} {collections} readOnly={theirs} listsAt={auth.user ? `/lists?by=${encodeURIComponent(auth.user.username)}` : '/lists'} onshelf={pickShelf} oncollection={pickCollection} onsettings={(c) => (settings = c)} />
{/snippet}

{#if missing}<Empty icon="person" title={t('userNotFound')} />
{:else}
  <div class="library">
    <aside>{@render side()}</aside>
    <div class="content">
      <header class="row between wrap">
        <div class="row title">
          <h1>{heading}</h1><span class="muted nums">{count}</span>
        </div>
        {#if stats}
          <dl class="stats small">
            {#each [['statBooks', stats.books], ['statMovies', stats.movies], ['statFinished', stats.done], ['statAvg', stats.avg]] as const as [k, v] (k)}<div><dt class="muted">{t(k)}</dt><dd class="strong nums">{v}</dd></div>{/each}
          </dl>
        {/if}
      </header>

      <div class="phone-shelves scroll-x">
        <Popover label={t('collections')} icon="folder" class="chip" width={280}>{#snippet children()}{@render side()}{/snippet}</Popover>
        {#each ['all', 'wishlist', 'active', 'done', 'dnf', ...(theirs ? [] : ['favorites'])] as ShelfKey[] as s (s)}
          <button class="chip" class:on={shelf === s && !collection} onclick={() => pickShelf(s)}>{t({ all: 'allItems', wishlist: 'shelfWishlist', active: 'shelfActive', done: 'shelfDone', dnf: 'shelfDNF', favorites: 'favorites' }[s])}</button>
        {/each}
      </div>

      <div class="row wrap tools">
        <div class="find"><Search bind:value={query} placeholder={t('searchLibrary')} oninput={typed} onsubmit={typed} /></div>
        <div class="scroll-x types">
          {#each TYPES as [k, label] (k)}<button class="chip" class:on={type === k} onclick={() => set({ type: k || null })}>{t(label)}</button>{/each}
        </div>
        <div class="row icons">
          <Popover label={t('sortBy')} menu width={210} class="chip">
            {#snippet trigger()}<Icon name={up ? 'sortUp' : 'sortDown'} size={16} />{t(SORTS[sort])}{/snippet}
            {#snippet children()}
              {#each Object.entries(SORTS) as [k, label] (k)}<button onclick={() => set({ sort: k === 'activity' ? null : k })}><span class="grow">{t(label)}</span>{#if sort === k}<Icon name="check" size={16} />{/if}</button>{/each}
              <hr />
              <button onclick={() => set({ dir: up ? null : 'asc' })}><Icon name={up ? 'sortDown' : 'sortUp'} size={17} />{up ? '↓' : '↑'}</button>
            {/snippet}
          </Popover>
          <Popover label={t('filters')} width={320} class="chip {filters ? 'on' : ''}">
            {#snippet trigger()}<Icon name="sliders" size={16} />{#if filters}{filters}{/if}{/snippet}
            {#snippet children()}
              <div class="col filters">
                <div class="row wrap">
                  <button class="chip" class:on={rated} onclick={() => set({ rated: rated ? null : '1' })}>{t('hasRating')}</button>
                  <button class="chip" class:on={reviewed} onclick={() => set({ reviewed: reviewed ? null : '1' })}>{t('hasReview')}</button>
                </div>
                {#if theirs && auth.user}
                  <div class="row wrap">{#each [['', 'compareAll'], ['shared', 'compareShared'], ['theirs', 'compareOnlyTheirs']] as const as [k, l] (k)}<button class="chip" class:on={compare === k} onclick={() => set({ compare: k || null })}>{t(l)}</button>{/each}</div>
                {/if}
                <div class="two">
                  <input class="input" value={f.genre} placeholder={t('genre')} oninput={(e) => set({ genre: e.currentTarget.value })} />
                  <input class="input" value={f.year} placeholder={t('year')} inputmode="numeric" oninput={(e) => set({ year: e.currentTarget.value })} />
                </div>
                {#if !type || type === 'book'}<input class="input" value={f.author} placeholder={t('author')} list="makers" oninput={(e) => set({ author: e.currentTarget.value })} /><datalist id="makers">{#each makers(true) as m (m)}<option value={m}></option>{/each}</datalist>{/if}
                {#if type !== 'book'}
                  <input class="input" value={f.director} placeholder={t('director')} list="directors" oninput={(e) => set({ director: e.currentTarget.value })} /><datalist id="directors">{#each makers(false) as m (m)}<option value={m}></option>{/each}</datalist>
                  <input class="input" value={f.actor} placeholder={t('actor')} oninput={(e) => set({ actor: e.currentTarget.value })} />
                {/if}
                <div class="two">
                  {#each [['added_from', 'addedAfter'], ['added_to', 'addedBefore'], ['finished_from', 'finishedAfter'], ['finished_to', 'finishedBefore']] as const as [k, l] (k)}
                    <div class="field"><span>{t(l)}</span><DateField value={f[k]} onchange={(v) => set({ [k]: v })} /></div>
                  {/each}
                </div>
                {#if filters}<button class="btn ghost" onclick={() => set({ rated: null, reviewed: null, compare: null, ...Object.fromEntries(FILTERS.map((k) => [k, null])) })}>{t('clearFilters')}</button>{/if}
              </div>
            {/snippet}
          </Popover>
          <IconButton icon={prefs.libraryView === 'grid' ? 'list' : 'grid'} label={t(prefs.libraryView === 'grid' ? 'listView' : 'gridView')} onclick={() => setPref('libraryView', prefs.libraryView === 'grid' ? 'list' : 'grid')} />
          {#if !theirs}<IconButton icon="checkAll" label={t('batchSelect')} pressed={!!picked} onclick={() => (picked = picked ? null : [])} />
            <IconButton icon="barcode" label={t('scanBarcode')} onclick={() => at.set({ add: 'scan' })} />
            <Popover menu label={t('more')} icon="more">{#snippet children()}<button onclick={() => at.set({ add: 'import' })}><Icon name="upload" />{t('importLibrary')}</button><button onclick={() => at.set({ add: 'export' })}><Icon name="download" />{t('exportLibrary')}</button>{/snippet}</Popover>{/if}
        </div>
      </div>

      {#if loading}<Skeleton kind={prefs.libraryView === 'grid' ? 'covers' : 'rows'} count={12} />
      {:else if !shown.length && !(inside && !theirs)}<Empty icon="library" title={t('noResults')} text={t('noResultsHint')} />
      {:else if prefs.libraryView === 'grid'}
        <div class="covers">
          {#if inside && !theirs && !picked}<button class="add" onclick={() => (adding = true)}><span><Icon name="plus" size={26} /></span><span class="small">{t('addToCollection')}</span></button>{/if}
          {#each shown as i (i.id)}<MediaCard item={i} typed={!type} progress={progress[i.id]} selected={picked ? picked.includes(i.id) : undefined} onselect={() => pick(i.id)} />{/each}
        </div>
      {:else}
        {#if inside && !theirs && !picked}<button class="btn soft" onclick={() => (adding = true)}><Icon name="plus" size={16} />{t('addToCollection')}</button>{/if}
        <div>
        {#each shown as i (i.id)}
          {#snippet compared()}
            <div class="col cmp">
              <StatusButton item={{ ...i, status: own[i.id]?.status }} status={own[i.id]?.status} onchange={(s) => (own[i.id] = { ...own[i.id], status: s })} />
              {#if own[i.id]?.rating && i.rating}<span class="muted tiny">{t('yourRatingVs', { you: (own[i.id].rating! / 2).toFixed(1), name: owner?.name ?? '', them: (i.rating / 2).toFixed(1) })}</span>{/if}
            </div>
          {/snippet}
          <MediaRow item={i} progress={progress[i.id]} selected={picked ? picked.includes(i.id) : undefined} onselect={() => pick(i.id)} ondetails={() => openMedia('details', i)} right={theirs ? compared : undefined} />
        {/each}
        </div>
      {/if}
      <Pages {page} {pages} onpick={turnPage} />
    </div>
  </div>
{/if}

{#if picked}
  <div class="batch">
    <button class="chip" onclick={() => (picked = allPicked ? [] : shown.map((i) => i.id))}>{t(allPicked ? 'batchClear' : 'batchSelectAll')}</button>
    <span class="small strong nums">{t('batchSelected', { n: picked.length })}</span>
    {#each BATCH as b (b.id)}<IconButton icon={b.icon} label={t(b.label)} danger={b.id === 'remove'} onclick={() => { if (picked?.length && !busy) void batch(b.id) }} />{/each}
    <IconButton icon="close" label={t('cancel')} onclick={() => (picked = null)} />
  </div>
{/if}
{#if settings}<CollectionDialog collection={settings} onClose={(gone) => { if (gone && collection === settings?.id) pickCollection(null); settings = null; version++ }} />{/if}
{#if adding && inside}<AddToCollection collection={inside} onClose={(changed) => { adding = false; if (changed) version++ }} />{/if}
{#if moving === 'import'}<ImportDialog onClose={stop} />{:else if moving === 'export'}<ExportDialog onClose={() => stop()} />{:else if moving === 'scan'}<ScanDialog onClose={stop} />{/if}

<style>
  .library { display: grid; grid-template-columns: 208px minmax(0, 1fr); gap: 2.2rem; }
  aside { position: sticky; top: 0; align-self: start; max-height: calc(100vh - 70px); overflow-y: auto; scrollbar-width: none; margin: 0.3rem 0 0 -0.6rem; }
  .content { display: flex; flex-direction: column; gap: 1.1rem; min-width: 0; }
  .title { align-items: baseline; }
  .stats { display: flex; gap: 1.3rem; margin: 0; }
  .stats div { display: flex; gap: 0.4rem; }
  .stats dd { margin: 0; }
  .phone-shelves { display: none; }
  .tools { gap: 0.6rem; }
  .find { flex: 1 1 150px; max-width: 260px; }
  .icons { gap: 0.3rem; margin-left: auto; }
  .filters { gap: 0.6rem; }
  .filters .row { gap: 0.4rem; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; }
  .cmp { align-items: flex-end; gap: 0.3rem; }
  .add { display: flex; flex-direction: column; gap: 0.55rem; align-items: center; color: var(--muted); }
  .add span:first-child { display: grid; place-items: center; width: 100%; aspect-ratio: 2 / 3; border: 1.5px dashed var(--line); border-radius: 9px; }
  .add:hover { color: var(--accent); }
  .batch { position: fixed; bottom: calc(20px + env(safe-area-inset-bottom)); left: 50%; translate: -50% 0; z-index: 60; display: flex; align-items: center; gap: 0.5rem; padding: 0.45rem 0.6rem; border-radius: 999px; background: var(--bg); border: 1px solid var(--line); box-shadow: 0 12px 36px rgb(0 0 0 / 0.25); max-width: 96vw; animation: rise 180ms ease; }
  :global(.phone) .batch { bottom: calc(80px + env(safe-area-inset-bottom)); gap: 0; }
  @container screen (max-width: 860px) {
    .library { grid-template-columns: minmax(0, 1fr); }
    aside { display: none; }
    .phone-shelves { display: flex; margin: 0 -1.8rem; padding: 0 1.8rem; }
    .stats { display: none; }
    .find { flex: 1 0 100%; max-width: none; order: -1; }
  }
</style>
