<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { bookCandidateToItem, fetchWorkEditions, isbnEditionToCandidate, lookupIsbn, searchBooks, sourceLabel, type BookCandidate } from '@/services/bookSearch'
  import { librarianService } from '@/services/librarianService'
  import type { MediaType } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Search from '@/ui/Search.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import Found from './Found.svelte'
  import Scanner from './Scanner.svelte'

  // OpenLibrary, Google Books and TMDB, searched, and what is chosen put in the catalogue.
  let { onClose, onimported }: { onClose: () => void; onimported: (id: string) => void } = $props()
  type Row = { key: string; title: string; sub: string; cover?: string; note?: string; here?: boolean; run: () => Promise<number> }
  let kind = $state<MediaType>('book')
  let q = $state('')
  let rows = $state.raw<Row[] | null>(null)
  let looking = $state(false)
  let error = $state('')
  let bringing = $state('')
  let scan = $state(false)
  let turn = 0

  const book = (c: BookCandidate, i: number): Row => ({
    key: `${c.isbn ?? c.workId ?? c.title}-${i}`, title: c.title, sub: [c.author, c.year].filter(Boolean).join(' · '), cover: c.coverUrl, note: c.inCatalog ? t('inCatalog') : sourceLabel(c.source), here: !!c.inCatalog,
    run: async () => {
      if (c.inCatalog && c.mediaId) return c.mediaId
      const id = await librarianService.createMedia(bookCandidateToItem(c))
      for (const e of (await fetchWorkEditions(c.workId ?? '', c.title, c.author).catch(() => [])).slice(0, 80)) await librarianService.addEdition(String(id), e).catch(() => {})
      return id
    },
  })
  async function look() {
    const mine = ++turn
    error = ''
    if (!q.trim()) return void ((rows = null), (looking = false))
    looking = true
    try {
      const k = kind
      const got = k === 'book' ? (await searchBooks(q)).map(book)
        : (await librarianService.tmdbSearch(k, q)).map((c): Row => ({ key: String(c.tmdb_id), title: c.title, sub: [c.year, c.overview].filter(Boolean).join(' · '), cover: c.poster_url, run: async () => (await librarianService.tmdbImport(k, c.tmdb_id)).id }))
      if (mine === turn) rows = got
    } catch (e) {
      if (mine === turn) { error = (e as Error).message; rows = [] }
    }
    if (mine === turn) looking = false
  }
  // These are other people's services: ask once the typing has stopped, not at every letter.
  let timer: ReturnType<typeof setTimeout> | undefined
  const soon = () => { clearTimeout(timer); timer = setTimeout(look, 1200) }
  const go = () => { clearTimeout(timer); void look() }
  async function direct() {
    looking = true
    const e = await lookupIsbn(q).catch(() => null)
    looking = false
    if (e) rows = [book(isbnEditionToCandidate(q, e), 0)]
    else error = t('isbnNotFound')
  }
  async function bring(r: Row) {
    bringing = r.key
    try {
      onimported(String(await r.run()))
    } catch (e) {
      failed(e)
    }
    bringing = ''
  }
</script>

<Dialog title={t(scan ? 'scanBarcode' : 'importTitle')} width={600} {onClose} onBack={scan ? () => (scan = false) : undefined}>
  {#if scan}<Scanner onfound={(isbn) => { scan = false; kind = 'book'; q = isbn; go() }} />
  {:else}
    <div class="col">
      <p class="muted small">{t('importSubtitle')}</p>
      <Tabs value={kind} options={[{ id: 'book', label: t('book'), icon: 'book' }, { id: 'movie', label: t('movie'), icon: 'film' }, { id: 'series', label: t('series'), icon: 'tv' }]} onpick={(k) => { kind = k; rows = null; go() }} />
      <div class="row"><div class="grow"><Search bind:value={q} autofocus placeholder={t(kind === 'book' ? 'importBookPlaceholder' : 'importTmdbPlaceholder')} oninput={soon} onsubmit={go} /></div>{#if kind === 'book'}<IconButton icon="barcode" label={t('scanBarcode')} onclick={() => (scan = true)} />{/if}</div>
      {#if error}<p class="bad small">{error}</p>{/if}
      {#if looking}<Skeleton count={4} />
      {:else if !rows}<p class="muted center none">{t('searchToBegin')}</p>
      {:else if !rows.length}<div class="col center none"><p class="muted">{t('noResults')}</p>{#if kind === 'book' && /^[0-9Xx-]{10,17}$/.test(q.trim())}<div><button class="btn" onclick={direct}>{t('lookUpIsbnDirectly')}</button></div>{/if}</div>
      {:else}<div>{#each rows as r (r.key)}<Found cover={r.cover} title={r.title} sub={r.sub} note={r.note}><button class="btn small" class:primary={!r.here} disabled={!!bringing} onclick={() => bring(r)}><Icon name={r.here ? 'external' : 'download'} size={15} />{t(bringing === r.key ? (r.here ? 'loading' : 'importing') : r.here ? 'openInCatalog' : 'import')}</button></Found>{/each}</div>{/if}
    </div>
  {/if}
</Dialog>

<style>.none { padding: 1.6rem 0; }</style>
