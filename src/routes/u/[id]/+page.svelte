<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { api } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { t } from '$lib/i18n.svelte';
  import Avatar from '$lib/Avatar.svelte';
  import Library from '$lib/Library.svelte';
  import PageHeader from '$lib/PageHeader.svelte';

  // A member's public profile (GET /api/profiles/:username) with friend/follow
  // actions and their shelf.
  interface Profile {
    id: number;
    name?: string;
    surname?: string;
    username: string;
    avatar_url?: string;
    profile_picture?: string;
    banner_color?: string;
    bio?: string;
    location_country?: string;
    location_city?: string;
  }
  type Friendship = { status: 'none' | 'pending' | 'accepted' | 'rejected'; is_requester?: boolean };

  let profile = $state<Profile | null>(null);
  let friendship = $state<Friendship>({ status: 'none' });
  let following = $state(false);
  let loading = $state(true);
  let missing = $state(false);
  let busy = $state(false);

  const handle = $derived(page.params.id);
  const mine = $derived(!!profile && profile.id === auth.user?.id);
  const name = $derived(profile ? [profile.name, profile.surname].filter(Boolean).join(' ') || profile.username : '');
  const place = $derived(profile ? [profile.location_city, profile.location_country].filter(Boolean).join(', ') : '');
  const banner = $derived(profile?.banner_color ? `#${profile.banner_color.replace('#', '')}` : 'var(--primary)');

  async function load(user: string) {
    loading = true;
    missing = false;
    const res = await api.get<Profile>(`/api/profiles/${encodeURIComponent(user)}`);
    if (!res.ok) {
      missing = true;
      loading = false;
      return;
    }
    profile = res.body;
    loading = false;
    if (res.body.id !== auth.user?.id) {
      const [fs, fw] = await Promise.all([
        api.get<Friendship & { is_requester?: boolean }>(`/api/friendships/status/${encodeURIComponent(res.body.username)}`),
        api.get<{ is_following?: boolean }>(`/api/follow/check/${encodeURIComponent(res.body.username)}`),
      ]);
      if (fs.ok) friendship = { status: fs.body.status ?? 'none', is_requester: fs.body.is_requester };
      if (fw.ok) following = Boolean(fw.body.is_following);
    }
  }

  $effect(() => {
    if (handle) void load(handle);
  });

  const enc = (s: string) => encodeURIComponent(s);

  async function friendAction() {
    if (!profile || busy) return;
    busy = true;
    const u = enc(profile.username);
    const { status, is_requester } = friendship;
    let res;
    if (status === 'accepted') res = await api.del(`/api/friendships/remove/${u}`);
    else if (status === 'pending' && is_requester) res = await api.del(`/api/friendships/cancel/${u}`);
    else if (status === 'pending') res = await api.post(`/api/friendships/accept/${u}`);
    else res = await api.post(`/api/friendships/request/${u}`);
    if (res.ok) {
      const next = await api.get<Friendship>(`/api/friendships/status/${u}`);
      if (next.ok) friendship = { status: next.body.status ?? 'none', is_requester: next.body.is_requester };
    }
    busy = false;
  }

  async function message() {
    if (!profile || busy) return;
    busy = true;
    const res = await api.post<{ id: number; uuid?: string }>(`/api/chats/direct/${profile.id}`);
    busy = false;
    if (res.ok) await goto(`/messages/${res.body.uuid || res.body.id}`);
  }

  async function toggleFollow() {
    if (!profile || busy) return;
    busy = true;
    const u = enc(profile.username);
    const res = following ? await api.del(`/api/follow/${u}`) : await api.post(`/api/follow/${u}`);
    if (res.ok) following = !following;
    busy = false;
  }

  const friendLabel = $derived(
    friendship.status === 'accepted'
      ? 'Friends'
      : friendship.status === 'pending'
        ? friendship.is_requester
          ? 'Request sent'
          : 'Accept request'
        : 'Add friend',
  );
</script>

<div class="page">
  <PageHeader title={profile ? `@${profile.username}` : ''} />

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if missing || !profile}
    <p class="note">{t('noResults')}</p>
  {:else}
    <section class="head">
      <div class="banner" style:background={banner}></div>
      <div class="who">
        <Avatar url={profile.avatar_url || profile.profile_picture} name={name} size={84} />
        <h1>{name}</h1>
        <p class="handle">@{profile.username}</p>
        {#if place}<p class="place">{place}</p>{/if}
        {#if profile.bio}<p class="bio">{profile.bio}</p>{/if}

        {#if !mine}
          <div class="actions">
            <button class="primary" class:on={friendship.status === 'accepted'} disabled={busy} onclick={friendAction}>{friendLabel}</button>
            <button class:on={following} disabled={busy} onclick={toggleFollow}>{following ? 'Following' : 'Follow'}</button>
            <button disabled={busy} onclick={message}>Message</button>
          </div>
        {/if}
      </div>
    </section>

    <Library userId={profile.id} />
  {/if}
</div>

<style>
  .note {
    padding: 80px 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.875rem;
  }
  .banner {
    height: 84px;
    opacity: 0.55;
  }
  .who {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-top: -42px;
    padding: 0 16px 12px;
    text-align: center;
  }
  .who :global(.avatar) {
    border: 3px solid var(--bg);
  }
  h1 {
    margin: 10px 0 0;
    font-size: 1.25rem;
  }
  .handle,
  .place {
    margin: 2px 0 0;
    font-size: 0.85rem;
    color: var(--text-muted);
  }
  .bio {
    margin: 10px 0 0;
    max-width: 34ch;
    font-size: 0.9rem;
    line-height: 1.45;
    white-space: pre-line;
  }
  .actions {
    display: flex;
    gap: 8px;
    margin-top: 14px;
  }
  .actions button {
    padding: 9px 18px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface);
    font-weight: 500;
    font-size: 0.85rem;
  }
  .actions .primary {
    border-color: transparent;
    background: var(--primary);
  }
  .actions .on {
    background: var(--surface-active);
    border-color: var(--border);
  }
</style>
