<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { auth } from '@/state/auth.svelte'
  import { showDate } from '@/lib/dates'
  import { userPath } from '@/lib/paths'
  import { STATUS_COLOR, statusLabel } from '@/lib/shelf'
  import { getFriendUsers } from '@/services/activityService'
  import { getReviewCommentCounts } from '@/services/commentService'
  import { getFriendShelfStatuses, getReviews, type CommunityReview, type FriendShelfStatus, type ReviewSort, type ReviewsPage } from '@/services/reviewService'
  import type { MediaItem } from '@/types'
  import Avatar from '@/ui/Avatar.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Pages from '@/ui/Pages.svelte'
  import PillSelect from '@/ui/PillSelect.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Stars from '@/ui/Stars.svelte'
  import Comments from '@/components/social/Comments.svelte'
  import LikeButton from '@/components/social/LikeButton.svelte'
  import TextMenu from '@/components/social/TextMenu.svelte'
  import RichText from '@/components/text/RichText.svelte'

  // What friends and everyone else think of it. `anchor`: the review a link leads to.
  let { item, anchor = '', version = 0, onaverage }: { item: MediaItem; anchor?: string; version?: number; onaverage?: (average: number, count: number) => void } = $props()
  const PER = 10
  let sort = $state<ReviewSort>('newest')
  let written = $state(false)
  let detailed = $state(false)
  let page = $state(0)
  let got = $state.raw<ReviewsPage | null>(null)
  let counts = $state<Record<string, number>>({})
  let open = $state<number | null>(null)
  // svelte-ignore state_referenced_locally
  let seeking = anchor
  let marked = $state(0)
  let friends = $state.raw<(Partial<CommunityReview> & Partial<FriendShelfStatus> & { userId: number })[] | null>(null)
  let top = $state<HTMLElement>()

  $effect(() => {
    void version
    void getReviews(item.id, { sort, withReview: written, detailed, page, perPage: PER, anchor: seeking || undefined }).then((p) => {
      got = p
      onaverage?.(p.average, p.count)
      getReviewCommentCounts(p.items.map((r) => r.id).filter((n) => n > 0)).then((c) => (counts = { ...counts, ...c }), () => {})
      if (!seeking) return
      const hit = p.items.find((r) => r.uuid === seeking || String(r.id) === seeking)
      seeking = ''
      page = p.page
      if (hit) {
        marked = hit.id
        setTimeout(() => document.getElementById(`review-${hit.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200)
        setTimeout(() => (marked = 0), 3400)
      }
    })
  })
  $effect(() => {
    void version
    const me = auth.user
    if (!me) return
    void getFriendUsers({ id: me.id, name: me.name || me.username, handle: me.username, uuid: me.uuid }).then(async (all) => {
      const ids = [...all.keys()].filter((i) => i !== me.id)
      if (!ids.length) return void (friends = [])
      const [said, on] = await Promise.all([getReviews(item.id, { userIds: ids, perPage: ids.length + 1 }), getFriendShelfStatuses(item.id, ids)])
      friends = [...said.items.map((r) => ({ ...r, status: on.find((s) => s.userId === r.userId)?.status })), ...on.filter((s) => !said.items.some((r) => r.userId === s.userId))]
    }, () => (friends = []))
  })
  const SORTS = $derived([{ id: 'newest', label: t('sortNewest') }, { id: 'oldest', label: t('sortOldest') }, { id: 'high', label: t('sortHigh') }, { id: 'low', label: t('sortLow') }] as const)
</script>

{#snippet who(r: { userId: number; username?: string; name?: string; avatarUrl?: string })}
  <a class="row" href={r.username ? userPath(r.username) : undefined}><Avatar id={r.userId} url={r.avatarUrl} name={r.name} size={32} /><span class="strong small">{r.name || r.username}</span></a>
{/snippet}

{#if auth.user && friends}
  <section>
    <h2>{t('friendsLabel')}</h2>
    {#each friends as f (f.userId)}
      <div class="one">
        <div class="row wrap">{@render who(f)}{#if f.value}<Stars value={f.value} size={15} />{/if}{#if f.status}<span class="tiny" style:color={STATUS_COLOR[f.status]}>{statusLabel(item.type, f.status, t)}</span>{/if}</div>
        {#if f.review}<RichText html={f.review} />{/if}
      </div>
    {:else}<p class="muted small">{t('friendsNone')}</p>{/each}
  </section>
{/if}

<section bind:this={top}>
  <div class="row between wrap">
    <h2>{t('community')}{#if got?.count}<span class="muted small nums"> · {(got.average / 2).toFixed(1)} · {t('ratingsCountLabel', { n: got.count.toLocaleString() })}</span>{/if}</h2>
    <PillSelect label={t('sortBy')} value={sort} options={SORTS} onchange={(s) => ((sort = s), (page = 0))} />
  </div>
  <div class="row wrap">
    <button class="chip" class:on={written} onclick={() => ((written = !written), (detailed = false), (page = 0))}>{t('withReview')}</button>
    {#if written}<button class="chip" class:on={detailed} onclick={() => ((detailed = !detailed), (page = 0))}>{t('detailedOnly')}</button>{/if}
  </div>
  {#if !got}<Skeleton count={2} />
  {:else if !got.total}<p class="muted">{t('noRatingsReviews')}</p>
  {:else}
    {#each got.items as r (r.userId)}
      <article class="one" class:marked={marked === r.id} id="review-{r.id}">
        <div class="row wrap">{@render who(r)}{#if r.value}<Stars value={r.value} size={15} />{/if}<span class="grow"></span><span class="muted tiny">{showDate(r.updatedAt, true)}</span>{#if r.review}<TextMenu text={r.review} onreply={auth.user ? () => (open = r.id) : undefined} />{/if}</div>
        {#if r.review}<RichText html={r.review} />{/if}
        {#if auth.user && r.id > 0}
          <div class="row does"><LikeButton review={r.id} /><IconButton icon="comment" label={t('comment')} pressed={open === r.id} count={counts[r.id]} onclick={() => (open = open === r.id ? null : r.id)} /></div>
          {#if open === r.id}<Comments review={r.id} focus oncount={(n) => (counts[r.id] = n)} />{/if}
        {/if}
      </article>
    {/each}
    <Pages page={page + 1} pages={Math.ceil(got.total / PER)} onpick={(p) => { page = p - 1; top?.scrollIntoView({ behavior: 'smooth' }) }} />
  {/if}
</section>

<style>
  section { display: flex; flex-direction: column; gap: 0.8rem; scroll-margin-top: 1rem; }
  .one { display: flex; flex-direction: column; gap: 0.5rem; padding: 0.4rem 0; }
  article { border-bottom: 1px solid var(--line); padding-bottom: 0.7rem !important; transition: background-color 400ms ease, box-shadow 400ms ease; }
  .marked { background: color-mix(in srgb, var(--accent) 12%, transparent); box-shadow: 0 0 0 10px color-mix(in srgb, var(--accent) 12%, transparent); border-radius: 4px; }
  .does { gap: 0.1rem; margin-left: -0.5rem; }
</style>
