<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { auth } from '@/state/auth.svelte'
  import { TYPE_META } from '@/lib/typeMeta'
  import { catalogService, type CatalogItem } from '@/services/catalogService'
  import { libraryService } from '@/services/libraryService'
  import type { MediaItem, MediaType } from '@/types'
  import Cover from '@/ui/Cover.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Search from '@/ui/Search.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'

  // Finding a book, film or series: in your library first, then in the whole catalog.
  export type Pick = { id: string; uuid?: string; type: MediaType; title: string; author?: string; director?: string; year?: number; coverUrl?: string; genre?: string | string[] }
  let { type, library = false, types = false, exclude, picked, limit = 30, focus = true, onpick }: {
    type?: MediaType
    /** Offer what is on your shelf before anything is typed, and first after. */
    library?: boolean
    /** Let them choose between books, films and series, and among the genres found. */
    types?: boolean
    exclude?: string
    /** The ones already in: a tick instead of a plus. */
    picked?: Set<string>
    limit?: number
    /** Ready to type in as soon as it shows. */
    focus?: boolean
    onpick: (item: Pick) => void
  } = $props()

  let q = $state('')
  let only = $state<MediaType | undefined>()
  let genre = $state('')
  let mine = $state<MediaItem[]>([])
  let found = $state<CatalogItem[]>([])
  let busy = $state(false)
  // svelte-ignore state_referenced_locally
  if (library && auth.user) libraryService.getItems().then((i) => (mine = i), () => {})

  const want = $derived(type ?? only)
  $effect(() => {
    const term = q.trim()
    const kind = want
    if (!term) return void ((found = []), (busy = false))
    busy = true
    let gone = false
    const timer = setTimeout(async () => {
      const r = await catalogService.getCatalog(term, kind).catch(() => [])
      if (gone) return
      found = r.filter((m) => (!kind || m.type === kind) && m.id !== exclude)
      busy = false
    }, 250)
    return () => ((gone = true), clearTimeout(timer))
  })
  const own = $derived.by(() => {
    const n = q.trim().toLowerCase()
    const all = mine.filter((i) => (!want || i.type === want) && i.id !== exclude)
    if (!n) return all.slice(0, 14)
    return all.filter((i) => `${i.title} ${i.author ?? ''} ${i.director ?? ''}`.toLowerCase().includes(n)).sort((a, b) => Number(b.title.toLowerCase().startsWith(n)) - Number(a.title.toLowerCase().startsWith(n))).slice(0, 10)
  })
  const genres = $derived.by(() => {
    if (!types) return []
    const count = new Map<string, number>()
    for (const m of found) for (const g of m.genre ?? []) count.set(g, (count.get(g) ?? 0) + 1)
    return [...count].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([g]) => g)
  })
  const rest = $derived(found.filter((f) => !own.some((o) => o.id === f.id) && (!genre || !genres.includes(genre) || f.genre?.includes(genre))).slice(0, limit))
</script>

{#snippet row(m: Pick)}
  <button class="one" onclick={() => onpick(m)}>
    <span class="c"><Cover url={m.coverUrl} title={m.title} author={m.author} /></span>
    <span class="grow">
      <span class="strong cut small">{m.title}</span>
      <span class="muted tiny cut"><Icon name={TYPE_META[m.type].icon} size={12} /> {[m.author || m.director, m.year].filter(Boolean).join(' · ')}</span>
    </span>
    {#if picked}<span class="mark" class:on={picked.has(m.id)}><Icon name={picked.has(m.id) ? 'check' : 'plus'} size={15} /></span>{/if}
  </button>
{/snippet}

<div class="picker">
  <Search bind:value={q} placeholder={t('searchCatalogPlaceholder')} autofocus={focus} />
  {#if types && !type}
    <div class="scroll-x">
      <button class="chip" class:on={!only} onclick={() => (only = undefined)}>{t('all')}</button>
      {#each [['book', 'books'], ['movie', 'movies'], ['series', 'seriesPlural']] as const as [k, l] (k)}<button class="chip" class:on={only === k} onclick={() => (only = k)}>{t(l)}</button>{/each}
    </div>
  {/if}
  {#if genres.length > 1}<div class="scroll-x">{#each genres as g (g)}<button class="chip" class:on={genre === g} onclick={() => (genre = genre === g ? '' : g)}>{g}</button>{/each}</div>{/if}
  {#if own.length}
    <span class="label">{t('mentionFromLibrary')}</span>
    {#each own as m (m.id)}{@render row(m)}{/each}
  {/if}
  {#if busy && !rest.length}<Skeleton count={3} />
  {:else if rest.length}
    {#if own.length}<span class="label">{t('mentionGlobalSearch')}</span>{/if}
    {#each rest as m (m.id)}{@render row(m)}{/each}
  {:else if q.trim() && !own.length}<p class="muted center small">{t('bingoNoAnswers')}</p>{/if}
</div>

<style>
  .picker { display: flex; flex-direction: column; gap: 0.25rem; min-height: 260px; }
  .label { margin: 0.7rem 0 0.2rem; }
  .scroll-x { margin-top: 0.4rem; flex-shrink: 0; }
  .one { display: flex; align-items: center; gap: 0.8rem; padding: 0.35rem 0.5rem; margin: 0 -0.5rem; border-radius: 11px; text-align: left; }
  .one:hover { background: var(--fill); }
  .one .grow > span { display: block; }
  .one :global(svg) { vertical-align: -2px; }
  .c { width: 34px; flex-shrink: 0; }
  .c :global(.cover) { border-radius: 5px; }
  .mark { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; color: var(--muted); background: var(--fill); }
  .mark.on { color: var(--bg); background: var(--accent); }
  p { padding: 2rem 0; }
</style>
