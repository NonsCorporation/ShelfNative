<script lang="ts">
  import { api } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { t } from '$lib/i18n.svelte';
  import Avatar from '$lib/Avatar.svelte';
  import PageHeader from '$lib/PageHeader.svelte';

  // Friends, incoming requests and sent requests (GET /api/friendships/{friends,pending,sent}).
  type Kind = 'friends' | 'pending' | 'sent';
  interface Entry {
    username: string;
    name: string;
    avatarUrl?: string;
  }
  interface Row {
    requester_id: number;
    addressee_id: number;
    username?: string;
    name?: string;
    avatar_url?: string;
  }

  let tab = $state<Kind>('friends');
  let rows = $state<Entry[]>([]);
  let counts = $state<Record<Kind, number>>({ friends: 0, pending: 0, sent: 0 });
  let loading = $state(true);
  let busy = $state('');

  async function fetchKind(kind: Kind): Promise<Entry[]> {
    const res = await api.get<{ friendships?: Row[] }>(`/api/friendships/${kind}?limit=200`);
    if (!res.ok) return [];
    return (res.body.friendships ?? [])
      .filter((f) => f.username)
      .map((f) => ({ username: f.username!, name: f.name || f.username!, avatarUrl: f.avatar_url }));
  }

  async function load() {
    loading = true;
    const [friends, pending, sent] = await Promise.all([fetchKind('friends'), fetchKind('pending'), fetchKind('sent')]);
    counts = { friends: friends.length, pending: pending.length, sent: sent.length };
    rows = { friends, pending, sent }[tab];
    loading = false;
  }

  $effect(() => {
    void auth.user?.id;
    void tab;
    void load();
  });

  const enc = encodeURIComponent;
  async function act(e: Entry, op: 'accept' | 'reject' | 'cancel' | 'remove') {
    busy = e.username;
    const u = enc(e.username);
    const res =
      op === 'accept'
        ? await api.post(`/api/friendships/accept/${u}`)
        : op === 'reject'
          ? await api.post(`/api/friendships/reject/${u}`)
          : await api.del(`/api/friendships/${op}/${u}`);
    busy = '';
    if (res.ok) await load();
  }

  const TABS: { v: Kind; label: string }[] = [
    { v: 'friends', label: 'Friends' },
    { v: 'pending', label: 'Requests' },
    { v: 'sent', label: 'Sent' },
  ];
</script>

<div class="page">
  <PageHeader title="Friends" />

  <div class="seg">
    {#each TABS as x (x.v)}
      <button class:active={tab === x.v} onclick={() => (tab = x.v)}>
        {x.label}{#if counts[x.v]} <span>{counts[x.v]}</span>{/if}
      </button>
    {/each}
  </div>

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if rows.length === 0}
    <p class="note">{tab === 'friends' ? 'No friends yet — find people in Search.' : t('noResults')}</p>
  {:else}
    <ul>
      {#each rows as e (e.username)}
        <li>
          <a class="who" href={`/u/${e.username}`}>
            <Avatar url={e.avatarUrl} name={e.name} size={44} />
            <span class="names"><b>{e.name}</b><i>@{e.username}</i></span>
          </a>
          <div class="btns">
            {#if tab === 'pending'}
              <button class="primary" disabled={busy === e.username} onclick={() => act(e, 'accept')}>Accept</button>
              <button disabled={busy === e.username} onclick={() => act(e, 'reject')}>Decline</button>
            {:else if tab === 'sent'}
              <button disabled={busy === e.username} onclick={() => act(e, 'cancel')}>{t('cancel')}</button>
            {:else}
              <button disabled={busy === e.username} onclick={() => act(e, 'remove')}>Remove</button>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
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
  .seg span {
    margin-left: 2px;
    color: var(--primary);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 16px;
    border-bottom: 1px solid var(--border-subtle);
  }
  .who {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 12px;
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
  .btns {
    display: flex;
    gap: 6px;
  }
  .btns button {
    padding: 7px 12px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface);
    font-size: 0.78rem;
    font-weight: 500;
  }
  .btns .primary {
    border-color: transparent;
    background: var(--primary);
  }
  .note {
    padding: 48px 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.875rem;
  }
</style>
