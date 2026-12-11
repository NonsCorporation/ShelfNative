<script lang="ts">
  import { api } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { t } from '$lib/i18n.svelte';
  import Avatar from '$lib/Avatar.svelte';
  import PageHeader from '$lib/PageHeader.svelte';

  // Edit your profile (PUT /api/me/profile with only the fields that changed)
  // and choose who can see it (GET/PUT /api/privacy), like the web client's
  // /u/<you>/edit screen.
  type Vis = 'nobody' | 'friends' | 'everyone';
  const u = auth.user;

  let first = $state(u?.first_name ?? '');
  let last = $state(u?.last_name ?? '');
  let username = $state(u?.username ?? '');
  let bio = $state(u?.bio ?? '');
  let city = $state(u?.location_city ?? '');
  let country = $state(u?.location_country ?? '');
  let saving = $state(false);
  let saved = $state(false);
  let error = $state('');

  const dirty = $derived(
    first !== (u?.first_name ?? '') ||
      last !== (u?.last_name ?? '') ||
      username !== (u?.username ?? '') ||
      bio !== (u?.bio ?? '') ||
      city !== (u?.location_city ?? '') ||
      country !== (u?.location_country ?? ''),
  );

  async function save() {
    if (!u || saving) return;
    saving = true;
    saved = false;
    error = '';
    const patch: Record<string, string> = {};
    if (first.trim() !== (u.first_name ?? '')) patch.first_name = first.trim();
    if (last.trim() !== (u.last_name ?? '')) patch.last_name = last.trim();
    if (username !== u.username) patch.username = username.trim();
    if (bio.trim() !== (u.bio ?? '')) patch.bio = bio.trim();
    if (city.trim() !== (u.location_city ?? '')) patch.location_city = city.trim();
    if (country.trim() !== (u.location_country ?? '')) patch.location_country = country.trim();
    const res = await api.put<{ error?: string }>('/api/me/profile', patch);
    saving = false;
    if (res.ok) {
      await auth.refreshUser();
      saved = true;
    } else {
      error = res.status === 409 ? 'That username is taken.' : (res.body?.error ?? 'Could not save. Please try again.');
    }
  }

  // ── Privacy ────────────────────────────────────────────────────────────
  interface Privacy {
    [facet: string]: Vis | boolean | string;
  }
  let privacy = $state<Privacy | null>(null);
  const VIS: { v: Vis; label: string }[] = [
    { v: 'nobody', label: 'Only me' },
    { v: 'friends', label: 'Friends' },
    { v: 'everyone', label: 'Everyone' },
  ];
  const FACETS = $derived(privacy ? Object.keys(privacy).filter((k) => ['nobody', 'friends', 'everyone'].includes(String(privacy![k]))) : []);
  const pretty = (k: string) => k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

  $effect(() => {
    void api.get<Privacy>('/api/privacy').then((r) => {
      if (r.ok) privacy = r.body;
    });
  });

  async function setVis(facet: string, v: Vis) {
    if (!privacy) return;
    const prev = privacy;
    privacy = { ...privacy, [facet]: v };
    const res = await api.put('/api/privacy', privacy);
    if (!res.ok) privacy = prev;
  }
</script>

<div class="page">
  <PageHeader title="Edit profile">
    <button class="save" disabled={!dirty || saving} onclick={save}>{t('save')}</button>
  </PageHeader>

  <div class="avatar"><Avatar url={auth.user?.avatar_url} name={auth.user?.name || auth.user?.username} size={88} /></div>

  <form onsubmit={(e) => { e.preventDefault(); void save(); }}>
    <label>
      <span>{t('authFirstName')}</span>
      <input bind:value={first} autocomplete="given-name" />
    </label>
    <label>
      <span>{t('authLastName')}</span>
      <input bind:value={last} autocomplete="family-name" />
    </label>
    <label>
      <span>Username</span>
      <input bind:value={username} autocapitalize="none" autocomplete="username" />
    </label>
    <label>
      <span>Bio</span>
      <textarea bind:value={bio} rows="4"></textarea>
    </label>
    <label>
      <span>City</span>
      <input bind:value={city} />
    </label>
    <label>
      <span>Country</span>
      <input bind:value={country} />
    </label>
    {#if error}<p class="err">{error}</p>{/if}
    {#if saved && !dirty}<p class="ok">Saved</p>{/if}
  </form>

  {#if FACETS.length}
    <h2>Privacy</h2>
    <div class="privacy">
      {#each FACETS as f (f)}
        <div class="facet">
          <p>{pretty(f)}</p>
          <div class="seg">
            {#each VIS as o (o.v)}
              <button class:active={privacy?.[f] === o.v} onclick={() => setVis(f, o.v)}>{o.label}</button>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .save {
    padding: 8px 14px;
    border: 0;
    background: none;
    color: var(--primary);
    font-weight: 600;
  }
  .save:disabled {
    opacity: 0.4;
  }
  .avatar {
    display: grid;
    place-items: center;
    padding: 20px 0 8px;
  }
  form {
    display: grid;
    gap: 14px;
    padding: 8px 16px 16px;
  }
  label {
    display: grid;
    gap: 6px;
  }
  label span {
    font-size: 0.78rem;
    color: var(--text-muted);
  }
  input,
  textarea {
    width: 100%;
    padding: 11px 12px;
    border-radius: 12px;
    border: 1px solid var(--border-subtle);
    background: var(--input);
    font-size: 0.92rem;
    resize: vertical;
  }
  .err {
    margin: 0;
    color: var(--danger);
    font-size: 0.85rem;
  }
  .ok {
    margin: 0;
    color: var(--success);
    font-size: 0.85rem;
  }
  h2 {
    margin: 8px 16px;
    font-size: 1rem;
  }
  .privacy {
    display: grid;
    gap: 12px;
    padding: 0 16px 16px;
  }
  .facet p {
    margin: 0 0 6px;
    font-size: 0.85rem;
  }
  .seg {
    display: flex;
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
    font-size: 0.78rem;
    font-weight: 500;
  }
  .seg button.active {
    background: var(--surface-active);
    color: var(--text);
  }
</style>
