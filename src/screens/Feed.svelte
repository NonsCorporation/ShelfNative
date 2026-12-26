<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import { copy } from '@/state/app.svelte'
  import { auth } from '@/state/auth.svelte'
  import { loadMine, mine, own } from '@/state/library.svelte'
  import { prefs, setPref, type FeedTab } from '@/state/prefs.svelte'
  import { page as ownPage, scroller } from '@/state/router.svelte'
  import { SITE_URL } from '@/lib/api'
  import { challengeTitle, isYearlyReadingGoal } from '@/lib/challenge'
  import { isHorizon } from '@/lib/horizon'
  import { mediaPath } from '@/lib/paths'
  import { activityService, getForYouActivity, getPost, type Activity } from '@/services/activityService'
  import { mapMedia, type CatalogItem } from '@/services/catalogService'
  import { challengeService } from '@/services/challengeService'
  import { getCommentCounts } from '@/services/commentService'
  import { discoverService, type Spotlights } from '@/services/discoverService'
  import { listService } from '@/services/listService'
  import { recommendationService } from '@/services/recommendationService'
  import type { Challenge, CuratedListDiscoverEntry, MediaItem, RecommendationItem } from '@/types'
  import Avatar from '@/ui/Avatar.svelte'
  import Cover from '@/ui/Cover.svelte'
  import Dialog from '@/ui/Dialog.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Pages from '@/ui/Pages.svelte'
  import Rail from '@/ui/Rail.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import Block from '@/components/discover/Block.svelte'
  import ForYou from '@/components/discover/ForYou.svelte'
  import ListCard from '@/components/discover/ListCard.svelte'
  import Popular from '@/components/discover/Popular.svelte'
  import Bubble from '@/components/feed/Bubble.svelte'
  import Composer from '@/components/feed/Composer.svelte'
  import FeedSettings from '@/components/feed/FeedSettings.svelte'
  import InProgress from '@/components/feed/InProgress.svelte'
  import Post from '@/components/feed/Post.svelte'
  import Poster from '@/components/media/Poster.svelte'
  import Welcome from '@/components/feed/Welcome.svelte'

  // Home: what friends and others are up to, with rails to discover things in between, and your own things at the side.
  const at = ownPage()
  const PER = 20
  const tab = $derived((at.get('tab') || prefs.feedTab) as FeedTab)
  const page = $derived(Math.max(1, Number(at.get('page')) || 1))
  const focus = at.get('post')
  const me = $derived(auth.user && { id: auth.user.id, name: auth.user.name || auth.user.username, handle: auth.user.username, uuid: auth.user.uuid, avatar: auth.user.avatar_url, role: auth.user.role, horizon: isHorizon(auth.user.horizon) })

  let posts = $state.raw<Activity[] | null>(null)
  let total = $state(0)
  let counts = $state<Record<string, number>>({})
  let pinned = $state.raw<Activity | null>(null)
  let settings = $state(false)
  let again = $state(0)
  let goal = $state.raw<Challenge | null>(null)
  let trending = $state.raw<CatalogItem[]>([])
  let found = $state.raw<{ popular: Spotlights; releases: CatalogItem[]; lists: CuratedListDiscoverEntry[] } | null>(null)

  const uniq = <T, K>(list: T[], by: (x: T) => K) => [...new Map(list.map((x) => [by(x), x])).values()]
  const countOf = (p: Activity[]) => getCommentCounts(p.map((a) => a.postId)).then((c) => (counts = { ...counts, ...c }), () => {})
  $effect(() => {
    void again
    if (!me) return
    let gone = false
    posts = null
    void (tab === 'friends' ? activityService.getFriendsActivity(me, page - 1, PER, prefs.feedOrder) : getForYouActivity(me, page - 1, PER, prefs.feedOrder)).then((r) => {
      if (gone) return
      posts = r.items
      total = r.total
      void countOf(r.items)
    }, () => gone || (posts = []))
    return () => (gone = true)
  })
  $effect(() => void loadMine())
  $effect(() => {
    if (!auth.user) return
    void challengeService.listChallenges().then((all) => (goal = all.find((c) => isYearlyReadingGoal(c, new Date().getFullYear())) ?? null), () => {})
    void discoverService.trending().then((i) => (trending = uniq(i, (x) => x.id).slice(0, 5)))
    if (focus) void getPost(focus).then((p) => { if (p) { pinned = p; void countOf([p]) } })
  })
  $effect(() => {
    if (!prefs.feedBlocks.discover || !auth.user) return
    void Promise.all([discoverService.spotlights(), discoverService.newReleases(), listService.discoverLists(8).catch(() => [])]).then(([popular, releases, lists]) => (found = { popular, releases: uniq(releases, (x) => x.id).slice(0, 12), lists: uniq(lists, (x) => x.id) }))
  })

  const reading = $derived(mine.items.filter((i) => i.status === 'active').sort((a, b) => (b.lastActivityAt ?? '').localeCompare(a.lastActivityAt ?? '')))
  const next = $derived(reading.length ? undefined : mine.items.filter((i) => i.status === 'wishlist').sort((a, b) => (b.dateAdded ?? '').localeCompare(a.dateAdded ?? ''))[0])
  let allReading = $state(false)

  // More like something you loved: another one each hour.
  const seed = $derived.by<MediaItem | undefined>(() => {
    const loved = mine.items.filter((i) => (i.rating ?? 0) >= 8).sort((a, b) => Number(a.id) - Number(b.id))
    return loved[(Math.floor(Date.now() / 3_600_000) * 7 + (auth.user?.id ?? 0)) % (loved.length || 1)]
  })
  const seedId = $derived(seed?.id)
  let like = $state.raw<RecommendationItem[]>([])
  $effect(() => {
    if (seedId) void recommendationService.getRecommendations(seedId, { locale: i18n.language }).then((r) => {
      const pool = r.system.length ? r.system : r.ai
      const fresh = pool.filter((x) => !own(x.media.id))
      like = uniq(fresh.length >= 3 ? fresh : pool, (x) => x.media.id).slice(0, 6)
    }, () => {})
  })

  // What friends rated highly, from what is on the page.
  const loved = $derived.by(() => {
    const by = new Map<number, { a: Activity; who: Activity['user'][] }>()
    for (const a of posts ?? []) {
      if (!a.mediaId || (a.rating ?? 0) < 8 || a.userId === me?.id) continue
      const p = by.get(a.mediaId) ?? by.set(a.mediaId, { a, who: [] }).get(a.mediaId)!
      if (!p.who.some((w) => w.handle === a.user.handle)) p.who.push(a.user)
    }
    return [...by.values()].sort((x, y) => y.who.length - x.who.length || y.a.rating! - x.a.rating!).slice(0, 8)
  })

  type Row = { key: string; day?: string; post?: Activity; block?: 'popular' | 'friends' | 'releases' | 'lists' | 'foryou' }
  const rows = $derived.by<Row[]>(() => {
    const out: Row[] = []
    const blocks: Row['block'][] = []
    if (page === 1) {
      if (tab === 'foryou') blocks.push('foryou')
      if (prefs.feedBlocks.discover) {
        if (tab === 'friends') { if (loved.length > 1) blocks.push('friends') }
        else if (found) {
          if (found.popular.book.length + found.popular.movie.length + found.popular.series.length) blocks.push('popular')
          if (found.releases.length) blocks.push('releases')
          if (found.lists.length) blocks.push('lists')
        }
      }
    }
    const seen = new Set<string>()
    if (pinned && !posts?.some((p) => p.postId === pinned!.postId)) {
      seen.add('pinned')
      out.push({ key: 'pinned', post: pinned })
    }
    const today = new Date().setHours(0, 0, 0, 0)
    let last = ''
    ;(posts ?? []).forEach((post, i) => {
      if (seen.has(post.id)) return
      seen.add(post.id)
      const day = prefs.feedOrder === 'relevance' ? '' : post.at * 1000 >= today ? 'groupToday' : post.at * 1000 >= today - 6 * 864e5 ? 'groupThisWeek' : 'groupEarlier'
      if (day !== last) out.push({ key: `d-${i}-${day}`, day: (last = day) })
      out.push({ key: post.id, post })
      if (i % 4 === 1 && blocks.length) { const block = blocks.shift(); out.push({ key: block!, block }) }
    })
    return [...out, ...blocks.map((block) => ({ key: block!, block }))]
  })
  const people = $derived([...new Map((posts ?? []).map((a) => [a.user.handle, a])).values()].filter((a) => a.user.handle).slice(0, 7))
  const hour = new Date().getHours()
  const drop = (p: Activity) => () => { posts = posts?.filter((x) => x.postId !== p.postId) ?? null; if (pinned?.postId === p.postId) pinned = null }
  const reveal = (marked: boolean) => (el: HTMLElement) => { if (marked) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200) }
