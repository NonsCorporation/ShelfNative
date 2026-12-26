<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { loadShelf } from '@/state/shelf.svelte'
  import { libraryService, type ImportJob, type ImportProgress } from '@/services/libraryService'
  import { openUrl } from '@/lib/native'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'

  // A library kept elsewhere, brought here from the file that place gives you.
  let { onClose }: { onClose: (changed: boolean) => void } = $props()
  type Source = { id: string; name: string; sub: string; accept: string; films?: boolean; url?: string; steps: string[]; run: (f: File, p: ImportProgress) => Promise<ImportJob> }
  const s = libraryService
  const SOURCES: Source[] = $derived([
    { id: 'goodreads', name: 'Goodreads', sub: 'CSV', accept: '.csv,text/csv', url: 'https://www.goodreads.com/review/import', steps: [t('impGoodreads1'), t('impGoodreads2'), t('impThenFile')], run: (f, p) => s.importGoodreads(f, p) },
    { id: 'storygraph', name: 'StoryGraph', sub: 'CSV', accept: '.csv,text/csv', url: 'https://app.thestorygraph.com/profile/settings', steps: [t('impStorygraph1'), t('impStorygraph2'), t('impThenFile')], run: (f, p) => s.importStoryGraph(f, p) },
    { id: 'bdcsv', name: 'Book Diary Pro', sub: 'CSV', accept: '.csv,text/csv', steps: [t('impDiary1'), t('impThenFile')], run: (f, p) => s.importBookDiary(f, p) },
    { id: 'bddb', name: 'Book Diary Pro', sub: '.db', accept: '.db', steps: [t('impDiaryDb1'), t('impThenFile')], run: (f, p) => s.importBookDiaryDB(f, p) },
    { id: 'letterboxd', name: 'Letterboxd', sub: '.zip, CSV', accept: '.zip,.csv', films: true, url: 'https://letterboxd.com/settings/data/', steps: [t('impLetterboxd1'), t('impLetterboxd2'), t('impLetterboxd3')], run: (f, p) => s.importLetterboxd(f, p) },
    { id: 'imdb', name: 'IMDb', sub: 'CSV', accept: '.csv,text/csv', films: true, url: 'https://www.imdb.com/list/ratings', steps: [t('impImdb1'), t('impThenFile'), t('impImdb2')], run: (f, p) => s.importIMDb(f, p) },
  ])
  let picked = $state('')
  const src = $derived(SOURCES.find((x) => x.id === picked))
  let file = $state.raw<File | null>(null)
  let busy = $state(false)
  let job = $state.raw<ImportJob | null>(null)
  let result = $state.raw<ImportJob | null>(null)
  let error = $state('')
  let over = $state(false)
  let input = $state<HTMLInputElement>()
  const what = $derived(t(src?.films ? 'filmsImported' : 'booksImported'))
  function choose(id: string) { picked = id; file = null; error = ''; job = result = null }
  async function run() {
    if (!file || !src) return
    busy = true
    error = ''
    try {
      result = await src.run(file, (j) => (job = j))
      void loadShelf()
    } catch (e) {
      error = (e as Error).message || t('importFailed')
    }
    busy = false
    job = null
  }
</script>

<Dialog title={src ? `${src.name} · ${src.sub}` : t('importLibrary')} width={520} onClose={() => busy || onClose(!!result)} onBack={src && !busy ? () => choose('') : undefined}>
  {#if !src}
    {#each [false, true] as films (films)}
      <p class="label">{t(films ? 'movies' : 'books')}</p>
      <div class="list">{#each SOURCES.filter((x) => !!x.films === films) as x (x.id)}<button class="row" onclick={() => choose(x.id)}><Icon name={films ? 'film' : 'book'} /><span class="grow strong">{x.name}</span><span class="muted small">{x.sub}</span><Icon name="chevron" size={14} /></button>{/each}</div>
    {/each}
  {:else if result}
    <div class="col center done"><span class="ok"><Icon name="check" size={30} /></span><h2 class="nums">{result.shelved} / {result.total} {what}</h2>
      <p class="muted">{t('impResult', { matched: result.matched, created: result.created, rated: result.rated })}{#if result.skipped}<br />{result.skipped} {t('notFoundSkipped')}{/if}</p>
      <div><button class="btn primary" onclick={() => onClose(true)}>{t('done')}</button></div></div>
  {:else}
    <ol>{#each src.steps as x, i (i)}<li>{x}</li>{/each}</ol>
    {#if src.url}<div><button class="btn small" onclick={() => openUrl(src.url!)}><Icon name="external" size={15} />{t('openSite', { name: src.name })}</button></div>{/if}
    <button class="drop" class:over disabled={busy} onclick={() => input?.click()} ondragover={(e) => { e.preventDefault(); over = true }} ondragleave={() => (over = false)} ondrop={(e) => { e.preventDefault(); over = false; file = e.dataTransfer?.files[0] ?? file }}><Icon name={file ? 'check' : 'upload'} size={24} /><span class="strong">{file ? file.name : t('chooseFile')}</span></button>
    <input type="file" accept={src.accept} hidden bind:this={input} onchange={() => (file = input?.files?.[0] ?? null)} />
    {#if error}<p class="bad small">{error}</p>{/if}
    {#if busy}<div class="bar"><i style:width="{job?.total ? (job.processed / job.total) * 100 : 5}%"></i></div><p class="muted small center nums">{job?.total ? `${job.processed} / ${job.total} ${what}` : t('importing')}</p>
    {:else}<button class="btn primary wide" disabled={!file} onclick={run}>{t('import')}</button>{/if}
  {/if}
</Dialog>

<style>
  .label { margin: 0.6rem 0 0.4rem; }
  .list button { width: 100%; padding: 0.8rem 0.6rem; border-radius: 12px; text-align: left; }
  .list button:hover { background: var(--fill); }
  ol { margin: 0 0 1rem; padding-left: 1.3rem; display: grid; gap: 0.5rem; }
  .drop { display: grid; gap: 0.5rem; justify-items: center; width: 100%; margin: 1rem 0; padding: 1.8rem 1rem; border: 1.5px dashed var(--line); border-radius: 16px; color: var(--muted); overflow-wrap: anywhere; }
  .drop:hover, .over { color: var(--accent); border-color: var(--accent); }
  .bar { height: 7px; margin-bottom: 0.6rem; border-radius: 9px; background: var(--fill); overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 9px; background: var(--accent); transition: width 300ms ease; }
  .wide { width: 100%; }
  .done { padding: 1.5rem 0; align-items: center; }
  .ok { display: grid; place-items: center; width: 60px; height: 60px; border-radius: 50%; color: #fff; background: #3ec98a; }
</style>
