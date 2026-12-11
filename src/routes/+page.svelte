<script lang="ts">
  import { api } from '$lib/api';
  import { t } from '$lib/i18n.svelte';
  import { secsAgo } from '$lib/time';
  import Avatar from '$lib/Avatar.svelte';
  import { mediaHref, type MediaType } from '$lib/media';

  // Home: the "for you" feed — friends' activity plus public activity from
  // members who share theirs (GET /api/activity/for-you), as on the web client.
  interface Event {
    post_id: number;
    post_uuid?: string;
    user_id: number;
    type: string;
    value?: number;
    note?: string;
    progress_pct?: number;
    page?: number;
    total_pages?: number;
    at: number;
    official?: boolean;
    media?: { id: number; uuid?: string; type: MediaType; title: string; author?: string; year?: number; cover_url?: string };
    author?: { username: string; name: string; avatar_url?: string };
    mentions?: { id: number; uuid?: string; title: string }[];
    reaction?: unknown;
  }

  const PER = 20;
  let events = $state<Event[]>([]);
  let total = $state(0);
  let loading = $state(true);
  let loadingMore = $state(false);
  let error = $state(false);
  let sentinel = $state<HTMLElement>();

  // Events the app can render: media posts and standalone text posts.
  const renderable = (e: Event) => !!(e.media || (e.type === 'post' && e.note));

  async function fetchPage(offset: number) {
    const res = await api.get<{ items?: Event[]; total?: number }>(`/api/activity/for-you?limit=${PER}&offset=${offset}&sort=relevance`);
    if (!res.ok) throw new Error('feed');
    return { items: res.body.items ?? [], total: res.body.total ?? 0 };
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
      events = [...events, ...p.items.filter(renderable)];
      total = p.total;
    } finally {
      loadingMore = false;
    }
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

  const VERB: Record<string, (m: MediaType) => string> = {
    rated: () => 'rated',
    finished: (m) => (m === 'book' ? 'finished reading' : 'finished watching'),
    started: (m) => (m === 'book' ? 'started reading' : 'started watching'),
    added: () => 'added to the shelf',
    reviewed: () => 'reviewed',
    progress: () => 'updated progress on',
    dnf: () => 'did not finish',
  };

  const verb = (e: Event) => (e.media ? (VERB[e.type]?.(e.media.type) ?? e.type) : '');
  const stars = (v?: number) => (v ? (v / 2).toFixed(1).replace('.0', '') : '');
  const name = (e: Event) => (e.official ? 'SomeShelf' : e.author?.name || e.author?.username || 'Someone');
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
    <ul>
      {#each events as e (e.post_id + ':' + e.type + ':' + e.user_id + ':' + e.at)}
        <li>
          <div class="who">
            {#if e.author?.username && !e.official}
              <a href={`/u/${e.author.username}`}><Avatar url={e.author.avatar_url} name={name(e)} size={38} /></a>
            {:else}
              <Avatar name={name(e)} size={38} />
            {/if}
            <p class="line">
              {#if e.author?.username && !e.official}<a class="n" href={`/u/${e.author.username}`}>{name(e)}</a>{:else}<b class="n">{name(e)}</b>{/if}
              {#if e.media}<span class="v">{verb(e)}</span>{/if}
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
        </li>
      {/each}
    </ul>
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
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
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

