<script lang="ts">
  import { api } from '$lib/api';
  import { t } from '$lib/i18n.svelte';
  import Avatar from '$lib/Avatar.svelte';
  import MediaGrid from '$lib/MediaGrid.svelte';
  import type { Media, MediaType } from '$lib/media';

  // Catalog search, local first like the web client: the server's own catalog,
  // then (when nothing local matches, or on "Load more") external sources that it
  // imports on the fly.
  const BATCH = 8;

  let query = $state('');
  let q = $state('');
  type Tab = MediaType | 'all' | 'people' | 'users';
  interface PersonHit {
    uuid: string;
    name: string;
    photo_url?: string;
    credit_count?: number;
  }
  interface UserHit {
    id: number;
    username: string;
    name?: string;
    avatar_url?: string;
  }

  let tab = $state<Tab>('all');
  const type = $derived<MediaType | 'all'>(tab === 'people' || tab === 'users' ? 'all' : tab);
  let people = $state<PersonHit[]>([]);
  let users = $state<UserHit[]>([]);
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
  async function run(text: string, which: Tab) {
    const gen = ++generation;
    page = 0;
    exhausted = false;
    if (!text) {
      items = [];
      people = [];
      users = [];
      loading = importing = false;
      return;
    }
    loading = true;
    if (which === 'people') {
      const res = await api.get<{ items?: PersonHit[] }>(`/api/people/search?q=${encodeURIComponent(text)}&limit=30`);
      if (gen === generation) {
        people = res.ok ? (res.body.items ?? []) : [];
        loading = false;
      }
      return;
    }
    if (which === 'users') {
      const res = await api.get<{ users?: UserHit[] }>(`/api/search/users?q=${encodeURIComponent(text)}&limit=30`);
      if (gen === generation) {
        users = res.ok ? (res.body.users ?? []) : [];
        loading = false;
      }
      return;
    }
    const kind: MediaType | 'all' = which;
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
    void run(q, tab);
  });

  const TABS: Tab[] = ['all', 'book', 'movie', 'series', 'people', 'users'];
  const tabLabel = (v: Tab) =>
    v === 'all'
      ? t('all')
      : v === 'book'
        ? t('books')
        : v === 'movie'
          ? t('movies')
          : v === 'series'
            ? t('seriesPlural')
            : v === 'people'
              ? t('people')
              : 'Users';
</script>

<div class="page">
  <header>
    <h1>{t('search')}</h1>
    <input type="search" bind:value={query} placeholder={t('searchPlaceholder')} enterkeyhint="search" />
    <div class="seg">
      {#each TABS as v (v)}
        <button class:active={tab === v} onclick={() => (tab = v)}>{tabLabel(v)}</button>
      {/each}
    </div>
  </header>

  {#if !q}
    <p class="note">{t('searchPrompt')}</p>
  {:else if loading}
    <p class="note">{t('loading')}</p>
  {:else if tab === 'people'}
    {#if people.length === 0}
      <p class="note">{t('noResults')}</p>
    {:else}
      <ul class="hits">
        {#each people as p (p.uuid)}
          <li>
            <a href={`/p/${p.uuid}`}>
              <Avatar url={p.photo_url} name={p.name} size={44} />
              <span class="names"><b>{p.name}</b>{#if p.credit_count}<i>{p.credit_count} titles</i>{/if}</span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  {:else if tab === 'users'}
    {#if users.length === 0}
      <p class="note">{t('noResults')}</p>
    {:else}
      <ul class="hits">
        {#each users as u (u.id)}
          <li>
            <a href={`/u/${u.username}`}>
              <Avatar url={u.avatar_url} name={u.name || u.username} size={44} />
              <span class="names"><b>{u.name || u.username}</b><i>@{u.username}</i></span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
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
    overflow-x: auto;
    scrollbar-width: none;
    margin-top: 10px;
    padding: 2px;
    border: 1px solid var(--border-subtle);
    border-radius: 12px;
    background: var(--surface);
  }
  .seg button {
    flex: 1 0 auto;
    padding: 6px 10px;
    border: 0;
    border-radius: 10px;
    background: none;
    color: var(--text-muted);
    font-size: 0.68rem;
    font-weight: 500;
  }
  .seg button.active {
    background: var(--surface-active);
    color: var(--text);
  }
  .hits {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .hits a {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 16px;
    border-bottom: 1px solid var(--border-subtle);
    color: inherit;
    text-decoration: none;
  }
  .names {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .names b {
    font-size: 0.95rem;
    font-weight: 600;
  }
  .names i {
    font-style: normal;
    font-size: 0.78rem;
    color: var(--text-muted);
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
