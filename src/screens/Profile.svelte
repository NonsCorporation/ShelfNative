<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { auth } from '@/state/auth.svelte'
  import { loadMine } from '@/state/library.svelte'
  import { navigate, page as ownPage } from '@/state/router.svelte'
  import { shelf } from '@/state/shelf.svelte'
  import { isYearlyReadingGoal } from '@/lib/challenge'
  import { isHorizon } from '@/lib/horizon'
  import { STATUS_COLOR, statusLabel } from '@/lib/shelf'
  import { TYPE_META } from '@/lib/typeMeta'
  import { colorFor } from '@/lib/user'
  import { userPath } from '@/lib/paths'
  import { authedFetch } from '@/lib/api'
  import { getUserActivity, getUserFinishedBingos, type Activity, type BingoFeedRun } from '@/services/activityService'
  import { challengeService } from '@/services/challengeService'
  import { collectionService } from '@/services/collectionService'
  import { getCommentCounts } from '@/services/commentService'
  import { listFriendships, type FriendEntry } from '@/services/friendshipService'
  import { libraryService } from '@/services/libraryService'
  import { fetchPublicProfile } from '@/services/userService'
  import type { Challenge, Collection, MediaItem, ShelfStatus } from '@/types'
  import Avatar from '@/ui/Avatar.svelte'
  import Badges from '@/ui/Badges.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Pages from '@/ui/Pages.svelte'
  import Rail from '@/ui/Rail.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import Post from '@/components/feed/Post.svelte'
  import MediaCard from '@/components/media/MediaCard.svelte'
  import Banner from '@/components/profile/Banner.svelte'
  import FinishedBingo from '@/components/profile/FinishedBingo.svelte'
  import PagedDialog from '@/components/profile/PagedDialog.svelte'
  import Relationship from '@/components/profile/Relationship.svelte'
  import ShareProfile from '@/components/profile/ShareProfile.svelte'
  import Shield from '@/components/profile/Shield.svelte'

  // Someone's page, or yours: who they are, their shelf, and what they said about it.
  let { id }: { id: string } = $props()
  type Person = { id: number; name: string; handle: string; photo?: string; color?: string; image?: string; horizon: boolean; role?: string; bio?: string; place?: string }
  type Tab = 'all' | ShelfStatus
  const PER = 20, SIDE = 3
  const at = ownPage()
  const own = $derived(!!auth.user && (id === auth.user.username || id === auth.user.uuid))
  let other = $state.raw<Person | null>(null)
  let missing = $state(false)
  let tint = $state('')
  const p = $derived.by<Person | null>(() => {
    const u = auth.user
    if (!own || !u) return other
    return { id: u.id, name: u.name || u.username, handle: u.username, photo: u.avatar_url, color: u.banner_color, image: u.banner_url, horizon: isHorizon(u.horizon), role: u.role, bio: u.bio, place: [u.location_city, u.location_country].filter(Boolean).join(', ') }
  })
  const pid = $derived(p?.id)
  const whose = $derived(own ? undefined : pid)
  $effect(() => {
    if (own || auth.loading) return
    void fetchPublicProfile(id).then(async (u) => {
      if (!u) return void (missing = true)
      other = { id: u.id, name: u.name, handle: u.username, photo: u.avatarUrl, color: u.bannerColor, image: u.bannerUrl, horizon: isHorizon(u.horizon), bio: u.bio, place: u.location }
      const role = await authedFetch(`/api/users/${u.id}`).then(async (r) => (r.ok ? (await r.json()).role : undefined), () => undefined)
      if (role && other) other = { ...other, role }
    })
  })

  const tab = $derived((at.get('shelf') || 'all') as Tab)
  const collection = $derived(Number(at.get('collection')) || null)
  let items = $state.raw<MediaItem[] | null>(null)
  $effect(() => {
    if (!pid) return
    let gone = false
    void libraryService.searchLibrary({ status: tab === 'all' ? undefined : tab, collectionId: collection ?? undefined, sort: 'added', dir: 'desc', page: 0, perPage: 14 }, whose).then((r) => gone || (items = r.items), () => gone || (items ??= []))
    return () => (gone = true)
  })
  let theirs = $state.raw<Collection[]>([])
  const collections = $derived(own ? shelf.collections : theirs)
  let counts = $state.raw<Record<Tab | 'book' | 'movie' | 'series', number> | null>(null)
  let average = $state(0)
  let challenges = $state.raw<{ items: Challenge[]; total: number }>({ items: [], total: 0 })
  let bingos = $state.raw<{ items: BingoFeedRun[]; total: number }>({ items: [], total: 0 })
  let friends = $state.raw<FriendEntry[] | null>(null)
  const year = new Date().getFullYear()
  $effect(() => {
    if (!pid) return
    const user = whose
    const n = (q: object) => libraryService.countLibrary(q, user).catch(() => 0)
    void Promise.all([n({}), n({ status: 'wishlist' }), n({ status: 'active' }), n({ status: 'done' }), n({ status: 'dnf' }), n({ type: 'book' }), n({ type: 'movie' }), n({ type: 'series' })]).then(([all, wishlist, active, done, dnf, book, movie, series]) => (counts = { all, wishlist, active, done, dnf, book, movie, series }))
    void libraryService.getRatingAverage(user).then((a) => (average = a.count ? a.average / 2 : 0), () => {})
    if (own) void listFriendships('friends', pid).then((f) => (friends = f))
    else void collectionService.getUserCollections(pid).then((c) => (theirs = c), () => {})
    void getUserFinishedBingos(p!.handle, SIDE).then((b) => (bingos = b), () => {})
    void Promise.all([challengeService.listUserChallenges(pid, { limit: SIDE }), own ? challengeService.listChallenges() : []]).then(([r, all]) => {
      const goal = [...all, ...r.challenges].find((c) => isYearlyReadingGoal(c, year))
      const rest = r.challenges.filter((c) => !isYearlyReadingGoal(c, year))
      const list = [...(goal ? [goal] : []), ...rest]
      challenges = { items: [...list.filter((c) => c.official), ...list.filter((c) => !c.official)].slice(0, SIDE), total: Math.max(r.total, list.length) }
    }, () => {})
    if (!own) void loadMine()
  })

  const page = $derived(Math.max(1, Number(at.get('page')) || 1))
  let posts = $state.raw<{ items: Activity[]; total: number } | null>(null)
  let said = $state<Record<string, number>>({})
  let section = $state<HTMLElement>()
  $effect(() => {
    if (!pid || !p) return
    let gone = false
    const u = { name: p.name, handle: p.handle, color: colorFor(p.handle), avatarUrl: p.photo, role: p.role, horizon: p.horizon }
    void getUserActivity(pid, u, page - 1, PER).then((r) => {
      if (gone) return
      posts = r
      if (auth.user) void getCommentCounts(r.items.map((a) => a.postId)).then((c) => (said = c), () => {})
    }, failed)
    return () => (gone = true)
  })
  const gone = (post: number) => posts && (posts = { items: posts.items.filter((x) => x.postId !== post), total: Math.max(0, posts.total - 1) })

  let sharing = $state(false)
  let whole = $state<'challenges' | 'bingos' | null>(null)
  const TABS = $derived((['all', 'wishlist', 'active', 'done', 'dnf'] as const).map((s) => ({ id: s, label: t({ all: 'filterAll', wishlist: 'shelfWishlist', active: 'shelfActive', done: 'shelfDone', dnf: 'shelfDNF' }[s]), count: counts?.[s] ?? 0 })))
