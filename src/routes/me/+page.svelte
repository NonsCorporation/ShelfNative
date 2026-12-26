<script lang="ts">
  import { api } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { t } from '$lib/i18n.svelte';
  import Avatar from '$lib/Avatar.svelte';
  import UpdateSection from '$lib/updates/UpdateSection.svelte';

  let confirming = $state(false);
  let unread = $state(0);
  let chatUnread = $state(0);

  $effect(() => {
    void api.get<{ count?: number }>('/api/notifications/unread-count').then((r) => {
      if (r.ok) unread = r.body.count ?? 0;
    });
  });

  $effect(() => {
    void api.get<{ count?: number }>('/api/chat-unread').then((r) => {
      if (r.ok) chatUnread = r.body.count ?? 0;
    });
  });

  // Sections of the app beyond the four tabs (the web client's menu).
  const LINKS = $derived([
    { href: `/u/${auth.user?.username}`, label: t('viewProfile'), badge: 0 },
    { href: '/notifications', label: t('notifications'), badge: unread },
    { href: '/settings', label: t('edit') + ' ' + t('profile').toLowerCase(), badge: 0 },
    { href: '/statistics', label: t('statistics'), badge: 0 },
    { href: '/lists', label: t('lists'), badge: 0 },
    { href: '/friends', label: 'Friends', badge: 0 },
    { href: '/messages', label: 'Messages', badge: chatUnread },
  ]);
  const name = $derived(auth.user?.name || auth.user?.username || '');
</script>

<div class="page">
  <header>
    <Avatar url={auth.user?.avatar_url} {name} size={88} />
    <h1>{name}</h1>
    {#if auth.user?.username}<p class="handle">@{auth.user.username}</p>{/if}
  </header>

  <nav>
    {#each LINKS as l (l.href)}
      <a href={l.href}>
        <span>{l.label}</span>
        {#if l.badge}<b>{l.badge}</b>{/if}
        <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </a>
    {/each}
  </nav>

  <UpdateSection />

  <section>
    {#if confirming}
      <p class="title">{t('logoutConfirmTitle')}</p>
      <p class="text">{t('logoutConfirmText')}</p>
      <div class="actions">
        <button onclick={() => (confirming = false)}>{t('cancel')}</button>
        <button class="danger" onclick={() => auth.logout()}>{t('logout')}</button>
      </div>
    {:else}
      <button class="danger wide" onclick={() => (confirming = true)}>{t('logout')}</button>
    {/if}
  </section>
</div>

<style>
  header {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: calc(var(--safe-top) + 32px) 16px 16px;
  }
  nav {
    margin: 8px 16px 0;
    border: 1px solid var(--border-subtle);
    border-radius: 14px;
    background: var(--surface);
    overflow: hidden;
  }
  nav a {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 16px;
    border-bottom: 1px solid var(--border-subtle);
    color: inherit;
    text-decoration: none;
    font-size: 0.95rem;
  }
  nav a:last-child {
    border-bottom: 0;
  }
  nav span {
    flex: 1;
  }
  nav b {
    min-width: 22px;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--primary);
    text-align: center;
    font-size: 0.72rem;
  }
  nav svg {
    width: 18px;
    height: 18px;
    color: var(--text-muted);
  }
  h1 {
    margin: 12px 0 0;
    font-size: 1.3rem;
  }
  .handle {
    margin: 2px 0 0;
    color: var(--text-muted);
    font-size: 0.85rem;
  }
  section {
    padding: 16px;
  }
  .title {
    margin: 0;
    font-weight: 600;
  }
  .text {
    margin: 4px 0 16px;
    font-size: 0.85rem;
    color: var(--text-muted);
  }
  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  button {
    padding: 12px 16px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    font-weight: 500;
  }
  .danger {
    border-color: transparent;
    background: color-mix(in srgb, var(--danger) 18%, transparent);
    color: var(--danger);
  }
  .wide {
    width: 100%;
  }
</style>
