<script lang="ts">
  import { auth } from '$lib/auth.svelte';
  import { library } from '$lib/api';
  import { creatorLine, STATUS_COLOR, STATUSES, statusLabel, type ShelfItem, type ShelfStatus } from '$lib/media';

  const PAGE_SIZE = 24;

  let filter = $state<ShelfStatus | 'all'>('all');
  let items = $state<ShelfItem[]>([]);
  let total = $state(0);
  let loading = $state(true);
  let loadingMore = $state(false);
  let error = $state<string | null>(null);
  let sentinel = $state<HTMLElement>();

  // Bumped on every filter change so a slow response for an old filter is dropped.
  let generation = 0;

  async function fetchPage(offset: number): Promise<{ items: ShelfItem[]; total: number } | null> {
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset), sort: 'added', dir: 'desc' });
    if (filter !== 'all') params.set('status', filter);
    const res = await library.get<{ items?: ShelfItem[]; total?: number }>(`/api/shelf?${params}`);
    if (!res.ok) return null;
    return { items: res.body.items ?? [], total: res.body.total ?? 0 };
  }

  async function reload() {
    const gen = ++generation;
    loading = true;
    error = null;
    try {
      const page = await fetchPage(0);
      if (gen !== generation) return;
      if (!page) throw new Error('failed');
      items = page.items;
      total = page.total;
    } catch {
      if (gen === generation) error = "Couldn't load your library";
    } finally {
      if (gen === generation) loading = false;
    }
  }

  async function loadMore() {
    if (loading || loadingMore || items.length >= total) return;
    const gen = generation;
    loadingMore = true;
    try {
      const page = await fetchPage(items.length);
      if (gen !== generation || !page) return;
      items = [...items, ...page.items];
      total = page.total;
    } finally {
      loadingMore = false;
    }
  }

  // Refetch from the top whenever the status filter changes (and on first mount).
  $effect(() => {
    void filter;
    void reload();
  });

  // Load the next page when the sentinel below the grid scrolls near the viewport.
  $effect(() => {
    if (!sentinel) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadMore();
      },
      { rootMargin: '400px' },
    );
    io.observe(sentinel);
    return () => io.disconnect();
  });

  const TAB_LABEL: Record<ShelfStatus, string> = {
    wishlist: 'Wishlist',
    active: 'In progress',
    done: 'Done',
    dnf: 'Dropped',
  };

  const cover = (it: ShelfItem) => it.edition?.cover_url || it.media.cover_url;
  const title = (it: ShelfItem) => it.edition?.title || it.media.title;
</script>

<div class="page">
  <header>
    <div class="top">
      <h1>Library</h1>
      <button class="who" onclick={() => auth.logout()} aria-label="Sign out">
        {auth.user?.name || auth.user?.username} · Sign out
      </button>
    </div>
    <nav>
      <button class:active={filter === 'all'} onclick={() => (filter = 'all')}>All</button>
      {#each STATUSES as s (s)}
        <button class:active={filter === s} onclick={() => (filter = s)}>{TAB_LABEL[s]}</button>
      {/each}
    </nav>
  </header>

  {#if loading}
    <p class="note">Loading…</p>
  {:else if error}
    <p class="note error">{error} <button class="retry" onclick={reload}>Retry</button></p>
  {:else if items.length === 0}
    <p class="note">Nothing here yet.</p>
  {:else}
    <ul class="grid">
      {#each items as it (it.id)}
        <li>
          <div class="cover">
            {#if cover(it)}
              <img src={cover(it)} alt="" loading="lazy" />
            {:else}
              <div class="placeholder">{title(it)}</div>
            {/if}
            <span class="badge" style:background={STATUS_COLOR[it.status]}>{statusLabel(it.status, it.media.type)}</span>
          </div>
          <p class="t">{title(it)}</p>
          <p class="s">{creatorLine(it.media)}</p>
        </li>
      {/each}
    </ul>
    <div bind:this={sentinel} class="sentinel">{loadingMore ? 'Loading…' : ''}</div>
  {/if}
</div>

<style>
  .page {
    padding-bottom: calc(var(--safe-bottom) + 16px);
  }
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--bg);
    padding: calc(var(--safe-top) + 12px) 16px 8px;
  }
  .top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }
  h1 {
    margin: 0;
    font-size: 1.5rem;
  }
  .who {
    background: none;
    border: 0;
    color: var(--muted);
    font-size: 0.8rem;
    padding: 4px 0;
  }
  nav {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    padding: 12px 0 4px;
    scrollbar-width: none;
  }
  nav button {
    flex: none;
    border: 0;
    border-radius: 999px;
    padding: 8px 14px;
    background: var(--surface);
    color: var(--muted);
    font-size: 0.85rem;
  }
  nav button.active {
    background: var(--primary);
    color: var(--text);
  }
  .grid {
    list-style: none;
    margin: 0;
    padding: 8px 16px;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    gap: 16px 12px;
  }
  .cover {
    position: relative;
    aspect-ratio: 2 / 3;
    border-radius: 10px;
    overflow: hidden;
    background: var(--surface);
  }
  .cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .placeholder {
    height: 100%;
    padding: 8px;
    display: grid;
    place-items: center;
    text-align: center;
    font-size: 0.75rem;
    color: var(--muted);
  }
  .badge {
    position: absolute;
    left: 6px;
    bottom: 6px;
    padding: 2px 7px;
    border-radius: 999px;
    font-size: 0.65rem;
    font-weight: 600;
    color: #111;
  }
  .t {
    margin: 6px 0 0;
    font-size: 0.8rem;
    font-weight: 600;
    line-height: 1.25;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .s {
    margin: 2px 0 0;
    font-size: 0.7rem;
    color: var(--muted);
  }
  .note {
    text-align: center;
    color: var(--muted);
    padding: 48px 16px;
  }
  .error {
    color: var(--danger);
  }
  .retry {
    margin-left: 8px;
    border: 0;
    border-radius: 8px;
    padding: 6px 12px;
    background: var(--surface-2);
  }
  .sentinel {
    height: 40px;
    text-align: center;
    color: var(--muted);
    font-size: 0.8rem;
  }
</style>
