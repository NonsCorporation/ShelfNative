<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { auth, signedIn } from '@/state/auth.svelte'
  import { loadMine } from '@/state/library.svelte'
  import { navigate, page as ownPage } from '@/state/router.svelte'
  import { getFriendUsers } from '@/services/activityService'
  import type { CatalogItem } from '@/services/catalogService'
  import { challengeService } from '@/services/challengeService'
  import { connectionService } from '@/services/connectionService'
  import { discoverService, type DiscoverGenre, type DiscoverPerson, type PopularReview, type Spotlights } from '@/services/discoverService'
  import { listService } from '@/services/listService'
  import type { Challenge, CuratedListDiscoverEntry, Franchise, MediaType } from '@/types'
  import Empty from '@/ui/Empty.svelte'
  import Fan from '@/ui/Fan.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Rail from '@/ui/Rail.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import BingoTab from '@/components/bingo/BingoTab.svelte'
  import ChallengeCard from '@/components/challenges/ChallengeCard.svelte'
  import ChallengeDialog from '@/components/challenges/ChallengeDialog.svelte'
  import Block from '@/components/discover/Block.svelte'
  import Draw from '@/components/discover/Draw.svelte'
  import ForYou from '@/components/discover/ForYou.svelte'
  import Genres from '@/components/discover/Genres.svelte'
  import Hero from '@/components/discover/Hero.svelte'
  import ListCard from '@/components/discover/ListCard.svelte'
  import PersonCard from '@/components/discover/PersonCard.svelte'
  import Popular from '@/components/discover/Popular.svelte'
  import ReviewCard from '@/components/discover/ReviewCard.svelte'
  import Poster from '@/components/media/Poster.svelte'

  // What there is to find: works, lists, challenges and bingos.
  const at = ownPage()
  const TABS = ['discover', 'lists', 'challenges', 'bingo'] as const
  type Tab = (typeof TABS)[number]
  const tab = $derived((TABS as readonly string[]).includes(at.get('tab')) ? (at.get('tab') as Tab) : 'discover')
  const type = $derived(at.get('type') as MediaType | '')

  type Found = { hero: CatalogItem[]; trending: CatalogItem[]; newest: CatalogItem[]; releases: CatalogItem[]; genres: DiscoverGenre[]; people: DiscoverPerson[]; popular: Spotlights | null }
  let found = $state.raw<Found | null>(null)
  let lists = $state.raw<CuratedListDiscoverEntry[]>([])
  let universes = $state.raw<Franchise[]>([])
  let reviews = $state.raw<PopularReview[]>([])
  $effect(() => {
    if (tab !== 'discover') return
    const k = type || undefined
    let gone = false
    void Promise.all([discoverService.hero(k), discoverService.trending(k), discoverService.newest(k), discoverService.newReleases(k), discoverService.genres(k), discoverService.people(k), k ? null : discoverService.spotlights()])
      .then(([hero, trending, newest, releases, genres, people, popular]) => gone || (found = { hero, trending, newest, releases, genres, people, popular }))
    return () => (gone = true)
  })
  $effect(() => void loadMine())
  $effect(() => {
    void listService.discoverLists(30).then((l) => (lists = l), () => {})
    void connectionService.searchFranchises('').then((f) => (universes = f), () => {})
    void discoverService.popularReviews(8).then((r) => (reviews = r))
  })

  let official = $state.raw<CuratedListDiscoverEntry[] | null>(null)
  $effect(() => { if (tab === 'lists' && !official) void listService.officialLists().then((l) => (official = l), () => (official = [])) })
  const others = $derived(lists.filter((l) => !official?.some((o) => o.id === l.id)))

  let challenges = $state<Challenge[] | null>(null)
  let friends = $state.raw(new Set<number>())
  $effect(() => {
    if (tab !== 'challenges') return
    void challengeService.listChallenges().then((c) => (challenges = c), () => (challenges = []))
    const u = auth.user
    if (u) void getFriendUsers({ id: u.id, name: u.name || u.username, handle: u.username, uuid: u.uuid, avatar: u.avatar_url, role: u.role, horizon: false }).then((m) => (friends = new Set(m.keys())), () => {})
  })
  let creating = $state(at.get('create') !== '' && signedIn('challenge'))
  let drawing = $state(false)
  const role = (r: string) => ({ author: t('roleAuthor'), director: t('director'), actor: t('roleActor') })[r] ?? r
</script>

