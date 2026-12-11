<script lang="ts">
  import { auth } from '$lib/auth.svelte';
  import { t } from '$lib/i18n.svelte';

  let confirming = $state(false);
  const name = $derived(auth.user?.name || auth.user?.username || '');
  const initial = $derived((name || '?').charAt(0).toUpperCase());
</script>

<div class="page">
  <header>
    <div class="avatar">
      {#if auth.user?.avatar_url}
        <img src={auth.user.avatar_url} alt="" />
      {:else}
        {initial}
      {/if}
    </div>
    <h1>{name}</h1>
    {#if auth.user?.username}<p class="handle">@{auth.user.username}</p>{/if}
  </header>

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
  .avatar {
    width: 88px;
    height: 88px;
    overflow: hidden;
    display: grid;
    place-items: center;
    border: 1px solid var(--border);
    border-radius: 50%;
    background: var(--container-2);
    font-size: 2rem;
    font-weight: 600;
  }
  .avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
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
