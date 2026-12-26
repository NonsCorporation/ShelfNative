<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { app } from '@/state/app.svelte'
  import { auth } from '@/state/auth.svelte'
  import { loadMine } from '@/state/library.svelte'
  import { page as ownPage } from '@/state/router.svelte'
  import { isMobile } from '@/lib/platform'
  import { defaultSearchTab, parseSearchTab, type SearchTab } from '@/lib/searchParams'
  import { catalogService, type CatalogItem, type PersonHit } from '@/services/catalogService'
  import { searchUsers, type UserHit } from '@/services/userService'
  import Avatar from '@/ui/Avatar.svelte'
  import Empty from '@/ui/Empty.svelte'
  import PillSelect from '@/ui/PillSelect.svelte'
  import Search from '@/ui/Search.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import PersonCard from '@/components/discover/PersonCard.svelte'
  import Poster from '@/components/media/Poster.svelte'

  // Looking for a book, film or series, for whoever made it, or for a user. What the catalog lacks is looked for elsewhere, and brought in.
  const at = ownPage()
  const q = $derived(at.get('q').trim())
  const tab = $derived(parseSearchTab(at.get('tab') || null, q))
  const popular = $derived(at.get('sort') === 'popular')
  const catalog = $derived(tab !== 'people' && tab !== 'users')

  // svelte-ignore state_referenced_locally
  let typed = $state(q)
  $effect(() => { typed = q })
  let timer: ReturnType<typeof setTimeout>
  const type = () => { clearTimeout(timer); timer = setTimeout(submit, 450) }
  const submit = () => { clearTimeout(timer); if (typed.trim() !== q) at.set({ q: typed.trim(), tab: typed.trim().startsWith('@') ? null : at.get('tab') }) }

  let found = $state.raw<CatalogItem[]>([])
  let phase = $state<'idle' | 'busy' | 'outside' | 'done'>('idle')
  let rounds = $state(0)
  let over = $state(false)
  let more = $state(false)
  $effect(() => {
    const term = q
    if (!catalog || !term) return void (phase = 'idle')
    let gone = false
    phase = 'busy'
    rounds = 0
    over = false
    const go = async () => {
      const here = await catalogService.getCatalog(term).catch(() => [])
      if (gone) return
      found = here
      if (here.some((i) => (i.relevance ?? 0) >= 0.8)) return void (phase = 'done')
      phase = 'outside'
      const all = await catalogService.searchFill(term, { limit: 5, series: true, force: here.length > 0 })
      if (gone) return
      if (all.items.length) found = all.items
      phase = 'done'
    }
    void go()
    return () => (gone = true)
  })
  async function loadMore() {
    more = true
    const r = await catalogService.searchFill(q, { limit: ++rounds * 8, series: true, force: true })
    const key = (i: CatalogItem) => `${i.type}:${i.title.trim().toLowerCase()}`
    const had = new Set(found.flatMap((i) => [i.id, key(i)]))
    const fresh = r.items.filter((i) => !had.has(i.id) && !had.has(key(i)))
    found = [...found, ...fresh]
    over = !fresh.length
    more = false
  }
  $effect(() => void loadMine())

  let people = $state.raw<PersonHit[] | null>(null)
  let users = $state.raw<UserHit[] | null>(null)
  $effect(() => {
    let gone = false
    if (q && tab === 'people') { people = null; void catalogService.searchPeople(q).then((r) => gone || (people = r)) }
    if (q && tab === 'users' && auth.user) { users = null; void searchUsers(q).then((r) => gone || (users = r)) }
    return () => (gone = true)
  })

  const count = (k: string) => found.filter((i) => i.type === k).length
  const shown = $derived.by(() => {
    const l = tab === 'all' ? found : found.filter((i) => i.type === tab)
    return popular ? [...l].sort((a, b) => b.popularity - a.popularity) : l
  })
  const pick = (v: SearchTab) => at.set({ tab: v === defaultSearchTab(q) ? null : v })
</script>

<div class="col page">
  {#if isMobile}<Search bind:value={typed} placeholder={t('searchPlaceholder')} autofocus={!q} onsubmit={submit} oninput={type} />
  {:else}<h1>{q ? t('searchResults', { q }) : t('search')}</h1>{/if}
  {#if !q}<Empty icon="search" title={t('searchPrompt')} />
  {:else}
    <div class="row between wrap">
      <Tabs value={tab} onpick={pick} options={[
        { id: 'all', label: t('filterAll'), icon: 'grid', count: found.length }, { id: 'book', label: t('books'), icon: 'book', count: count('book') }, { id: 'movie', label: t('movies'), icon: 'film', count: count('movie') }, { id: 'series', label: t('seriesPlural'), icon: 'tv', count: count('series') },
        { id: 'people', label: t('people'), icon: 'person' }, { id: 'users', label: t('usersTab'), icon: 'people' },
      ]} />
      {#if catalog}<PillSelect value={popular ? 'popular' : 'relevance'} label={t('sortBy')} options={[{ id: 'relevance', label: t('sortRelevance') }, { id: 'popular', label: t('sortPopular') }]} onchange={(v) => at.set({ sort: v === 'popular' ? v : null })} />{/if}
    </div>
    {#if tab === 'users'}
      {#if !auth.user}<Empty icon="people" title={t('usersSignInPrompt')}><button class="btn primary" onclick={() => (app.login = { reason: 'profile' })}>{t('login')}</button></Empty>
      {:else if !users}<Skeleton count={5} />
      {:else}{#each users as u (u.id)}<a class="row user" href="/u/{u.username}"><Avatar id={u.id} url={u.avatarUrl} name={u.name} size={46} /><span class="grow"><span class="strong cut">{u.name}</span><span class="muted small cut">@{u.username}</span></span>{#if u.id === auth.user.id}<span class="tag">{t('bingoYou')}</span>{/if}</a>{:else}<Empty icon="people" title={t('noResults')} />{/each}{/if}
    {:else if tab === 'people'}
      {#if !people}<Skeleton count={5} />
      {:else if people.length}<div class="people">{#each people as p (p.uuid)}<PersonCard uuid={p.uuid} name={p.name} photo={p.photoUrl} about={t('nTitles', { n: p.creditCount })} />{/each}</div>
      {:else}<Empty icon="person" title={t('noResults')} />{/if}
    {:else if phase === 'busy' && !found.length}<Skeleton kind="covers" count={12} />
    {:else}
      {#if phase === 'outside'}<p class="muted small outside"><i></i>{t('searchingExternal')}</p>{/if}
      {#if shown.length}<div class="covers" class:old={phase === 'busy'}>{#each shown as it (it.id)}<Poster item={it} typed={tab === 'all'} />{/each}</div>
      {:else if phase === 'done'}<Empty icon="search" title={t('noResults')} />{/if}
      {#if phase === 'done' && !over}<div class="center"><button class="btn" disabled={more} onclick={loadMore}>{t(more ? 'searchingExternal' : 'searchLoadMore')}</button></div>{/if}
    {/if}
  {/if}
</div>

<style>
  .page { gap: 1.4rem; }
  .people { display: grid; grid-template-columns: repeat(auto-fill, minmax(126px, 1fr)); gap: 0.6rem; }
  .user { gap: 0.9rem; padding: 0.6rem; margin: -0.6rem; border-radius: 14px; }
  .user:hover { background: var(--card); }
  .user .grow > span { display: block; }
  .old { opacity: 0.5; }
  .outside { display: flex; align-items: center; gap: 0.6rem; }
  .outside i { width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--accent); animation: turn 800ms linear infinite; }
  @keyframes turn { to { rotate: 360deg; } }
</style>
