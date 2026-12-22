<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { app } from '@/state/app.svelte'
  import { discoverService, type Spotlights } from '@/services/discoverService'
  import Logo from '@/ui/Logo.svelte'
  import Popular from '@/components/discover/Popular.svelte'
  // Home for someone without an account.
  let popular = $state.raw<Spotlights | null>(null)
  $effect(() => void discoverService.spotlights().then((s) => (popular = s)))
</script>

<div class="col">
  <div class="hero col center"><span class="accent"><Logo size={64} /></span><h1>SomeShelf</h1><p class="muted">{t('welcomeLine')}</p><button class="btn primary" onclick={() => (app.login = {})}>{t('login')}</button></div>
  {#if popular}<Popular spotlights={popular} more="/discover" />{/if}
</div>

<style>
  .col { gap: 2.5rem; max-width: 900px; margin: 0 auto; }
  .hero { gap: 0.7rem; padding: 3rem 0 1rem; align-items: center; }
  .hero p { max-width: 26rem; }
  .btn { margin-top: 0.8rem; min-height: 42px; padding: 0 2rem; }
</style>
