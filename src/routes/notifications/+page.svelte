<script lang="ts">
  import { goto } from '$app/navigation';
  import { api } from '$lib/api';
  import { t } from '$lib/i18n.svelte';
  import { secsAgo } from '$lib/time';
  import Avatar from '$lib/Avatar.svelte';
  import PageHeader from '$lib/PageHeader.svelte';

  type NType =
    | 'comment'
    | 'reply'
    | 'like'
    | 'suggestion_approved'
    | 'suggestion_rejected'
    | 'friend_request'
    | 'friend_accepted'
    | 'follow';

  interface Notification {
    id: number;
    type: NType;
    post_id?: number;
    read_at?: number;
    created_at: number;
    actor?: { id: number; username: string; name: string; avatar_url?: string };
    comment?: { body: string };
    post?: { uuid?: string; media_title: string; media_uuid?: string; kind: string };
  }

  const PAGE = 30;
  const VERB: Record<string, string> = {
    shelved: 'shelved',
    started: 'started reading',
    finished: 'finished',
    rated: 'rated',
    reviewed: 'reviewed',
    progress: 'updated progress on',
    dnf: 'did not finish',
  };

  let items = $state<Notification[]>([]);
  let total = $state(0);
  let loading = $state(true);
  let loadingMore = $state(false);
  let error = $state(false);

  async function fetchPage(offset: number) {
    const res = await api.get<{ items?: Notification[]; total?: number }>(`/api/notifications?limit=${PAGE}&offset=${offset}`);
    if (!res.ok) throw new Error('notifications');
    return { items: res.body.items ?? [], total: res.body.total ?? 0 };
  }

  async function load() {
    loading = true;
    error = false;
    try {
      const p = await fetchPage(0);
      items = p.items;
      total = p.total;
    } catch {
      error = true;
    } finally {
      loading = false;
    }
  }

  async function more() {
    if (loadingMore) return;
    loadingMore = true;
    try {
      const p = await fetchPage(items.length);
      items = [...items, ...p.items];
      total = p.total;
    } finally {
      loadingMore = false;
    }
  }

  async function readAll() {
    await api.put('/api/notifications/read-all');
    const now = Math.floor(Date.now() / 1000);
    items = items.map((n) => ({ ...n, read_at: n.read_at ?? now }));
  }

  function label(n: Notification): string {
    const what = VERB[n.post?.kind ?? ''] ?? 'activity';
    switch (n.type) {
      case 'comment':
        return `commented on your ${what}`;
      case 'reply':
        return 'replied to your comment';
      case 'like':
        return `liked your ${what}`;
      case 'friend_request':
        return 'sent you a friend request';
      case 'friend_accepted':
        return 'accepted your friend request';
      case 'follow':
        return 'started following you';
      case 'suggestion_approved':
        return 'Your catalog edit was approved';
      case 'suggestion_rejected':
        return 'Your catalog edit was rejected';
    }
  }

  async function open(n: Notification) {
    if (n.read_at == null) {
      n.read_at = Math.floor(Date.now() / 1000);
      items = [...items];
      void api.put(`/api/notifications/${n.id}/read`);
    }
    if (n.post_id) await goto(`/post/${n.post?.uuid || n.post_id}`);
    else if (n.post?.media_uuid) await goto(`/m/${n.post.media_uuid}`);
    else if (n.actor?.username) await goto(`/u/${n.actor.username}`);
  }

  $effect(() => {
    void load();
  });

  const unread = $derived(items.some((n) => n.read_at == null));
</script>

<div class="page">
  <PageHeader title={t('notifications')}>
    {#if unread}<button class="action" onclick={readAll}>Mark all read</button>{/if}
  </PageHeader>

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if error}
    <p class="note err">Could not reach the server. <button class="retry" onclick={load}>↻</button></p>
  {:else if items.length === 0}
    <p class="note">No notifications yet.</p>
  {:else}
    <ul>
      {#each items as n (n.id)}
        <li>
          <button class="row" class:unread={n.read_at == null} onclick={() => open(n)}>
            <Avatar url={n.actor?.avatar_url} name={n.actor?.name || n.actor?.username} size={40} />
            <span class="body">
              <span class="line">
                {#if n.actor}<b>{n.actor.name || n.actor.username}</b>{/if}
                {label(n)}
                {#if n.post?.media_title}<b>{n.post.media_title}</b>{/if}
              </span>
              {#if n.comment?.body}<span class="quote">{n.comment.body}</span>{/if}
              <span class="when">{secsAgo(n.created_at)}</span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
    {#if items.length < total}
      <div class="more"><button onclick={more} disabled={loadingMore}>{loadingMore ? t('loading') : t('loadMore')}</button></div>
    {/if}
  {/if}
</div>

<style>
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .row {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    width: 100%;
    padding: 12px 16px;
    border: 0;
    border-bottom: 1px solid var(--border-subtle);
    background: none;
    text-align: left;
  }
  .row.unread {
    background: var(--surface);
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  .line {
    font-size: 0.875rem;
    line-height: 1.35;
  }
  .line b {
    font-weight: 600;
  }
  .quote {
    font-size: 0.8rem;
    color: var(--text-muted);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .when {
    font-size: 0.72rem;
    color: var(--text-muted);
  }
  .action {
    padding: 6px 10px;
    border: 0;
    background: none;
    color: var(--primary);
    font-size: 0.8rem;
    font-weight: 500;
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
  .more {
    display: grid;
    place-items: center;
    padding: 16px;
  }
  .more button {
    padding: 10px 18px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    font-weight: 500;
  }
</style>
