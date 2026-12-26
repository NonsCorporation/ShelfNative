<script lang="ts">
  import { secsAgo } from '$lib/time';
  import Avatar from '$lib/Avatar.svelte';
  import { mediaHref, type MediaType } from '$lib/media';
  import type { FeedEvent, LikeInfo } from '$lib/feed';

  // One feed post: who did what, the title it concerns, and like / comment
  // actions. `href` makes the whole card open the post (omit on the post screen).
  let {
    e,
    like,
    onlike,
    href,
  }: { e: FeedEvent; like?: LikeInfo; onlike?: () => void; href?: string } = $props();

  const VERB: Record<string, (m: MediaType) => string> = {
    rated: () => 'rated',
    finished: (m) => (m === 'book' ? 'finished reading' : 'finished watching'),
    started: (m) => (m === 'book' ? 'started reading' : 'started watching'),
    added: () => 'added to the shelf',
    reviewed: () => 'reviewed',
    progress: () => 'updated progress on',
    dnf: () => 'did not finish',
  };

  const verb = $derived(e.media ? (VERB[e.type]?.(e.media.type) ?? e.type) : '');
  const stars = (v?: number) => (v ? (v / 2).toFixed(1).replace('.0', '') : '');
  const name = $derived(e.official ? 'SomeShelf' : e.author?.name || e.author?.username || 'Someone');
  const profile = $derived(e.author?.username && !e.official ? `/u/${e.author.username}` : '');
</script>

<article>
  <div class="who">
    {#if profile}
      <a href={profile}><Avatar url={e.author?.avatar_url} {name} size={38} /></a>
    {:else}
      <Avatar {name} size={38} />
    {/if}
    <p class="line">
      {#if profile}<a class="n" href={profile}>{name}</a>{:else}<b class="n">{name}</b>{/if}
      {#if verb}<span class="v">{verb}</span>{/if}
      <span class="when">· {secsAgo(e.at)}</span>
    </p>
  </div>

  {#if e.media}
    <a class="media" href={mediaHref(e.media)}>
      <div class="cover">
        {#if e.media.cover_url}<img src={e.media.cover_url} alt="" loading="lazy" />{/if}
      </div>
      <div class="text">
        <p class="t">{e.media.title}</p>
        {#if e.media.author}<p class="s">{e.media.author}{e.media.year ? ` · ${e.media.year}` : ''}</p>{/if}
        {#if e.type === 'rated' && e.value}<p class="stars">★ {stars(e.value)}</p>{/if}
        {#if e.type === 'progress' && e.progress_pct != null}
          <div class="bar"><i style:width="{e.progress_pct}%"></i></div>
          <p class="s">{e.page && e.total_pages ? `${e.page} / ${e.total_pages}` : `${Math.round(e.progress_pct)}%`}</p>
        {/if}
      </div>
    </a>
  {/if}

  {#if e.note}<p class="note-text">{e.note}</p>{/if}

  <div class="actions">
    <button class="act" class:on={like?.liked} onclick={onlike} aria-pressed={like?.liked} aria-label="Like">
      <svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <span>{like?.count || ''}</span>
    </button>
    {#if href}
      <a class="act" {href} aria-label="Comments">
        <svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg>
      </a>
    {/if}
  </div>
</article>

<style>
  article {
    padding: 14px 16px;
    border-bottom: 1px solid var(--border-subtle);
  }
  .who {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .line {
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.35;
  }
  .n {
    font-weight: 600;
    color: var(--text);
    text-decoration: none;
  }
  .v {
    color: var(--text-muted);
  }
  .when {
    color: var(--text-muted);
    font-size: 0.75rem;
  }
  .media {
    display: flex;
    gap: 12px;
    margin-top: 10px;
    padding: 10px;
    border: 1px solid var(--border-subtle);
    border-radius: 14px;
    background: var(--surface);
    color: inherit;
    text-decoration: none;
  }
  .cover {
    flex: none;
    width: 64px;
    aspect-ratio: 2 / 3;
    overflow: hidden;
    border-radius: 8px;
    background: var(--container);
  }
  .cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .text {
    min-width: 0;
    flex: 1;
  }
  .t {
    margin: 2px 0 0;
    font-weight: 600;
    font-size: 0.95rem;
  }
  .s {
    margin: 2px 0 0;
    font-size: 0.78rem;
    color: var(--text-muted);
  }
  .stars {
    margin: 6px 0 0;
    font-weight: 600;
    color: #f5a623;
  }
  .bar {
    height: 5px;
    margin-top: 8px;
    border-radius: 999px;
    background: var(--container-2);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--primary);
  }
  .note-text {
    margin: 10px 0 0;
    font-size: 0.9rem;
    line-height: 1.45;
    white-space: pre-line;
  }
  .actions {
    display: flex;
    gap: 6px;
    margin-top: 8px;
  }
  .act {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 40px;
    height: 36px;
    padding: 0 10px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--text-muted);
    text-decoration: none;
    font-size: 0.8rem;
  }
  .act.on {
    color: var(--primary);
    background: color-mix(in srgb, var(--primary) 14%, transparent);
  }
  .act svg {
    width: 20px;
    height: 20px;
  }
</style>