</script>

{#snippet goalCard(c: Challenge)}
  {@const pct = c.target ? Math.min(100, Math.round(((c.progress ?? 0) / c.target) * 100)) : 0}
  <a class="card goal" href="/challenge/{c.uuid}">
    <span class="row between"><span class="strong">{challengeTitle(t, c)}</span><Icon name={c.completed_at ? 'checkAll' : 'trophy'} size={18} /></span>
    {#if c.joined && c.target}<span class="row between small"><span class="muted">{t('readingGoalProgress', { progress: c.progress ?? 0, target: c.target })}</span><span class="strong nums">{pct}%</span></span><span class="bar"><i style:width="{pct}%"></i></span>
    {:else}<span class="muted small">{t('joinReadingChallenge')}</span>{/if}
  </a>
{/snippet}

{#if !auth.user}{#if !auth.loading}<Welcome />{/if}
{:else}
  <div class="feed">
    <main class="col">
      <div class="row between top"><h1 class="cut">{t(hour < 12 ? 'greetingMorning' : hour < 18 ? 'greetingAfternoon' : 'greetingEvening')}, {auth.user.first_name || auth.user.name || auth.user.username}</h1><div class="bubble"><Bubble /></div></div>
      {#if (prefs.feedBlocks.progress && reading.length) || (prefs.feedBlocks.challenge && goal?.target)}
        <div class="scroll-x phone">{#each prefs.feedBlocks.progress ? reading : [] as i (i.id)}<InProgress item={i} slim />{/each}{#if prefs.feedBlocks.challenge && goal?.target}{@render goalCard(goal)}{/if}</div>
      {/if}
      <div class="row between bar-row">
        <Tabs line value={tab} options={[{ id: 'foryou', label: t('feedTabForYou') }, { id: 'friends', label: t('feedTabFriends') }]} onpick={(v) => at.set({ tab: v === prefs.feedTab ? null : v, page: null })} />
        <div class="row">
          {#if tab === 'friends'}<span class="row faces">{#each people as a (a.user.handle)}<a href="/u/{a.user.handle}" title={a.user.name}><Avatar id={a.userId} url={a.user.avatarUrl} name={a.user.name} size={24} /></a>{/each}</span>{/if}
          <IconButton icon={prefs.feedOrder === 'relevance' ? 'sparkles' : 'clock'} label={`${t('feedOrderTitle')}: ${t(prefs.feedOrder === 'relevance' ? 'feedOrderRelevance' : 'feedOrderChronological')}`} onclick={() => setPref('feedOrder', prefs.feedOrder === 'relevance' ? 'chronological' : 'relevance')} />
          <IconButton icon="sliders" label={t('settingsFeedLayout')} onclick={() => (settings = true)} />
        </div>
      </div>
      <Composer onposted={() => { at.set({ page: null }); again++ }} />
      {#if !posts}<Skeleton count={4} />
      {:else if !total && tab === 'friends'}
        <Empty icon="people" title={t('inviteFriends')}><button class="btn primary" onclick={() => copy(SITE_URL)}><Icon name="link" size={17} />{t('copyInviteLink')}</button><button class="btn ghost" onclick={() => at.set({ tab: 'foryou' })}>{t('feedSeeForYou')}</button></Empty>
      {:else}
        {#if !posts.length}<p class="muted center">{t(tab === 'friends' ? 'noResults' : 'feedForYouEmpty')}</p>{/if}
        <div>
          {#each rows as r (r.key)}
            <svelte:boundary onerror={(e) => console.error('Feed row failed:', e)}>
              {#if r.day}<p class="label day">{t(r.day)}</p>
              {:else if r.post}
                {@const marked = !!focus && (r.post.postUuid === focus || String(r.post.postId) === focus)}
                <div {@attach reveal(marked)}><Post post={r.post} {marked} count={counts[r.post.postId] ?? 0} oncount={(n) => (counts[r.post!.postId] = n)} ongone={drop(r.post)} /></div>
              {:else}
                <div class="block">
                  {#if r.block === 'foryou'}<ForYou />
                  {:else if r.block === 'popular' && found}<Popular spotlights={found.popular} more="/discover" />
                  {:else if r.block === 'releases' && found}<Block title={t('newReleases')} icon="sparkles" more="/discover"><Rail size={138}>{#each found.releases as i (i.id)}<Poster item={i} typed />{/each}</Rail></Block>
                  {:else if r.block === 'lists' && found}<Block title={t('curatedLists')} icon="list" more="/discover?tab=lists"><Rail size={214}>{#each found.lists as l (l.id)}<ListCard list={l} />{/each}</Rail></Block>
                  {:else if r.block === 'friends'}
                    <Block title={t('lovedByFriends')} icon="heart"><Rail size={138}>{#each loved as p (p.a.mediaId)}<a href={mediaPath({ type: p.a.mediaType, uuid: p.a.mediaUuid, id: String(p.a.mediaId) })}><Cover url={p.a.coverUrl} title={p.a.mediaTitle} author={p.a.mediaAuthor} /><span class="strong small clamp2 lt">{p.a.mediaTitle}</span><span class="muted tiny clamp2"><span class="gold">★ {(p.a.rating! / 2).toFixed(1)}</span> {t('lovedBy', { names: p.who.map((w) => w.name).slice(0, 2).join(', ') + (p.who.length > 2 ? ` +${p.who.length - 2}` : '') })}</span></a>{/each}</Rail></Block>
                  {/if}
                </div>
              {/if}
              {#snippet failed()}{/snippet}
            </svelte:boundary>
          {/each}
        </div>
        <Pages {page} pages={Math.ceil(total / PER)} onpick={(p) => { at.set({ page: p > 1 ? p : null }); scroller()?.scrollTo({ top: 0 }) }} />
      {/if}
    </main>
    <aside>
      {#if prefs.feedBlocks.progress && mine.ready}
        <section>
          <h2>{t('shelfActive')}</h2>
          {#each allReading ? reading : reading.slice(0, 3) as i (i.id)}<InProgress item={i} />{:else}<p class="muted small">{t('continueHint')}</p>{/each}
          {#if reading.length > 3}<button class="accent small strong start-side" onclick={() => (allReading = !allReading)}>{t(allReading ? 'showLess' : 'showAll')}</button>{/if}
          {#if next}<a class="row card start" href={mediaPath(next)}><span class="c"><Cover url={next.coverUrl} title={next.title} author={next.author} /></span><span class="grow"><span class="muted tiny">{t('startFromWishlist')}</span><br /><span class="strong small">{next.title}</span></span><Icon name="chevron" size={16} /></a>{/if}
        </section>
      {/if}
      {#if prefs.feedBlocks.challenge && goal}{@render goalCard(goal)}{/if}
      {#if seed && like.length}
        <section>
          <h2 class="small"><span class="muted">{t('becauseYouLiked')}</span> <a href={mediaPath(seed)}>{seed.title}</a></h2>
          <Rail size={88}>{#each like as r (r.media.id)}<Poster item={mapMedia(r.media as never)} />{/each}</Rail>
        </section>
      {/if}
      {#if prefs.feedBlocks.trending && trending.length}
        <section>
          <h2>{t('talkedAbout')}</h2>
          {#each trending as i, n (i.id)}<a class="row talk" href={mediaPath(i)}><span class="muted nums strong">{n + 1}</span><span class="c"><Cover url={i.coverUrl} title={i.title} author={i.author} /></span><span class="grow"><span class="strong small clamp2">{i.title}</span><span class="muted tiny">{i.author || i.director}</span></span></a>{/each}
        </section>
      {/if}
    </aside>
  </div>
{/if}
{#if settings}<Dialog title={t('settingsFeedLayout')} onClose={() => (settings = false)}><FeedSettings /></Dialog>{/if}

<style>
  .feed { display: grid; grid-template-columns: minmax(0, 640px) 270px; gap: 3rem; justify-content: center; }
  main { gap: 1.1rem; }
  h1 { font-size: 1.5rem; }
  .top { gap: 1rem; }
  .bubble { min-width: 0; flex-shrink: 1; }
  .bar-row { border-bottom: 1px solid var(--line); }
  .bar-row > .row { flex-shrink: 0; }
  .bar-row :global(.line) { border-color: transparent; }
  .faces > a { margin-left: -9px; border-radius: 50%; box-shadow: 0 0 0 2px var(--bg); }
  .faces { gap: 0; margin-right: 0.4rem; }
  .day { padding-top: 1.1rem; }
  .block { padding: 1.4rem 0; border-bottom: 1px solid var(--line); }
  .block:not(:has(section)) { display: none; }
  .lt { margin-top: 0.5rem; }
  aside { display: flex; flex-direction: column; gap: 2rem; position: sticky; top: 0; align-self: start; padding-top: 0.4rem; }
  aside section { display: flex; flex-direction: column; gap: 0.8rem; min-width: 0; }
  aside h2 { font-size: 1rem; }
  .goal { display: flex; flex-direction: column; gap: 0.6rem; padding: 1rem; }
  .goal :global(svg) { color: var(--gold); }
  .bar { height: 6px; border-radius: 9px; background: var(--fill); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--gold); border-radius: inherit; }
  .c { width: 38px; flex-shrink: 0; }
  .c :global(.cover) { border-radius: 5px; }
  .start-side { align-self: flex-start; }
  .start { padding: 0.6rem; gap: 0.8rem; }
  .talk { gap: 0.8rem; }
  .talk .grow > span { display: block; }
  .talk .strong.clamp2 { display: -webkit-box; }
  .talk:hover .strong.small { color: var(--accent); }
  .phone { display: none; }
  @container screen (max-width: 960px) {
    .feed { grid-template-columns: minmax(0, 640px); }
    aside { display: none; }
    .phone { display: flex; }
    .phone .goal { width: 230px; flex-shrink: 0; padding: 0.65rem 0.9rem; gap: 0.3rem; }
  }
  @container screen (max-width: 620px) {
    .top { flex-direction: column; align-items: flex-start; }
    .bubble { max-width: 100%; }
  }
</style>