</script>

{#snippet side()}
  {#if own && friends}
    <section class="card col">
      <div class="row between"><h2 title={t('friendsHint')}>{t('friendsLabel')} {#if friends.length}<span class="muted small nums">{friends.length}</span>{/if}</h2><a class="small strong accent" href="/friends">{t(friends.length > 8 ? 'friendsViewAll' : 'friendsManage')}</a></div>
      {#if friends.length}<div class="friends">{#each friends.slice(0, 8) as f (f.username)}<a href={userPath(f.username)} title={f.name}><Avatar id={f.userId} url={f.avatarUrl} name={f.name} size={46} /><span class="tiny cut">{f.name}</span></a>{/each}</div>
      {:else}<p class="muted small">{t('friendsEmpty')}</p>{/if}
    </section>
  {/if}
  {#if challenges.items.length}
    <section class="card col">
      <div class="row between"><h2>{t('challenges')}</h2>{#if challenges.total > SIDE}<button class="small strong accent" onclick={() => (whole = 'challenges')}>{t('viewAll')}</button>{/if}</div>
      <div class="shields">{#each challenges.items as c (c.id)}<Shield challenge={c} />{/each}</div>
    </section>
  {/if}
  {#if bingos.items.length}
    <section class="card col">
      <div class="row between"><h2>{t('bingoFinishedTitle')} <span class="muted small nums">{bingos.total}</span></h2>{#if bingos.total > SIDE}<button class="small strong accent" onclick={() => (whole = 'bingos')}>{t('viewAll')}</button>{/if}</div>
      <div>{#each bingos.items as r (r.runId)}<FinishedBingo run={r} player={p!.handle} />{/each}</div>
    </section>
  {/if}
{/snippet}

{#if p}
  <div class="page">
    <div class="head">
      <Banner id={p.id} color={p.color} photo={p.photo} image={p.image} bind:auto={tint} />
      <div class="who row">
        <span class="pic"><Avatar id={p.id} url={p.photo} name={p.name} size={104} /></span>
        <span class="grow"></span>
        <div class="row acts">
          <IconButton icon="share" label={t('shareProfile')} onclick={() => (sharing = true)} />
          {#if own}<button class="btn soft" onclick={() => navigate(`${userPath(p.handle)}/edit`)}><Icon name="pencil" size={15} />{t('editProfile')}</button>{/if}
        </div>
      </div>
      <div class="col about">
        <div><h1>{p.name} <Badges role={p.role} horizon={p.horizon} /></h1><p class="muted">@{p.handle}</p></div>
        {#if p.bio}<p class="bio">{p.bio}</p>{/if}
        {#if p.place}<p class="muted small row place"><Icon name="globe" size={15} />{p.place}</p>{/if}
        {#if !own}<Relationship id={p.id} handle={p.handle} />{/if}
      </div>
    </div>
    <div class="cols">
      <div class="main col">
        <section class="col">
          <div class="scroll-x"><Tabs line value={tab} options={TABS} onpick={(v) => at.set({ shelf: v === 'all' ? null : v })} /></div>
          {#if collections.length}<div class="scroll-x">{#each collections as c (c.id)}<button class="chip" class:on={collection === c.id} onclick={() => at.set({ collection: collection === c.id ? null : c.id })}><Icon name="folder" size={14} />{c.name}<span class="tiny nums">{c.count}</span></button>{/each}</div>{/if}
          {#if !items}<Skeleton kind="covers" count={6} />
          {:else if !items.length}<p class="muted none">{t('noResults')}</p>
          {:else}<Rail size={118}>{#each items as it (it.id)}<div class="item"><MediaCard item={it} />{#if it.status}<span class="tiny muted row on"><i style:background={STATUS_COLOR[it.status]}></i>{statusLabel(it.type, it.status, t)}</span>{/if}</div>{/each}</Rail>{/if}
          <div class="row wrap between">
            <div class="row nums sums">
              {#if counts}{#each ['book', 'movie', 'series'] as const as k (k)}{#if counts[k]}<span title={t(TYPE_META[k].labelKey)}><span style:color={TYPE_META[k].color}><Icon name={TYPE_META[k].icon} size={17} /></span>{counts[k]}</span>{/if}{/each}{/if}
              {#if average}<span title={t('statAvg')}><span class="gold"><Icon name="star" size={17} /></span>{average.toFixed(1)}</span>{/if}
            </div>
            <a class="btn soft" href="{userPath(p.handle)}/library"><Icon name="library" size={16} />{t('openFullLibrary')}</a>
          </div>
        </section>
        <div class="inline col">{@render side()}</div>
        <section class="col" bind:this={section}>
          <h2>{t('ratingsReviewsTitle')} {#if posts?.total}<span class="muted small nums">{posts.total}</span>{/if}</h2>
          {#if !posts}<Skeleton count={3} />
          {:else if !posts.items.length}<p class="muted none">{t('noRatingsReviews')}</p>
          {:else}
            {#each posts.items as a (a.id)}<Post post={a} count={said[String(a.postId)] ?? 0} ongone={() => gone(a.postId)} oncount={(n) => (said[String(a.postId)] = n)} />{/each}
            {#if posts.total > PER}<Pages {page} pages={Math.ceil(posts.total / PER)} onpick={(n) => (at.set({ page: n === 1 ? null : n }), section?.scrollIntoView({ block: 'start' }))} />{/if}
          {/if}
        </section>
      </div>
      <aside class="col">{@render side()}</aside>
    </div>
  </div>
  {#if sharing}<ShareProfile name={p.name} handle={p.handle} photo={p.photo} color={p.photo ? '#6768ab' : tint} counts={{ book: counts?.book ?? 0, movie: counts?.movie ?? 0, series: counts?.series ?? 0 }} {average} reviews={posts?.total ?? 0} onClose={() => (sharing = false)} />{/if}
  {#if whole === 'bingos'}<PagedDialog title={t('bingoFinishedTitle')} load={(o) => getUserFinishedBingos(p!.handle, 12, o)} onClose={() => (whole = null)}>{#snippet item(r)}<FinishedBingo run={r} player={p!.handle} />{/snippet}</PagedDialog>{/if}
  {#if whole === 'challenges'}<PagedDialog wide title={t('challenges')} load={(offset) => challengeService.listUserChallenges(p!.id, { limit: 12, offset }).then((r) => ({ items: r.challenges, total: r.total }))} onClose={() => (whole = null)}>{#snippet item(c)}<Shield challenge={c} />{/snippet}</PagedDialog>{/if}
{:else if missing}<Empty icon="person" title={t('userNotFound')} />{:else}<Skeleton count={4} />{/if}

<style>
  .page { max-width: 1060px; margin: 0 auto; }
  .who { margin-top: -3.6rem; padding: 0 1.4rem; align-items: flex-end; position: relative; }
  .pic { border-radius: 50%; box-shadow: 0 0 0 5px var(--bg); background: var(--bg); }
  .about { gap: 0.75rem; padding: 0.7rem 1.4rem 0; }
  .bio { max-width: 40rem; white-space: pre-line; }
  .place { gap: 0.35rem; }
  .cols { display: grid; grid-template-columns: minmax(0, 1fr) 290px; gap: 2rem; margin-top: 1.6rem; align-items: start; }
  .main { gap: 2rem; }
  section { gap: 1rem; }
  aside { gap: 1rem; }
  .inline { display: none; gap: 1rem; }
  .none { padding: 1.4rem 0; text-align: center; }
  .friends { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.8rem 0.4rem; }
  .friends a { display: grid; justify-items: center; gap: 0.25rem; }
  .friends .cut { max-width: 100%; }
  .shields { display: grid; grid-template-columns: repeat(auto-fill, minmax(78px, 1fr)); justify-items: center; gap: 0.5rem; }
  .shields > :global(a) { width: 80px; }
  .on { gap: 0.3rem; margin-top: 0.15rem; }
  .on i { width: 7px; height: 7px; border-radius: 50%; }
  .sums { gap: 1.1rem; font-weight: 600; }
  .sums > span { display: inline-flex; align-items: center; gap: 0.35rem; }
  .sums > span > span { display: grid; }
  @container screen (max-width: 860px) { .cols { grid-template-columns: minmax(0, 1fr); } aside { display: none; } .inline { display: flex; } .inline:empty { display: none; } }
  @container screen (max-width: 620px) { .who, .about { padding-inline: 0.3rem; } }
</style>
