<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { loadMine } from '@/state/library.svelte'
  import { page as ownPage } from '@/state/router.svelte'
  import { bingos, type Bingo } from '@/lib/bingo.svelte'
  import { isGoalChallenge } from '@/lib/challenge'
  import { getOfficialPosts, type Activity } from '@/services/activityService'
  import { bingoApi } from '@/services/bingoService'
  import { challengeService } from '@/services/challengeService'
  import { getCommentCounts } from '@/services/commentService'
  import { listService } from '@/services/listService'
  import type { Challenge, CuratedListDiscoverEntry } from '@/types'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Logo from '@/ui/Logo.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import BoardCard from '@/components/bingo/BoardCard.svelte'
  import ChallengeCard from '@/components/challenges/ChallengeCard.svelte'
  import Block from '@/components/discover/Block.svelte'
  import ListCard from '@/components/discover/ListCard.svelte'
  import Post from '@/components/feed/Post.svelte'

  // SomeShelf's own posts, challenges, bingos and lists.
  const at = ownPage()
  let posts = $state.raw<Activity[] | null>(null)
  let challenges = $state<Challenge[] | null>(null)
  let boards = $state.raw<Bingo[] | null>(null)
  let lists = $state.raw<CuratedListDiscoverEntry[] | null>(null)
  let said = $state<Record<number, number>>({})
  $effect(() => {
    void loadMine()
    void getOfficialPosts().then(async (p) => { posts = p; said = await getCommentCounts(p.map((a) => a.postId)).catch(() => ({})) }, () => (posts = []))
    void challengeService.listChallenges().then((c) => (challenges = c.filter((x) => x.official).sort((a, b) => Number(isGoalChallenge(b)) - Number(isGoalChallenge(a)))), () => (challenges = []))
    void bingoApi.official().then((b) => (boards = b), () => (boards = []))
    void listService.officialLists().then((l) => (lists = l), () => (lists = []))
  })
  const TABS = $derived([
    { id: 'all', label: t('all') },
    { id: 'posts', label: t('officialPosts'), icon: 'comment', count: posts?.length },
    { id: 'challenges', label: t('officialChallenges'), icon: 'trophy', count: challenges?.length },
    { id: 'bingos', label: t('officialBingos'), icon: 'bingo', count: boards?.length },
    { id: 'lists', label: t('officialLists'), icon: 'list', count: lists?.length },
  ] as const)
  const tab = $derived(TABS.find((x) => x.id === at.get('tab'))?.id ?? 'all')
  const ready = $derived(!!posts && !!challenges && !!boards && !!lists)
  const none = $derived(tab === 'all' ? ready && !posts!.length && !challenges!.length && !boards!.length && !lists!.length : { posts, challenges, bingos: boards, lists }[tab]?.length === 0)
  const on = (id: typeof tab, x: unknown[] | null) => (tab === 'all' || tab === id) && !!x?.length
</script>

<div class="page col">
  <header class="row"><span class="accent"><Logo size={56} /></span><div><h1 class="row">SomeShelf<span class="accent o"><Icon name="official" size={20} /></span></h1><p class="muted">{t('officialSubtitle')}</p></div></header>
  <Tabs line value={tab} options={TABS} onpick={(id) => at.set({ tab: id === 'all' ? null : id })} />
  {#if none}<Empty icon="official" title={t('officialEmpty')} />{/if}
  {#if on('posts', posts)}
    <Block title={t('officialPosts')} more={tab === 'all' && posts!.length > 3 ? '/official?tab=posts' : undefined}>
      <div class="posts col">{#each tab === 'all' ? posts!.slice(0, 3) : posts! as p (p.id)}<Post post={p} count={said[p.postId] ?? 0} oncount={(n) => (said[p.postId] = n)} ongone={() => (posts = posts!.filter((x) => x.postId !== p.postId))} />{/each}</div>
    </Block>
  {/if}
  {#if on('challenges', challenges)}<Block title={t('officialChallenges')}><div class="two">{#each challenges! as c, i (c.id)}<ChallengeCard bind:challenge={challenges![i]} />{/each}</div></Block>{/if}
  {#if on('bingos', boards)}<Block title={t('officialBingos')}><div class="two">{#each boards! as b (b.id)}<BoardCard board={b} runs={bingos.runs[b.id]} revisions={bingos.revisions[b.id]} />{/each}</div></Block>{/if}
  {#if on('lists', lists)}<Block title={t('officialLists')}><div class="lists">{#each lists! as l (l.id)}<ListCard list={l} />{/each}</div></Block>{/if}
  {#if !ready}<Skeleton count={3} />{/if}
</div>

<style>
  .page { max-width: 1000px; margin: 0 auto; gap: 1.5rem; }
  header { gap: 1rem; }
  h1 { gap: 0.4rem; }
  .o { display: grid; }
  .posts { max-width: 640px; }
  .two { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 0.9rem; }
  .lists { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr)); gap: 0.9rem; }
</style>
