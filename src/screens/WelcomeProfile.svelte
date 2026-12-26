<script lang="ts">
  import { untrack } from 'svelte'
  import { t } from '@/state/i18n.svelte'
  import { auth } from '@/state/auth.svelte'
  import { navigate } from '@/state/router.svelte'
  import { userPath } from '@/lib/paths'
  import Logo from '@/ui/Logo.svelte'
  import ProfileEditor from '@/components/profile/ProfileEditor.svelte'

  // The step after signing up. Those who have done it have nothing to do here.
  let done = false
  $effect(() => { if (!done && auth.user?.finished_introduction !== false) untrack(() => navigate('/', { replace: true })) })
</script>

<div class="page col">
  <span class="accent center"><Logo size={56} /></span>
  <h1 class="center">{t('welcomeTitle')}</h1>
  <p class="muted center">{t('welcomeSubtitle')}</p>
  {#if auth.user}<ProfileEditor welcome ondone={(name) => { done = true; navigate(userPath(name), { replace: true }) }} />{/if}
</div>

<style>.page { max-width: 520px; margin: 0 auto; gap: 0.8rem; }</style>
