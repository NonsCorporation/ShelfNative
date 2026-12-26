<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, copy, failed } from '@/state/app.svelte'
  import { auth, signedIn } from '@/state/auth.svelte'
  import { prefs } from '@/state/prefs.svelte'
  import { SITE_URL } from '@/lib/api'
  import { bingoPath } from '@/lib/bingo.svelte'
  import { mediaPath, postPath, userPath } from '@/lib/paths'
  import { TYPE_META } from '@/lib/typeMeta'
  import type { Activity } from '@/services/activityService'
  import { deletePost, getComments, type FeedComment } from '@/services/commentService'
  import type { MediaItem, ShelfStatus } from '@/types'
  import Avatar from '@/ui/Avatar.svelte'
  import Badges from '@/ui/Badges.svelte'
  import Cover from '@/ui/Cover.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Logo from '@/ui/Logo.svelte'
  import Popover from '@/ui/Popover.svelte'
  import Stars from '@/ui/Stars.svelte'
  import Board from '@/components/bingo/Board.svelte'
  import EpisodeDialog from '@/components/media/EpisodeDialog.svelte'
  import ShareMedia from '@/components/media/ShareMedia.svelte'
  import Shelve from '@/components/media/Shelve.svelte'
  import Comments from '@/components/social/Comments.svelte'
  import LikeButton from '@/components/social/LikeButton.svelte'
  import RichText from '@/components/text/RichText.svelte'
  import Composer from './Composer.svelte'
  import MentionCard from './MentionCard.svelte'

  // One thing that happened: something read, rated, reviewed or written, a challenge joined, a bingo finished.
  // `whole`: on its own page, with everything said under it.
  let { post, count = 0, whole = false, marked = false, ongone, oncount }: { post: Activity; count?: number; whole?: boolean; marked?: boolean; ongone?: () => void; oncount?: (n: number) => void } = $props()

  const VERB = { rated: 'verbRated', finished: 'verbFinished', started: 'verbStarted', added: 'verbAdded', reviewed: 'verbReviewed', progress: 'verbProgress', dnf: 'verbDnf', challenge_joined: 'verbJoinedChallenge', bingo_finished: 'verbFinishedBingo', post: 'verbPosted' } as const
  const REACTED = { like: 'reactionLiked', repost: 'reactionReposted', comment: 'reactionCommented' } as const
  const SHELF: Partial<Record<Activity['type'], ShelfStatus>> = { started: 'active', progress: 'active', finished: 'done', dnf: 'dnf' }
  const LINES = 7

  let a = $derived(post)
  // svelte-ignore state_referenced_locally
  let talking = $state(whole || marked)
  // svelte-ignore state_referenced_locally
  let unfolded = $state(whole)
  let clipped = $state(false)
  let editing = $state(false)
  let sharing = $state(false)
  let episode = $state<{ season: number; number: number } | null>(null)
  let first = $state.raw<FeedComment | null>(null)
  $effect(() => {
    if (count > 0 && !whole) void getComments(post.postId).then((c) => (first = c.find((x) => x.parent_id == null) ?? null), () => {})
  })

  const media = $derived(!!a.mediaId && !a.challenge && !a.bingo && a.type !== 'post')
  const item = $derived({ id: String(a.mediaId), uuid: a.mediaUuid, type: a.mediaType, title: a.mediaTitle, author: a.mediaAuthor ?? '', coverUrl: a.coverUrl, year: a.mediaYear } as MediaItem)
  // Progress in a series is written as the episodes seen: "S1E2, S1E3". Deduplicate because a re-watched episode
  // within the server's debounce window can appear twice in the note, which would otherwise fail Svelte's keyed #each.
  const episodes = $derived.by(() => {
    if (a.type !== 'progress' || a.mediaType !== 'series') return []
    const out: { season: number; number: number }[] = []
    const seen = new Set<string>()
    for (const m of (a.text ?? '').matchAll(/\bS(\d+)E(\d+)\b/gi)) {
      const season = Number(m[1])
      const number = Number(m[2])
      const key = `${season}-${number}`
      if (!Number.isFinite(season) || !Number.isFinite(number) || number <= 0 || seen.has(key)) continue
      seen.add(key)
      out.push({ season, number })
    }
    return out
  })
  const meta = $derived(TYPE_META[a.mediaType] ?? TYPE_META.book)
  const mentions = $derived(a.mentions?.length ? [...new Map(a.mentions.map((m) => [m.id, m])).values()] : [])
  const text = $derived(episodes.length && !(a.text ?? '').replace(/\bS\d+E\d+\b/gi, '').replace(/[,;\s·]+/g, '') ? '' : (a.text ?? '').trim())
  const pct = $derived(a.type !== 'progress' ? 0 : (a.progressPct ?? (a.page && a.totalPages ? Math.min(100, Math.round((a.page / a.totalPages) * 100)) : 0)))
  const by = $derived(a.official ? '/official' : userPath(a.user.handle || a.user.uuid || ''))
  const at = $derived(postPath(a.postUuid || String(a.postId)))
  const canEdit = $derived(!!auth.user && (auth.user.id === a.userId || auth.user.role === 'admin'))
  const react = $derived(a.userReactionPayload && (a.userReactionPayload.actorId !== auth.user?.id || prefs.showReactions) ? a.userReactionPayload : null)
  const goal = $derived(a.challenge?.goal ? t(a.challenge.mediaType === 'movie' ? 'feedGoalFilms' : a.challenge.mediaType === 'series' ? 'feedGoalSeries' : 'feedGoalBooks', { count: a.challenge.goal }) : '')

  const measure = (node: HTMLElement) => {
    const seen = new ResizeObserver(() => { const el = node.firstElementChild; clipped = !!el && el.scrollHeight > el.clientHeight + 2 })
    seen.observe(node)
    return () => seen.disconnect()
  }
  const share = () => (media ? (sharing = true) : copy(`${SITE_URL}${at}`))
  async function remove() {
    if (!(await ask({ title: t('removeFromFeed'), message: t('removeFromFeedConfirm'), confirm: t('delete') }))) return
    await deletePost(a.postId).then(ongone, failed)
  }
