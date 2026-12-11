<script lang="ts">
  import { page } from '$app/state';
  import { api } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { t } from '$lib/i18n.svelte';
  import { loadLikes, renderable, setLike, type FeedEvent, type LikeInfo } from '$lib/feed';
  import { secsAgo } from '$lib/time';
  import Avatar from '$lib/Avatar.svelte';
  import PageHeader from '$lib/PageHeader.svelte';
  import PostCard from '$lib/PostCard.svelte';

  // A single post with its comment thread (GET /api/activity/post/:id,
  // /api/feed/comments, POST /api/feed/comments).
  interface Comment {
    id: number;
    parent_id: number | null;
    body: string;
    created_at: number;
    author: { id: number; username: string; name: string; avatar_url?: string };
  }

  let post = $state<FeedEvent | null>(null);
  let like = $state<LikeInfo>({ liked: false, count: 0 });
  let comments = $state<Comment[]>([]);
  let loading = $state(true);
  let missing = $state(false);
  let draft = $state('');
  let replyTo = $state<Comment | null>(null);
  let sending = $state(false);

  async function load(ref: string) {
    loading = true;
    const res = await api.get<{ post?: FeedEvent }>(`/api/activity/post/${encodeURIComponent(ref)}`);
    if (!res.ok || !res.body.post || !renderable(res.body.post)) {
      missing = true;
      loading = false;
      return;
    }
    post = res.body.post;
    loading = false;
    const id = res.body.post.post_id;
    const [likes, cs] = await Promise.all([loadLikes([id]), api.get<{ items?: Comment[] }>(`/api/feed/comments?post_id=${id}`)]);
    like = likes.get(id) ?? like;
    if (cs.ok) comments = cs.body.items ?? [];
  }

  $effect(() => {
    const ref = page.params.id;
    if (ref) void load(ref);
  });

  async function toggleLike() {
    if (!post) return;
    const prev = like;
    like = { liked: !prev.liked, count: Math.max(0, prev.count + (prev.liked ? -1 : 1)) };
    if (!(await setLike(post.post_id, like.liked))) like = prev;
  }

  async function send() {
    const body = draft.trim();
    if (!body || !post || sending) return;
    sending = true;
    const res = await api.post<Comment>('/api/feed/comments', { post_id: post.post_id, parent_id: replyTo?.id ?? null, body });
    sending = false;
    if (res.ok) {
      comments = [...comments, res.body];
      draft = '';
      replyTo = null;
    }
  }

  async function remove(c: Comment) {
    const prev = comments;
    comments = comments.filter((x) => x.id !== c.id && x.parent_id !== c.id);
    const res = await api.del(`/api/feed/comments/${c.id}`);
    if (!res.ok) comments = prev;
  }

  // Top-level comments with their replies underneath, oldest first.
  const roots = $derived(comments.filter((c) => !c.parent_id));
  const repliesOf = (id: number) => comments.filter((c) => c.parent_id === id);
</script>

<div class="page">
  <PageHeader title="Post" />

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if missing || !post}
    <p class="note">{t('noResults')}</p>
  {:else}
    <PostCard e={post} {like} onlike={toggleLike} />

    <section>
      <h2>Comments {#if comments.length}<span>{comments.length}</span>{/if}</h2>
      {#each roots as c (c.id)}
        {@render item(c, false)}
        {#each repliesOf(c.id) as r (r.id)}
          {@render item(r, true)}
        {/each}
      {:else}
        <p class="muted">No comments yet.</p>
      {/each}
    </section>

    <form onsubmit={(e) => { e.preventDefault(); void send(); }}>
      {#if replyTo}
        <p class="reply">Replying to {replyTo.author.name || replyTo.author.username} <button type="button" onclick={() => (replyTo = null)}>✕</button></p>
      {/if}
      <div class="row">
        <textarea bind:value={draft} rows="1" placeholder="Add a comment…"></textarea>
        <button type="submit" disabled={!draft.trim() || sending}>Post</button>
      </div>
    </form>
  {/if}
</div>

{#snippet item(c: Comment, reply: boolean)}
  <div class="c" class:reply>
    <a href={`/u/${c.author.username}`}><Avatar url={c.author.avatar_url} name={c.author.name || c.author.username} size={30} /></a>
    <div class="body">
      <p class="meta"><a href={`/u/${c.author.username}`}>{c.author.name || c.author.username}</a> <span>{secsAgo(c.created_at)}</span></p>
      <p class="text">{c.body}</p>
      <p class="acts">
        {#if !reply}<button onclick={() => (replyTo = c)}>Reply</button>{/if}
        {#if c.author.id === auth.user?.id}<button onclick={() => remove(c)}>{t('delete')}</button>{/if}
      </p>
    </div>
  </div>
{/snippet}

<style>
  .note {
    padding: 80px 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.875rem;
  }
  section {
    padding: 8px 16px 96px;
  }
  h2 {
    margin: 8px 0 12px;
    font-size: 1rem;
  }
  h2 span {
    color: var(--text-muted);
    font-weight: 400;
    font-size: 0.85rem;
  }
  .muted {
    color: var(--text-muted);
    font-size: 0.85rem;
  }
  .c {
    display: flex;
    gap: 10px;
    margin-bottom: 14px;
  }
  .c.reply {
    margin-left: 40px;
  }
  .body {
    flex: 1;
    min-width: 0;
  }
  .meta {
    margin: 0;
    font-size: 0.82rem;
  }
  .meta a {
    color: var(--text);
    font-weight: 600;
    text-decoration: none;
  }
  .meta span {
    color: var(--text-muted);
    font-size: 0.72rem;
    margin-left: 4px;
  }
  .text {
    margin: 2px 0 0;
    font-size: 0.9rem;
    line-height: 1.4;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
  .acts {
    display: flex;
    gap: 12px;
    margin: 2px 0 0;
  }
  .acts button {
    padding: 2px 0;
    border: 0;
    background: none;
    color: var(--text-muted);
    font-size: 0.75rem;
  }
  form {
    position: fixed;
    inset: auto 0 0 0;
    z-index: 6;
    padding: 8px 12px calc(var(--safe-bottom) + 8px);
    border-top: 1px solid var(--border-subtle);
    background: var(--bg);
  }
  .reply {
    display: flex;
    justify-content: space-between;
    margin: 0 4px 6px;
    font-size: 0.75rem;
    color: var(--text-muted);
  }
  .reply button {
    border: 0;
    background: none;
    color: var(--text-muted);
  }
  .row {
    display: flex;
    align-items: flex-end;
    gap: 8px;
  }
  textarea {
    flex: 1;
    max-height: 110px;
    padding: 10px 14px;
    border-radius: 20px;
    border: 1px solid var(--border-subtle);
    background: var(--input);
    font-size: 0.92rem;
    resize: none;
  }
  .row button {
    height: 40px;
    padding: 0 16px;
    border: 0;
    border-radius: 20px;
    background: var(--primary);
    font-weight: 500;
  }
  .row button:disabled {
    opacity: 0.45;
  }
</style>
