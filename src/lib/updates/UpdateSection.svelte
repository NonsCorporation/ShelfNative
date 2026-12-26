<script lang="ts">
  // The installed version, and looking for a newer one by hand.
  import { onMount } from 'svelte';
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { updater, fromStore, loadCurrentVersion, checkForUpdates, installUpdate } from './updater.svelte';
  import { u } from './strings';

  const action = $derived(
    updater.installing
      ? updater.progress !== null
        ? `${updater.progress}%`
        : u(updater.available?.mode === 'in-app' ? 'updating' : 'opening')
      : u(updater.available?.mode === 'in-app' ? 'update' : 'download'),
  );

  onMount(() => {
    void loadCurrentVersion();
  });
</script>

<section>
  <h2>{u('title')}</h2>
  <p>{u('current')}: {updater.currentVersion ? `v${updater.currentVersion}` : '—'}</p>

  {#if fromStore}
    <p>{u('fromStore')}</p>
  {:else if updater.available}
    <p class="found">{u('available', `v${updater.available.version}`)}</p>
    <div class="actions">
      <button class="primary" onclick={installUpdate} disabled={updater.installing}>{action}</button>
      <button onclick={() => void openUrl(updater.available!.releaseUrl)}>{u('whatsNew')}</button>
    </div>
  {:else}
    <button onclick={() => void checkForUpdates()} disabled={updater.checking}>
      {u(updater.checking ? 'checking' : 'check')}
    </button>
    {#if updater.upToDate}<p class="note">{u('latest')}</p>{/if}
  {/if}

  {#if updater.error}<p class="error" role="alert">{updater.error}</p>{/if}
</section>

<style>
  section {
    padding: 16px 16px 0;
  }
  h2 {
    margin: 0 0 4px;
    font-size: 1rem;
  }
  p {
    margin: 0 0 10px;
    color: var(--text-muted);
    font-size: 0.85rem;
  }
  .found {
    color: var(--text);
  }
  .note {
    margin: 8px 0 0;
  }
  .actions {
    display: flex;
    gap: 8px;
  }
  button {
    padding: 10px 16px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    font-weight: 500;
  }
  .primary {
    border-color: transparent;
    background: var(--primary);
  }
  button:disabled {
    opacity: 0.55;
  }
  .error {
    margin: 8px 0 0;
    color: var(--danger);
  }
</style>
