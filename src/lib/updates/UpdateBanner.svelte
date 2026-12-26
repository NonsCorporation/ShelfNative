<script lang="ts">
  // Offers a newer version above the tab bar, whatever screen is open (also the sign-in one).
  import { onMount } from 'svelte';
  import { updater, autoCheckForUpdates, installUpdate, dismissUpdate } from './updater.svelte';
  import { notesSince } from './notes';
  import { u } from './strings';

  let showNotes = $state(false);
  const update = $derived(updater.dismissed ? null : updater.available);
  const notes = $derived(update ? notesSince(update.notes, update.currentVersion) : []);
  const action = $derived(
    updater.installing
      ? updater.progress !== null
        ? `${updater.progress}%`
        : u(update?.mode === 'in-app' ? 'updating' : 'opening')
      : u(update?.mode === 'in-app' ? 'update' : 'download'),
  );

  onMount(() => {
    void autoCheckForUpdates();
  });
</script>

{#if update}
  <aside role="status" aria-live="polite">
    {#if showNotes}
      <div class="notes">
        {#each notes as release (release.version)}
          <p>v{release.version}</p>
          <ul>
            {#each release.items as item, i (i)}<li>{item}</li>{/each}
          </ul>
        {/each}
      </div>
    {/if}
    <p class="text">{u('available', `v${update.version}`)}</p>
    {#if updater.error}<p class="error" role="alert">{updater.error}</p>{/if}
    <div class="actions">
      {#if notes.length}
        <button onclick={() => (showNotes = !showNotes)} aria-expanded={showNotes}>{u('whatsNew')}</button>
      {/if}
      <span></span>
      <button onclick={dismissUpdate} disabled={updater.installing}>{u('later')}</button>
      <button class="primary" onclick={installUpdate} disabled={updater.installing}>{action}</button>
    </div>
  </aside>
{/if}

<style>
  aside {
    position: fixed;
    inset: auto 12px calc(var(--safe-bottom) + 68px) 12px;
    z-index: 20;
    max-width: 480px;
    margin-inline: auto;
    padding: 12px 14px;
    border: 1px solid var(--border);
    border-radius: 14px;
    background: var(--container);
    font-size: 0.85rem;
  }
  p {
    margin: 0;
  }
  .text {
    font-weight: 600;
  }
  .error {
    margin-top: 4px;
    color: var(--danger);
    font-size: 0.78rem;
  }
  .notes {
    max-height: 40dvh;
    overflow-y: auto;
    margin-bottom: 10px;
    color: var(--text-muted);
  }
  ul {
    margin: 4px 0 10px;
    padding-left: 18px;
  }
  .actions {
    display: flex;
    gap: 8px;
    margin-top: 10px;
  }
  .actions span {
    flex: 1;
  }
  button {
    padding: 8px 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    font-size: 0.8rem;
    font-weight: 500;
  }
  .primary {
    border-color: transparent;
    background: var(--primary);
  }
  button:disabled {
    opacity: 0.55;
  }
</style>