</script>

<article class:marked class:whole>
  {#if react}
    <p class="row muted tiny react"><Avatar id={react.actorId} url={react.actorAvatarUrl} name={react.actorName} size={17} /><a class="strong" href={userPath(react.actorHandle || react.actorUuid || '')}>{react.actorName}</a>{t(REACTED[react.type] ?? react.type)}</p>
  {/if}
  <header class="row">
    <a href={by} aria-label={a.user.name}>{#if a.official}<span class="us"><Logo size={20} /></span>{:else}<Avatar id={a.userId} url={a.user.avatarUrl} name={a.user.name} size={38} />{/if}</a>
    <p class="grow"><a class="strong" href={by}>{a.official ? 'SomeShelf' : a.user.name}</a> {#if a.official}<span class="accent ok"><Icon name="official" size={15} /></span>{:else}<Badges role={a.user.role} horizon={a.user.horizon} />{/if} <span class="muted">{t(VERB[a.type] ?? a.type)}</span><br /><a class="muted tiny" href={at}>{a.timeAgo}</a></p>
    <Popover label={t('more')} icon="more" menu width={200} class="dots">
      {#snippet children()}
        <button onclick={share}><Icon name="share" size={17} />{t('share')}</button>
        {#if canEdit && a.type === 'post'}<button onclick={() => (editing = true)}><Icon name="pencil" size={17} />{t('edit')}</button>{/if}
        {#if canEdit}<hr /><button class="danger" onclick={remove}><Icon name="trash" size={17} />{t('removeFromFeed')}</button>{/if}
      {/snippet}
    </Popover>
  </header>

  {#if editing}<Composer post={a} onposted={(p) => { if (p) a = p; editing = false }} onclose={() => (editing = false)} />
  {:else if text}
    <div class="said">
      {#if a.rating}<Stars value={a.rating} size={17} />{/if}
      <div {@attach measure}><RichText html={text} lines={unfolded ? 0 : LINES} /></div>
      {#if clipped && !unfolded}<button class="accent small strong" onclick={() => (unfolded = true)}>{t('showMore')}</button>{/if}
    </div>
  {/if}
  {#if episodes.length}<div class="row wrap">{#each episodes as e (`${e.season}-${e.number}`)}<button class="chip" onclick={() => (episode = e)}>S{e.season}E{e.number}</button>{/each}</div>{/if}

  {#if media}
    <div class="card about">
      <a class="c" href={mediaPath(item)}><Cover url={a.coverUrl} title={a.mediaTitle} author={a.mediaAuthor} /></a>
      <div class="col grow">
        <a class="strong title clamp2" href={mediaPath(item)}>{a.mediaTitle}</a>
        <p class="muted small cut"><Icon name={meta.icon} size={13} /> {#if a.mediaAuthor}{#if a.makerUuid}<a href="/p/{a.makerUuid}">{a.mediaAuthor}</a>{:else}{a.mediaAuthor}{/if}{/if}{a.mediaYear ? ` · ${a.mediaYear}` : ''}</p>
        {#if a.rating && !text}<Stars value={a.rating} size={17} />{/if}
        {#if pct || a.page}
          <div class="row between tiny"><span>{a.page ? t('pageN', { page: a.page }) + (a.totalPages ? ` / ${a.totalPages}` : '') : ''}</span><span class="strong nums">{pct}%</span></div>
          <div class="bar"><i style:width="{Math.max(2, pct)}%"></i></div>
        {/if}
        {#if a.mediaDescription}<p class="muted small clamp2">{a.mediaDescription}</p>{/if}
        <div class="shelve"><Shelve {item} /></div>
      </div>
    </div>
  {:else if a.challenge}
    <a class="card row about" href="/challenge/{a.challenge.uuid}"><span class="badge"><Icon name="trophy" size={24} /></span><span class="grow"><span class="strong">{a.challenge.official && a.challenge.period === 'yearly' ? t('readingGoalTitle', { year: a.challenge.year }) : a.challenge.title}</span><br /><span class="muted small">{goal || t(a.challenge.official ? 'challengeOfficialBadge' : 'challenges')}</span></span><Icon name="chevron" size={17} /></a>
  {:else if a.bingo}
    {@const b = a.bingo}
    <a class="card about bingo" href={a.user.handle || a.user.uuid ? bingoPath(b.boardId, a.user.uuid || a.user.handle, b.runId) : bingoPath(b.boardId)}>
      <span class="b"><Board rows={b.rows} cols={b.cols} cells={b.cells ?? []} free={b.freeCenter} kind={b.kind} mask={b.mask} answers={b.answers} mini /></span>
      <span class="grow"><span class="strong title">{b.title}</span><span class="muted small">{t('bingoSquares', { n: b.done, total: b.total })}</span><span class="small accent strong">{t('bingoLines', { count: b.lines })}</span></span>
    </a>
  {/if}
  {#if mentions.length && !editing}<div class="card col about">{#each mentions as m (m.id)}<MentionCard {m} />{/each}</div>{/if}

  <footer class="row">
    <LikeButton post={a.postId} />
    <IconButton icon="comment" label={t('comment')} tally={count} pressed={talking && !whole} onclick={() => (whole || (signedIn() && (talking = !talking)))} />
    <span class="grow"></span>
    <IconButton icon="share" label={t('share')} onclick={share} />
  </footer>
  {#if talking}<Comments post={a.postId} focus={!whole && !marked} {oncount} />
  {:else if first && count}
    <button class="row first" onclick={() => signedIn() && (talking = true)}><Avatar id={first.author.id} url={first.author.avatar_url} name={first.author.name} size={24} /><span class="grow small clamp2"><span class="strong">{first.author.name}</span> {first.body}</span>{#if count > 1}<span class="muted tiny">{t('viewAllComments', { count })}</span>{/if}</button>
  {/if}
</article>
{#if sharing}<ShareMedia item={{ ...item, rating: a.rating, review: text, status: SHELF[a.type], pages: a.totalPages, finishedAt: a.type === 'finished' ? new Date(a.at * 1000).toISOString() : undefined }} page={a.page ?? 0} onClose={() => (sharing = false)} />{/if}
{#if episode}<EpisodeDialog series={a.mediaUuid || a.mediaId} season={episode.season} number={episode.number} onClose={() => (episode = null)} />{/if}

<style>
  article { display: flex; flex-direction: column; gap: 0.75rem; padding: 1.1rem 0 0.9rem; border-bottom: 1px solid var(--line); }
  article.whole { border: 0; }
  .marked { margin: 0 -1rem; padding-inline: 1rem; border-radius: 16px; background: color-mix(in srgb, var(--accent) 8%, transparent); }
  .react { gap: 0.4rem; margin-bottom: -0.3rem; }
  header { gap: 0.75rem; }
  header p { line-height: 1.35; }
  header p a { color: inherit; }
  .ok :global(svg) { vertical-align: -2px; }
  .us { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; color: #fff; background: var(--accent); }
  .said { display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; }
  .said > div { width: 100%; }
  .about { display: flex; gap: 1rem; padding: 0.85rem; }
  .about .c { width: 92px; flex-shrink: 0; }
  .about .col { gap: 0.35rem; min-width: 0; }
  .title { font-size: 1.05rem; line-height: 1.25; }
  .about :global(p svg) { vertical-align: -2px; }
  .about p a { color: inherit; }
  .shelve { margin-top: auto; padding-top: 0.35rem; }
  .bar { height: 5px; border-radius: 9px; background: var(--fill); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); border-radius: inherit; }
  .badge { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 14px; color: var(--gold); background: color-mix(in srgb, var(--gold) 16%, transparent); }
  .bingo .b { width: 170px; flex-shrink: 0; }
  .bingo .grow > span { display: block; margin-bottom: 0.3rem; }
  footer { gap: 0.15rem; margin: -0.3rem -0.5rem 0; }
  .first { text-align: left; gap: 0.6rem; }
</style>
