<script lang="ts">
  import { onMount } from 'svelte'
  import { t } from '@/state/i18n.svelte'
  import { autoCheckForUpdates, dismissUpdate, installUpdate, updates } from '@/state/updates.svelte'
  import { notesSince } from '@/lib/releaseNotes'

  // Offers a newer version, whatever screen is open.
  let showNotes = $state(false)
  const update = $derived(updates.dismissed ? null : updates.available)
  const notes = $derived(update ? notesSince(update.notes, update.currentVersion) : [])
  const action = $derived(updates.installing && updates.progress !== null ? `${updates.progress}%` : t(updates.installing ? 'updateBusy' : update?.mode === 'in-app' ? 'updateInstall' : 'updateDownload'))

  onMount(() => void autoCheckForUpdates())
</script>

{#if update}
  <aside class="card col" role="status">
    {#if showNotes}
      <div class="notes small muted">
        {#each notes as release (release.version)}
          <p class="strong">v{release.version}</p>
          <ul>{#each release.items as item, i (i)}<li>{item}</li>{/each}</ul>
        {/each}
      </div>
    {/if}
    <p class="strong">{t('updateAvailable', { version: `v${update.version}` })}</p>
    {#if updates.error}<p class="bad small" role="alert">{updates.error}</p>{/if}
    <div class="row">
      {#if notes.length}<button class="btn small ghost" aria-expanded={showNotes} onclick={() => (showNotes = !showNotes)}>{t('updateWhatsNew')}</button>{/if}
      <span class="grow"></span>
      <button class="btn small" disabled={updates.installing} onclick={dismissUpdate}>{t('updateLater')}</button>
      <button class="btn small primary" disabled={updates.installing} onclick={installUpdate}>{action}</button>
    </div>
  </aside>
{/if}

<style>
  aside { position: fixed; right: 20px; bottom: 20px; z-index: 150; width: min(380px, calc(100vw - 24px)); background: var(--bg); border: 1px solid var(--line); box-shadow: 0 14px 40px rgb(0 0 0 / 0.28); }
  :global(html.mobile) aside { right: 12px; bottom: calc(84px + env(safe-area-inset-bottom)); }
  .notes { max-height: 40dvh; overflow-y: auto; }
  ul { margin: 0.3rem 0 0.7rem; padding-left: 1.1rem; }
</style>
