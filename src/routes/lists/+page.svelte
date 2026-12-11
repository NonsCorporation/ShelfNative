<script lang="ts">
  import { goto } from '$app/navigation';
  import { api } from '$lib/api';
  import { t } from '$lib/i18n.svelte';
  import PageHeader from '$lib/PageHeader.svelte';

  // Curated lists (GET /api/lists = mine; /api/lists/official and
  // /api/lists/discover = browse), as on the web client's Lists screen.
  interface ListCard {
    id: number;
    uuid: string;
    title: string;
    description?: string;
    count: number;
    official?: boolean;
    cover_urls?: string[];
  }
  type Tab = 'mine' | 'official' | 'discover';

  let tab = $state<Tab>('mine');
  let lists = $state<ListCard[]>([]);
  let loading = $state(true);
  let creating = $state(false);
  let title = $state('');
  let description = $state('');
  let saving = $state(false);
  let error = $state('');

  const PATH: Record<Tab, string> = { mine: '/api/lists', official: '/api/lists/official', discover: '/api/lists/discover?limit=40' };

  let generation = 0;
  async function load(which: Tab) {
    const gen = ++generation;
    loading = true;
    const res = await api.get<{ lists?: ListCard[] }>(PATH[which]);
    if (gen !== generation) return;
    lists = res.ok ? (res.body.lists ?? []) : [];
    loading = false;
  }

  $effect(() => {
    void load(tab);
  });

  async function create() {
    const name = title.trim();
    if (!name || saving) return;
    saving = true;
    error = '';
    const res = await api.post<{ list?: ListCard; error?: string }>('/api/lists', { title: name, description: description.trim() || undefined });
    saving = false;
    if (res.ok && res.body.list) {
      creating = false;
      title = description = '';
      await goto(`/list/${res.body.list.uuid}`);
    } else {
      error = res.body.error ?? 'Could not create the list';
    }
  }

  const TABS: { v: Tab; label: string }[] = [
    { v: 'mine', label: 'Mine' },
    { v: 'official', label: 'Official' },
    { v: 'discover', label: t('discover') },
  ];
</script>

<div class="page">
  <PageHeader title={t('lists')}>
    <button class="add" onclick={() => (creating = true)} aria-label="New list">＋</button>
  </PageHeader>

  <div class="seg">
    {#each TABS as x (x.v)}
      <button class:active={tab === x.v} onclick={() => (tab = x.v)}>{x.label}</button>
    {/each}
  </div>

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if lists.length === 0}
    <p class="note">{tab === 'mine' ? 'You have no lists yet. Tap ＋ to start one.' : t('noResults')}</p>
  {:else}
    <ul>
      {#each lists as l (l.id)}
        <li>
          <a href={`/list/${l.uuid}`}>
            <div class="collage">
              {#each (l.cover_urls ?? []).slice(0, 3) as c (c)}<img src={c} alt="" loading="lazy" />{/each}
            </div>
            <div class="text">
              <p class="t">{l.title}</p>
              {#if l.description}<p class="d">{l.description}</p>{/if}
              <p class="c">{l.count} {l.count === 1 ? 'title' : 'titles'}</p>
            </div>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if creating}
  <div class="overlay" role="presentation" onclick={() => (creating = false)}>
    <div class="sheet" role="dialog" aria-modal="true" tabindex="-1" onclick={(e) => e.stopPropagation()} onkeydown={() => {}}>
      <p class="sheet-title">New list</p>
      <input bind:value={title} placeholder="Title" maxlength="120" />
      <textarea bind:value={description} placeholder="Description (optional)" rows="3"></textarea>
      {#if error}<p class="err">{error}</p>{/if}
      <div class="actions">
        <button onclick={() => (creating = false)}>{t('cancel')}</button>
        <button class="primary" disabled={!title.trim() || saving} onclick={create}>{t('save')}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .add {
    padding: 4px 12px;
    border: 0;
    background: none;
    color: var(--primary);
    font-size: 1.5rem;
    line-height: 1;
  }
  .seg {
    display: flex;
    margin: 12px 16px;
    padding: 2px;
    border: 1px solid var(--border-subtle);
    border-radius: 12px;
    background: var(--surface);
  }
  .seg button {
    flex: 1;
    padding: 7px 4px;
    border: 0;
    border-radius: 10px;
    background: none;
    color: var(--text-muted);
    font-size: 0.8rem;
    font-weight: 500;
  }
  .seg button.active {
    background: var(--surface-active);
    color: var(--text);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0 16px;
    display: grid;
    gap: 10px;
  }
  a {
    display: flex;
    gap: 12px;
    padding: 10px;
    border: 1px solid var(--border-subtle);
    border-radius: 14px;
    background: var(--surface);
    color: inherit;
    text-decoration: none;
  }
  .collage {
    flex: none;
    display: flex;
    width: 96px;
    height: 72px;
    overflow: hidden;
    border-radius: 8px;
    background: var(--container-2);
  }
  .collage img {
    flex: 1;
    min-width: 0;
    height: 100%;
    object-fit: cover;
  }
  .text {
    min-width: 0;
  }
  .t {
    margin: 0;
    font-weight: 600;
    font-size: 0.95rem;
  }
  .d {
    margin: 2px 0 0;
    font-size: 0.8rem;
    color: var(--text-muted);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .c {
    margin: 4px 0 0;
    font-size: 0.72rem;
    color: var(--text-muted);
  }
  .note {
    padding: 48px 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.875rem;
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
    display: grid;
    gap: 10px;
    padding: 20px 20px calc(var(--safe-bottom) + 20px);
    border-radius: 20px 20px 0 0;
    border-top: 1px solid var(--border);
    background: var(--container);
  }
  .sheet-title {
    margin: 0;
    font-weight: 600;
    font-size: 1.05rem;
  }
  input,
  textarea {
    width: 100%;
    padding: 11px 12px;
    border-radius: 12px;
    border: 1px solid var(--border-subtle);
    background: var(--input);
    font-size: 0.9rem;
    resize: none;
  }
  .err {
    margin: 0;
    color: var(--danger);
    font-size: 0.8rem;
  }
  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .actions button {
    padding: 12px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    font-weight: 500;
  }
  .actions .primary {
    border-color: transparent;
    background: var(--primary);
  }
  .actions button:disabled {
    opacity: 0.5;
  }
</style>
