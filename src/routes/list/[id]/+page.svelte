<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { api } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { t } from '$lib/i18n.svelte';
  import Avatar from '$lib/Avatar.svelte';
  import PageHeader from '$lib/PageHeader.svelte';
  import { mediaHref, creatorLine, type Media } from '$lib/media';

  interface Item {
    media_id: number;
    description?: string;
    media?: Media;
  }
  interface ListDetail {
    id: number;
    uuid: string;
    user_id: number;
    title: string;
    description?: string;
    count: number;
    official?: boolean;
    owner_username?: string;
    owner_name?: string;
    owner_avatar_url?: string;
    items: Item[];
  }

  let list = $state<ListDetail | null>(null);
  let loading = $state(true);
  let missing = $state(false);
  let confirmingDelete = $state(false);

  const owner = $derived(!!list && list.user_id === auth.user?.id);

  async function load(ref: string) {
    loading = true;
    const res = await api.get<{ list?: ListDetail }>(`/api/lists/${ref}`);
    if (res.ok && res.body.list) list = { ...res.body.list, items: res.body.list.items ?? [] };
    else missing = true;
    loading = false;
  }

  $effect(() => {
    const ref = page.params.id;
    if (ref) void load(ref);
  });

  async function removeItem(mediaId: number) {
    if (!list) return;
    const prev = list;
    list = { ...list, items: list.items.filter((i) => i.media_id !== mediaId), count: list.count - 1 };
    const res = await api.del(`/api/lists/${list.id}/items/${mediaId}`);
    if (!res.ok) list = prev;
  }

  async function removeList() {
    if (!list) return;
    const res = await api.del(`/api/lists/${list.id}`);
    if (res.ok) await goto('/lists', { replaceState: true });
  }
</script>

<div class="page">
  <PageHeader title={list?.title ?? ''} />

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if missing || !list}
    <p class="note">{t('noResults')}</p>
  {:else}
    <section class="head">
      <h1>{list.title}</h1>
      {#if list.description}<p class="desc">{list.description}</p>{/if}
      {#if list.owner_username && !list.official}
        <a class="by" href={`/u/${list.owner_username}`}>
          <Avatar url={list.owner_avatar_url} name={list.owner_name || list.owner_username} size={24} />
          <span>{list.owner_name || list.owner_username}</span>
        </a>
      {/if}
      <p class="count">{list.count} {list.count === 1 ? 'title' : 'titles'}</p>
    </section>

    <ol>
      {#each list.items as it, i (it.media_id)}
        {#if it.media}
          <li>
            <span class="n">{i + 1}</span>
            <a class="entry" href={mediaHref(it.media)}>
              <div class="cover">
                {#if it.media.cover_url}<img src={it.media.cover_url} alt="" loading="lazy" />{/if}
              </div>
              <div class="text">
                <p class="t">{it.media.title}</p>
                <p class="s">{creatorLine(it.media)}</p>
                {#if it.description}<p class="note-text">{it.description}</p>{/if}
              </div>
            </a>
            {#if owner}
              <button class="x" onclick={() => removeItem(it.media_id)} aria-label={t('delete')}>✕</button>
            {/if}
          </li>
        {/if}
      {/each}
    </ol>

    {#if owner}
      <section class="danger-zone">
        {#if confirmingDelete}
          <div class="actions">
            <button onclick={() => (confirmingDelete = false)}>{t('cancel')}</button>
            <button class="danger" onclick={removeList}>{t('delete')}</button>
          </div>
        {:else}
          <button class="danger wide" onclick={() => (confirmingDelete = true)}>{t('delete')}</button>
        {/if}
      </section>
    {/if}
  {/if}
</div>

<style>
  .note {
    padding: 80px 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.875rem;
  }
  .head {
    padding: 16px;
  }
  h1 {
    margin: 0;
    font-size: 1.35rem;
    line-height: 1.2;
  }
  .desc {
    margin: 8px 0 0;
    font-size: 0.9rem;
    line-height: 1.45;
    color: var(--text-muted);
    white-space: pre-line;
  }
  .by {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-top: 12px;
    color: inherit;
    text-decoration: none;
    font-size: 0.85rem;
  }
  .count {
    margin: 10px 0 0;
    font-size: 0.75rem;
    color: var(--text-muted);
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0 16px;
    display: grid;
    gap: 10px;
  }
  li {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }
  .n {
    width: 22px;
    padding-top: 6px;
    text-align: right;
    font-size: 0.8rem;
    color: var(--text-muted);
  }
  .entry {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 12px;
    color: inherit;
    text-decoration: none;
  }
  .cover {
    flex: none;
    width: 56px;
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
  .t {
    margin: 2px 0 0;
    font-weight: 600;
    font-size: 0.92rem;
  }
  .s {
    margin: 2px 0 0;
    font-size: 0.75rem;
    color: var(--text-muted);
  }
  .note-text {
    margin: 6px 0 0;
    font-size: 0.82rem;
    line-height: 1.4;
    white-space: pre-line;
  }
  .x {
    padding: 6px 8px;
    border: 0;
    background: none;
    color: var(--text-muted);
  }
  .danger-zone {
    padding: 24px 16px 8px;
  }
  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .danger-zone button {
    padding: 12px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    font-weight: 500;
  }
  .danger-zone .danger {
    border-color: transparent;
    background: color-mix(in srgb, var(--danger) 18%, transparent);
    color: var(--danger);
  }
  .wide {
    width: 100%;
  }
</style>
