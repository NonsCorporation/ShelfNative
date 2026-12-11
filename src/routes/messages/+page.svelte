<script lang="ts">
  import { api } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { t } from '$lib/i18n.svelte';
  import { chatIdentity, type Chat } from '$lib/chat';
  import { secsAgo } from '$lib/time';
  import Avatar from '$lib/Avatar.svelte';
  import PageHeader from '$lib/PageHeader.svelte';

  let chats = $state<Chat[]>([]);
  let loading = $state(true);
  let error = $state(false);

  async function load() {
    const res = await api.get<{ chats?: Chat[] }>('/api/chats?limit=100');
    if (res.ok) chats = res.body.chats ?? [];
    else error = true;
    loading = false;
  }

  // No push socket in the app yet, so the list refreshes while it is on screen.
  $effect(() => {
    void load();
    const timer = setInterval(load, 8000);
    return () => clearInterval(timer);
  });

  const preview = (c: Chat) => (c.last_message ? (c.last_message.deleted_at ? 'Message deleted' : c.last_message.content) : '');
</script>

<div class="page">
  <PageHeader title="Messages" />

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if error}
    <p class="note err">Could not reach the server.</p>
  {:else if chats.length === 0}
    <p class="note">No conversations yet. Open a profile to message someone.</p>
  {:else}
    <ul>
      {#each chats as c (c.id)}
        {@const who = chatIdentity(c, auth.user?.id)}
        <li>
          <a href={`/messages/${c.uuid || c.id}`}>
            <Avatar url={who.avatar} name={who.name} size={48} />
            <span class="text">
              <span class="row">
                <b>{who.name}</b>
                {#if c.last_message}<i>{secsAgo(c.last_message.created_at)}</i>{/if}
              </span>
              <span class="row">
                <span class="prev" class:unread={c.unread_count > 0}>{preview(c)}</span>
                {#if c.unread_count > 0}<em>{c.unread_count}</em>{/if}
              </span>
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  a {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 16px;
    border-bottom: 1px solid var(--border-subtle);
    color: inherit;
    text-decoration: none;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  b {
    font-size: 0.95rem;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  i {
    flex: none;
    font-style: normal;
    font-size: 0.72rem;
    color: var(--text-muted);
  }
  .prev {
    font-size: 0.82rem;
    color: var(--text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .prev.unread {
    color: var(--text);
    font-weight: 500;
  }
  em {
    flex: none;
    min-width: 20px;
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--primary);
    text-align: center;
    font-style: normal;
    font-size: 0.72rem;
    font-weight: 600;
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
</style>