{#snippet rail(title: string, items: CatalogItem[], icon?: 'sparkles' | 'calendar' | 'fire')}
  {#if items.length}<Block {title} {icon}><Rail size={138}>{#each items as it (it.id)}<Poster item={it} typed={!type} />{/each}</Rail></Block>{/if}
{/snippet}

<div class="page">
  <div class="row between wrap">
    <h1>{t('discover')}</h1>
    {#if tab === 'discover'}<Tabs value={type} options={[{ id: '', label: t('filterAll') }, { id: 'book', label: t('books') }, { id: 'movie', label: t('movies') }, { id: 'series', label: t('seriesPlural') }]} onpick={(v) => at.set({ type: v, genre: null })} />{/if}
  </div>
  <Tabs line value={tab} options={TABS.map((id) => ({ id, label: t(id) }))} onpick={(v) => at.set({ tab: v === 'discover' ? null : v })} />

  {#if tab === 'bingo'}<BingoTab />
  {:else if tab === 'lists'}
    <div class="row between wrap"><p class="muted small grow">{t('listsPageSubtitle')}</p><button class="btn primary" onclick={() => signedIn('shelf') && navigate('/lists?create=1')}><Icon name="plus" size={16} />{t('listsNewList')}</button></div>
    {#if !official}<Skeleton count={3} />
    {:else if !official.length && !others.length}<Empty icon="list" title={t('noListsYet')} />
    {:else}
      {#if official.length}<Block title={t('officialLists')} icon="official"><div class="lists">{#each official as l (l.id)}<ListCard list={l} />{/each}</div></Block>{/if}
      {#if others.length}<Block title={t('curatedLists')} icon="list"><div class="lists">{#each others as l (l.id)}<ListCard list={l} />{/each}</div></Block>{/if}
    {/if}
  {:else if tab === 'challenges'}
    <div class="row between wrap"><p class="muted small grow">{t('challengesSubtitle')}</p><button class="btn primary" onclick={() => signedIn('challenge') && (creating = true)}><Icon name="plus" size={16} />{t('newChallenge')}</button></div>
    {#if !challenges}<Skeleton count={3} />
    {:else if !challenges.length}<Empty icon="trophy" title={t('noChallengesYet')} text={t('noChallengesHint')} />
    {:else}<div class="wide">{#each challenges as c, i (c.id)}<ChallengeCard bind:challenge={challenges[i]} {friends} />{/each}</div>{/if}
  {:else if !found}<Skeleton kind="covers" count={12} />
  {:else}
    {#if found.hero.length}<Hero items={found.hero} />{/if}
    <button class="draw" onclick={() => (drawing = true)}><Icon name="dice" size={26} /><span class="grow"><span class="strong">{t('drawTitle')}</span><span class="small">{t('drawHint')}</span></span><Icon name="chevron" size={18} /></button>
    <ForYou />
    {#if found.popular && found.popular.book.length + found.popular.movie.length + found.popular.series.length}<Popular spotlights={found.popular} />{/if}
    {#if found.genres.length}<Genres genres={found.genres} {lists} value={at.get('genre')} onpick={(genre) => at.set({ genre })} />{/if}
    {@render rail(t('trendingNow'), found.trending, 'fire')}
    {#if lists.length}<Block title={t('curatedLists')} icon="list" more="/discover?tab=lists"><Rail size={210}>{#each lists.slice(0, 8) as l (l.id)}<ListCard list={l} />{/each}</Rail></Block>{/if}
    {#if universes.length}
      <Block title={t('universesTitle')} icon="globe" hint={t('universesSubtitle')}><Rail size={210}>
        {#each universes as f (f.uuid)}<a class="card uni" href="/franchise/{f.uuid}"><Fan covers={(f.cover_urls ?? []).slice(0, 4)} title={f.name} width={66} height={112} /><span class="strong clamp2">{f.name}</span>{#if f.count}<span class="muted tiny">{t('nWorks', { n: f.count })}</span>{/if}</a>{/each}
      </Rail></Block>
    {/if}
    {#if !type && reviews.length}<Block title={t('popularReviews')} icon="comment" hint={t('popularReviewsHint')}><Rail size={272}>{#each reviews as r (r.id)}<ReviewCard review={r} />{/each}</Rail></Block>{/if}
    {#if found.people.length}<Block title={t('popularPeople')} icon="person" hint={t('popularPeopleSubtitle')}><Rail size={128}>{#each found.people as p (p.key)}<PersonCard uuid={p.uuid} name={p.name} photo={p.photoUrl} about="{role(p.role)} · {t('nWorks', { n: p.works.length })}" />{/each}</Rail></Block>{/if}
    {@render rail(t('newestAdditions'), found.newest, 'sparkles')}
    {@render rail(t('newReleases'), found.releases, 'calendar')}
  {/if}
</div>
{#if drawing}<Draw pool={found ? [...found.genres.flatMap((g) => g.items), ...found.trending, ...found.newest, ...found.releases] : []} genres={found?.genres.map((g) => g.genre)} onClose={() => (drawing = false)} />{/if}
{#if creating}<ChallengeDialog onsaved={(c) => (challenges = [c, ...(challenges ?? [])])} onClose={() => (creating = false)} />{/if}

<style>
  .page { display: flex; flex-direction: column; gap: 2.2rem; }
  .page > :global(.tabs.line) { margin-top: -1.4rem; }
  .lists { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 0.9rem; }
  .wide { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 0.9rem; }
  .uni { display: flex; flex-direction: column; gap: 0.3rem; }
  .uni:hover { background: var(--fill); }
  .draw { display: flex; align-items: center; gap: 1rem; padding: 0.95rem 1.2rem; border-radius: 18px; text-align: left; color: #fff; background: linear-gradient(100deg, color-mix(in srgb, var(--accent) 85%, #000), color-mix(in srgb, var(--accent) 78%, #e58ab0)); transition: filter 140ms ease; }
  .draw:hover { filter: brightness(1.07); }
  .draw .grow > span { display: block; }
  .draw .small { opacity: 0.85; }
  @container screen (max-width: 620px) { .lists { grid-template-columns: 1fr 1fr; } .page { gap: 1.8rem; } }
</style>
