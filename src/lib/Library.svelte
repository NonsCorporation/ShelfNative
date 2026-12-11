<script lang="ts">
  import { api } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { t } from '$lib/i18n.svelte';
  import {
    creatorLine,
    shelfTabLabel,
    statusLabel,
    STATUS_COLOR,
    STATUS_ORDER,
    type MediaType,
    type ShelfItem,
    type ShelfStatus,
  } from '$lib/media';

  // The signed-in user's library, filtered/sorted/paginated server-side by
  // GET /api/shelf exactly like the web client's Library screen.
  const PAGE_SIZE = 24;

  type Sort = 'activity' | 'added' | 'rating' | 'title' | 'year' | 'finished';
  const SORTS: { value: Sort; label: () => string }[] = [
    { value: 'activity', label: () => t('sortActivity') },
    { value: 'added', label: () => t('sortAdded') },
    { value: 'rating', label: () => t('sortRating') },
    { value: 'title', label: () => t('sortTitle') },
    { value: 'year', label: () => t('sortYear') },
    { value: 'finished', label: () => t('sortDateEnd') },
  ];

  let status = $state<ShelfStatus | 'all'>('all');
  let type = $state<MediaType | 'all'>('all');
  let sort = $state<Sort>('activity');
  let query = $state('');
  let q = $state(''); // `query`, debounced

  let items = $state<ShelfItem[]>([]);
  let total = $state(0);
  let loading = $state(true);
  let loadingMore = $state(false);
  let error = $state(false);
  let sentinel = $state<HTMLElement>();
  let menuOpen = $state(false);
  let confirmingLogout = $state(false);

  // Bumped on every refetch so a slow response for outdated filters is dropped.
  let generation = 0;

  $effect(() => {
    const value = query.trim();
    const timer = setTimeout(() => (q = value), 300);
    return () => clearTimeout(timer);
  });

  async function fetchPage(offset: number): Promise<{ items: ShelfItem[]; total: number } | null> {
    const params = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String(offset),
      sort,
      dir: sort === 'title' ? 'asc' : 'desc',
    });
    if (status !== 'all') params.set('status', status);
    if (type !== 'all') params.set('type', type);
    if (q) params.set('q', q);
    const res = await api.get<{ items?: ShelfItem[]; total?: number }>(`/api/shelf?${params}`);
    if (!res.ok) return null;
    return { items: res.body.items ?? [], total: res.body.total ?? 0 };
  }

  async function reload() {
    const gen = ++generation;
    loading = true;
    error = false;
    try {
      const page = await fetchPage(0);
      if (gen !== generation) return;
      if (!page) throw new Error('shelf request failed');
      items = page.items;
      total = page.total;
    } catch {
      if (gen === generation) error = true;
    } finally {
      if (gen === generation) loading = false;
    }
  }

  async function loadMore() {
    if (loading || loadingMore || error || items.length >= total) return;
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

  // Refetch from the top whenever a filter, the sort or the search text changes.
  $effect(() => {
    void [status, type, sort, q];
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

  const cover = (it: ShelfItem) => it.edition?.cover_url || it.media.cover_url;
  const title = (it: ShelfItem) => it.edition?.title || it.media.title;
  const displayName = $derived(auth.user?.name || auth.user?.username || '');
  const initial = $derived((displayName || '?').charAt(0).toUpperCase());
  const typeLabel = (v: MediaType | 'all') =>
    v === 'all' ? t('all') : v === 'book' ? t('books') : v === 'movie' ? t('movies') : t('seriesPlural');
</script>

<div class="page">
  <header>
    <div class="top">
      <div>
        <h1>{t('library')}</h1>
        <p class="sub">{t('librarySubtitle')}</p>
      </div>
      <button class="avatar" onclick={() => (menuOpen = true)} aria-label={displayName}>
        {#if auth.user?.avatar_url}
          <img src={auth.user.avatar_url} alt="" />
        {:else}
          {initial}
        {/if}
      </button>
    </div>

    <input class="search" type="search" bind:value={query} placeholder={t('searchLibrary')} enterkeyhint="search" />

    <nav class="chips" aria-label="Shelf">
      <button class:active={status === 'all'} onclick={() => (status = 'all')}>{t('allItems')}</button>
      {#each STATUS_ORDER as s (s)}
        <button class:active={status === s} onclick={() => (status = s)}>
          <i style:background={STATUS_COLOR[s]}></i>{shelfTabLabel(s)}
        </button>
      {/each}
    </nav>

    <div class="row">
      <div class="seg">
        {#each ['all', 'book', 'movie', 'series'] as const as v (v)}
          <button class:active={type === v} onclick={() => (type = v)}>{typeLabel(v)}</button>
        {/each}
      </div>
      <select bind:value={sort} aria-label={t('sortBy')}>
        {#each SORTS as s (s.value)}
          <option value={s.value}>{s.label()}</option>
        {/each}
      </select>
    </div>
  </header>

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if error}
    <p class="note err">Could not reach the server. <button class="retry" onclick={reload}>↻</button></p>
  {:else if items.length === 0}
    <div class="note">
      <p class="big">{t('noResults')}</p>
      <p>{t('noResultsHint')}</p>
    </div>
  {:else}
    <ul class="grid">
      {#each items as it (it.media_id)}
        <li>
          <div class="cover">
            {#if cover(it)}
              <img src={cover(it)} alt="" loading="lazy" />
            {:else}
              <div class="placeholder">{title(it)}</div>
            {/if}
            <span class="badge" style:background={STATUS_COLOR[it.status]}>{statusLabel(it.media.type, it.status)}</span>
          </div>
          <p class="t">{title(it)}</p>
          <p class="s">{creatorLine(it.media)}</p>
        </li>
      {/each}
    </ul>
    <div bind:this={sentinel} class="sentinel">{loadingMore ? t('loading') : ''}</div>
  {/if}
</div>

{#if menuOpen}
  <div class="overlay" role="presentation" onclick={() => { menuOpen = false; confirmingLogout = false; }}>
    <div class="sheet" role="dialog" aria-modal="true" tabindex="-1" onclick={(e) => e.stopPropagation()} onkeydown={() => {}}>
      <p class="who">{displayName}</p>
      {#if auth.user?.username}<p class="handle">@{auth.user.username}</p>{/if}

      {#if confirmingLogout}
        <p class="confirm-title">{t('logoutConfirmTitle')}</p>
        <p class="confirm-text">{t('logoutConfirmText')}</p>
        <div class="actions">
          <button onclick={() => (confirmingLogout = false)}>{t('cancel')}</button>
          <button class="danger" onclick={() => auth.logout()}>{t('logout')}</button>
        </div>
      {:else}
        <button class="danger wide" onclick={() => (confirmingLogout = true)}>{t('logout')}</button>
      {/if}
    </div>
  </div>
{/if}

<style>
  .page {
    padding-bottom: calc(var(--safe-bottom) + 16px);
  }
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: calc(var(--safe-top) + 12px) 16px 8px;
    background: var(--bg);
  }
  .top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  h1 {
    margin: 0;
    font-size: 1.5rem;
    letter-spacing: -0.01em;
  }
  .sub {
    margin: 2px 0 0;
    font-size: 0.8rem;
    color: var(--text-muted);
  }
  .avatar {
    flex: none;
    width: 36px;
    height: 36px;
    padding: 0;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: 50%;
    background: var(--container-2);
    font-weight: 600;
  }
  .avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .search {
    width: 100%;
    margin-top: 12px;
    height: 40px;
    padding: 0 12px;
    border-radius: 12px;
    border: 1px solid var(--border-subtle);
    background: var(--input);
    font-size: 0.875rem;
  }
  .search::placeholder {
    color: var(--placeholder);
  }
  .search:focus {
    box-shadow: 0 0 0 2px var(--primary-ring);
  }
  .chips {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    padding: 12px 0 4px;
    scrollbar-width: none;
  }
  .chips button {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 12px;
    border: 1px solid var(--border-subtle);
    border-radius: 999px;
    background: var(--surface);
    color: var(--text-muted);
    font-size: 0.8rem;
  }
  .chips button.active {
    background: var(--surface-active);
    border-color: var(--border);
    color: var(--text);
  }
  .chips i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 8px;
  }
  .seg {
    display: flex;
    padding: 2px;
    border: 1px solid var(--border-subtle);
    border-radius: 12px;
    background: var(--surface);
  }
  .seg button {
    padding: 5px 9px;
    border: 0;
    border-radius: 10px;
    background: none;
    color: var(--text-muted);
    font-size: 0.75rem;
    font-weight: 500;
  }
  .seg button.active {
    background: var(--surface-active);
    color: var(--text);
  }
  select {
    max-width: 46%;
    height: 34px;
    padding: 0 8px;
    border: 1px solid var(--border-subtle);
    border-radius: 12px;
    background: var(--surface);
    font-size: 0.75rem;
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
    overflow: hidden;
    border-radius: 10px;
    background: var(--container);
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
    color: var(--text-muted);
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
    color: var(--text-muted);
  }
  .note {
    padding: 48px 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.875rem;
  }
  .note p {
    margin: 4px 0;
  }
  .big {
    font-size: 1rem;
    font-weight: 500;
    color: var(--text);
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
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 10;
    display: flex;
    align-items: flex-end;
    background: var(--overlay);
  }
  .sheet {
    width: 100%;
    padding: 20px 20px calc(var(--safe-bottom) + 20px);
    border-radius: 20px 20px 0 0;
    border-top: 1px solid var(--border);
    background: var(--container);
  }
  .who {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 600;
  }
  .handle {
    margin: 2px 0 16px;
    font-size: 0.8rem;
    color: var(--text-muted);
  }
  .confirm-title {
    margin: 0;
    font-weight: 600;
  }
  .confirm-text {
    margin: 4px 0 16px;
    font-size: 0.85rem;
    color: var(--text-muted);
  }
  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .sheet button {
    padding: 11px 16px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    font-weight: 500;
  }
  .sheet .danger {
    border-color: transparent;
    background: color-mix(in srgb, var(--danger) 18%, transparent);
    color: var(--danger);
  }
  .sheet .wide {
    width: 100%;
  }
</style>
