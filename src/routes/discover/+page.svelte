<script lang="ts">
  import { api } from '$lib/api';
  import { t } from '$lib/i18n.svelte';
  import MediaGrid from '$lib/MediaGrid.svelte';
  import type { Media, MediaType } from '$lib/media';

  // Browse the community catalog: most-shelved titles per type, as on the web
  // client's Discover (GET /api/media?sort=popular).
  let type = $state<MediaType | 'all'>('all');
  let items = $state<Media[]>([]);
  let loading = $state(true);
  let error = $state(false);

  let generation = 0;
  async function load(kind: MediaType | 'all') {
    const gen = ++generation;
    loading = true;
    error = false;
    const p = new URLSearchParams({ sort: 'popular', limit: '60' });
    if (kind !== 'all') p.set('type', kind);
    const res = await api.get<{ items?: Media[] }>(`/api/media?${p}`);
    if (gen !== generation) return;
    if (res.ok) items = res.body.items ?? [];
    else error = true;
    loading = false;
  }

  $effect(() => {
    void load(type);
  });

  const typeLabel = (v: MediaType | 'all') =>
    v === 'all' ? t('all') : v === 'book' ? t('books') : v === 'movie' ? t('movies') : t('seriesPlural');
</script>

<div class="page">
  <header>
    <h1>{t('discover')}</h1>
    <p class="sub">{t('popularNow')}</p>
    <div class="seg">
      {#each ['all', 'book', 'movie', 'series'] as const as v (v)}
        <button class:active={type === v} onclick={() => (type = v)}>{typeLabel(v)}</button>
      {/each}
    </div>
  </header>

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if error}
    <p class="note err">Could not reach the server. <button onclick={() => load(type)}>↻</button></p>
  {:else}
    <MediaGrid {items} />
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
    margin: 0;
    font-size: 1.5rem;
    letter-spacing: -0.01em;
  }
  .sub {
    margin: 2px 0 0;
    font-size: 0.8rem;
    color: var(--text-muted);
  }
  .seg {
    display: flex;
    margin-top: 12px;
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
  .err {
    color: var(--danger);
  }
  .note button {
    margin-left: 8px;
    padding: 4px 10px;
    border: 0;
    border-radius: 8px;
    background: var(--container-2);
  }
</style>
