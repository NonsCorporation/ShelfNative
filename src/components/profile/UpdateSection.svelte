<script lang="ts">
  import { onMount } from 'svelte'
  import { t } from '@/state/i18n.svelte'
  import { checkForUpdates, fromStore, installUpdate, loadVersion, updates } from '@/state/updates.svelte'
  import { openUrl } from '@/lib/native'

  // The installed version, and looking for a newer one by hand.
  const action = $derived(updates.installing && updates.progress !== null ? `${updates.progress}%` : t(updates.installing ? 'updateBusy' : updates.available?.mode === 'in-app' ? 'updateInstall' : 'updateDownload'))

  onMount(() => void loadVersion())
</script>

<section class="card col">
  <div class="row between wrap">
    <div>
      <h2>{t('updatesTitle')}</h2>
      {#if updates.current}<p class="muted small">{t('updateCurrent', { version: `v${updates.current}` })}</p>{/if}
    </div>
    {#if fromStore}
      <p class="muted small">{t('updateFromStore')}</p>
    {:else if updates.available}
      <div class="row">
        <button class="btn" onclick={() => openUrl(updates.available!.releaseUrl)}>{t('updateWhatsNew')}</button>
        <button class="btn primary" disabled={updates.installing} onclick={installUpdate}>{action}</button>
      </div>
    {:else}
      <button class="btn" disabled={updates.checking} onclick={() => checkForUpdates()}>{t(updates.checking ? 'updateChecking' : 'updateCheck')}</button>
    {/if}
  </div>
  {#if updates.available}<p class="small">{t('updateAvailable', { version: `v${updates.available.version}` })}</p>{/if}
  {#if updates.upToDate}<p class="muted small">{t('updateLatest')}</p>{/if}
  {#if updates.error}<p class="bad small" role="alert">{updates.error}</p>{/if}
</section>
