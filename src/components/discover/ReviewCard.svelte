<script lang="ts">
  import { mediaPath } from '@/lib/paths'
  import { reviewToPlainText } from '@/lib/reviewText'
  import type { PopularReview } from '@/services/discoverService'
  import Avatar from '@/ui/Avatar.svelte'
  import Cover from '@/ui/Cover.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Stars from '@/ui/Stars.svelte'
  // Someone's review, and what of.
  let { review: r }: { review: PopularReview } = $props()
</script>

<a class="card" href="{mediaPath(r.media)}{r.uuid ? `?review=${r.uuid}` : ''}">
  <span class="row top"><span class="c"><Cover url={r.media.coverUrl} title={r.media.title} author={r.media.author} /></span>
    <span class="grow"><span class="strong clamp2">{r.media.title}</span>{#if r.media.year}<span class="muted tiny">{r.media.year}</span>{/if}{#if r.value > 0}<Stars value={r.value} size={15} />{/if}</span></span>
  <span class="said small">{reviewToPlainText(r.review)}</span>
  <span class="row muted tiny foot"><Avatar id={r.userId} url={r.avatarUrl} name={r.name} size={20} /><span class="grow cut">{r.name || r.username}</span><Icon name="heart" size={13} /><span class="nums">{r.likeCount}</span><Icon name="comment" size={13} /><span class="nums">{r.commentCount}</span></span>
</a>

<style>
  .card { display: flex; flex-direction: column; gap: 0.7rem; height: 100%; }
  .card:hover { background: var(--fill); }
  .top { align-items: flex-start; line-height: 1.3; }
  .c { width: 50px; flex-shrink: 0; }
  .grow > :global(*) { display: block; }
  .grow > .clamp2 { display: -webkit-box; }
  .said { flex: 1; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; overflow: hidden; }
  .foot { gap: 0.35rem; }
</style>
