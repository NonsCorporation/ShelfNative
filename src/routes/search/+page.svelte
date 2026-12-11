<script lang="ts">
  import { api } from '$lib/api';
  import { t } from '$lib/i18n.svelte';
  import MediaGrid from '$lib/MediaGrid.svelte';
  import type { Media, MediaType } from '$lib/media';

  // Catalog search, local first like the web client: the server's own catalog,
  // then (when nothing local matches, or on "Load more") external sources that it
  // imports on the fly.
  const BATCH = 8;

  let query = $state('');
  let q = $state('');
  let type = $state<MediaType | 'all'>('all');
  let items = $state<Media[]>([]);
  let loading = $state(false);
  let importing = $state(false);
  let page = $state(0);
  let exhausted = $state(false);

  $effect(() => {
    const value = query.trim();
    const timer = setTimeout(() => (q = value), 350);
    return () => clearTimeout(timer);
  });

  let generation = 0;
  async function run(text: string, kind: MediaType | 'all') {
    const gen = ++generation;
    page = 0;
    exhausted = false;
    if (!text) {
      items = [];
      loading = importing = false;
      return;
    }
    loading = true;
    try {
      const p = new URLSearchParams({ q: text, limit: '60' });
      if (kind !== 'all') p.set('type', kind);
      const res = await api.get<{ items?: Media[] }>(`/api/media?${p}`);
      if (gen !== generation) return;
      items = res.ok ? (res.body.items ?? []) : [];
      loading = false;
      if (items.length === 0) await fill(gen, text, kind, BATCH, false);
    } finally {
      if (gen === generation) loading = false;
    }
  }

  async function fill(gen: number, text: string, kind: MediaType | 'all', limit: number, force: boolean) {
    importing = true;
    try {
      const p = new URLSearchParams({ q: text, limit: String(limit) });
      if (kind === 'series') p.set('series', '1');
      if (force) p.set('force', '1');
      const res = await api.get<{ items?: Media[] }>(`/api/media/search-fill?${p}`);
      if (gen !== generation) return;
      const found = (res.ok ? (res.body.items ?? []) : []).filter((m) => kind === 'all' || m.type === kind);
      const known = new Set(items.map((m) => m.id));
      const fresh = found.filter((m) => !known.has(m.id));
      items = [...items, ...fresh];
      if (fresh.length === 0) exhausted = true;
    } finally {
      if (gen === generation) importing = false;
    }
  }

  async function loadMore() {
    if (importing) return;
    page += 1;
    await fill(generation, q, type, BATCH * (page + 1), true);
  }

  $effect(() => {
    void run(q, type);
  });

  const typeLabel = (v: MediaType | 'all') =>
    v === 'all' ? t('all') : v === 'book' ? t('books') : v === 'movie' ? t('movies') : t('seriesPlural');
</script>

<div class="page">
  <header>
    <h1>{t('search')}</h1>
    <input type="search" bind:value={query} placeholder={t('searchPlaceholder')} enterkeyhint="search" />
    <div class="seg">
      {#each ['all', 'book', 'movie', 'series'] as const as v (v)}
        <button class:active={type === v} onclick={() => (type = v)}>{typeLabel(v)}</button>
      {/each}
    </div>
  </header>

  {#if !q}
    <p class="note">{t('searchPrompt')}</p>
  {:else if loading}
    <p class="note">{t('loading')}</p>
  {:else}
    {#if items.length === 0 && !importing}
      <p class="note">{t('noResults')}</p>
    {:else}
      <MediaGrid {items} />
    {/if}
    {#if importing}
      <p class="note">{t('searchingExternal')}</p>
    {:else if q && !exhausted}
      <div class="more"><button onclick={loadMore}>{t('searchLoadMore')}</button></div>
    {/if}
  {/if}
</div>

<style>
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: calc(var(--safe-top) + 12px) 16px 8px;
    background: var(--bg);
  }
  h1 {
    margin: 0 0 12px;
    font-size: 1.5rem;
    letter-spacing: -0.01em;
  }
  input {
    width: 100%;
    height: 40px;
    padding: 0 12px;
    border-radius: 12px;
    border: 1px solid var(--border-subtle);
    background: var(--input);
    font-size: 0.875rem;
  }
  input::placeholder {
    color: var(--placeholder);
  }
  input:focus {
    box-shadow: 0 0 0 2px var(--primary-ring);
  }
  .seg {
    display: flex;
    margin-top: 10px;
    padding: 2px;
    border: 1px solid var(--border-subtle);
    border-radius: 12px;
    background: var(--surface);
  }
  .seg button {
    flex: 1;
    padding: 6px 4px;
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
  .note {
    padding: 40px 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.875rem;
  }
  .more {
    display: grid;
    place-items: center;
    padding: 12px 16px 24px;
  }
  .more button {
    padding: 10px 18px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    font-weight: 500;
  }
</style>
