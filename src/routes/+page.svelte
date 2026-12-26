<script lang="ts">
  import { api } from '$lib/api';
  import { t } from '$lib/i18n.svelte';
  import { loadLikes, renderable, setLike, type FeedEvent, type LikeInfo } from '$lib/feed';
  import PostCard from '$lib/PostCard.svelte';

  // Home: the "for you" feed — friends' activity plus public activity from
  // members who share theirs (GET /api/activity/for-you), as on the web client.
  const PER = 20;
  let events = $state<FeedEvent[]>([]);
  let likes = $state<Map<number, LikeInfo>>(new Map());
  let total = $state(0);
  let loading = $state(true);
  let loadingMore = $state(false);
  let error = $state(false);
  let sentinel = $state<HTMLElement>();

  async function fetchPage(offset: number) {
    const res = await api.get<{ items?: FeedEvent[]; total?: number }>(`/api/activity/for-you?limit=${PER}&offset=${offset}&sort=relevance`);
    if (!res.ok) throw new Error('feed');
    return { items: res.body.items ?? [], total: res.body.total ?? 0 };
  }

  async function withLikes(items: FeedEvent[]) {
    const fresh = await loadLikes(items.map((e) => e.post_id));
    likes = new Map([...likes, ...fresh]);
  }

  let offset = 0;
  async function load() {
    loading = true;
    error = false;
    try {
      const p = await fetchPage(0);
      offset = p.items.length;
      events = p.items.filter(renderable);
      total = p.total;
      void withLikes(events);
    } catch {
      error = true;
    } finally {
      loading = false;
    }
  }

  async function more() {
    if (loading || loadingMore || offset >= total) return;
    loadingMore = true;
    try {
      const p = await fetchPage(offset);
      offset += p.items.length;
      const fresh = p.items.filter(renderable);
      events = [...events, ...fresh];
      total = p.total;
      void withLikes(fresh);
    } finally {
      loadingMore = false;
    }
  }

  async function toggleLike(e: FeedEvent) {
    const cur = likes.get(e.post_id) ?? { liked: false, count: 0 };
    const next = { liked: !cur.liked, count: Math.max(0, cur.count + (cur.liked ? -1 : 1)) };
    likes = new Map(likes).set(e.post_id, next);
    if (!(await setLike(e.post_id, next.liked))) likes = new Map(likes).set(e.post_id, cur);
  }

  $effect(() => {
    void load();
  });

  $effect(() => {
    if (!sentinel) return;
    const io = new IntersectionObserver((entries) => entries.some((x) => x.isIntersecting) && void more(), { rootMargin: '500px' });
    io.observe(sentinel);
    return () => io.disconnect();
  });
</script>

<div class="page">
  <header>
    <h1>{t('home')}</h1>
    <a class="bell" href="/notifications" aria-label={t('notifications')}>
      <svg viewBox="0 0 24 24"><path d="M6 17V11a6 6 0 1 1 12 0v6l2 2H4zM10 21h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" /></svg>
    </a>
  </header>

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if error}
    <p class="note err">Could not reach the server. <button class="retry" onclick={load}>↻</button></p>
  {:else if events.length === 0}
    <p class="note">Nothing here yet. Add friends and follow people to fill your feed.</p>
  {:else}
    {#each events as e (e.post_id + ':' + e.type + ':' + e.user_id + ':' + e.at)}
      <PostCard {e} like={likes.get(e.post_id)} onlike={() => toggleLike(e)} href={`/post/${e.post_uuid || e.post_id}`} />
    {/each}
    <div bind:this={sentinel} class="sentinel">{loadingMore ? t('loading') : ''}</div>
  {/if}
</div>

<style>
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: calc(var(--safe-top) + 12px) 16px 8px;
    background: var(--bg);
  }
  h1 {
    margin: 0;
    font-size: 1.5rem;
    letter-spacing: -0.01em;
  }
  .bell {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    color: var(--text);
  }
  .bell svg {
    width: 24px;
    height: 24px;
  }
  .note {
    padding: 48px 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.875rem;
  }
  .err {
    color: var(--danger);
  }
  .retry {
    margin-left: 8px;
    padding: 4px 10px;
    border: 0;
    border-radius: 8px;
    background: var(--container-2);
  }
  .sentinel {
    height: 40px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.8rem;
  }
</style>

