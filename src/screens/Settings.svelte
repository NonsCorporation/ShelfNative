<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { auth } from '@/state/auth.svelte'
  import { navigate, page as ownPage } from '@/state/router.svelte'
  import { userPath } from '@/lib/paths'
  import Tabs from '@/ui/Tabs.svelte'
  import AppSettings from '@/components/profile/AppSettings.svelte'
  import PrivacySettings from '@/components/profile/PrivacySettings.svelte'
  import ProfileEditor from '@/components/profile/ProfileEditor.svelte'

  // Your profile, who sees it, and the app's settings. Without an account, only the last.
  let { start = 'settings' }: { start?: 'profile' | 'settings' } = $props()
  const at = ownPage()
  const TABS = $derived([{ id: 'profile', label: t('editProfileTabProfile'), icon: 'person' }, { id: 'privacy', label: t('editProfileTabPrivacy'), icon: 'lock' }, { id: 'settings', label: t('settingsTitle'), icon: 'gear' }] as const)
  const tab = $derived(auth.user ? (TABS.find((x) => x.id === at.get('tab'))?.id ?? start) : 'settings')
</script>

<div class="page col">
  <h1>{t('settingsTitle')}</h1>
  {#if auth.user}<Tabs line value={tab} options={TABS} onpick={(v) => at.set({ tab: v === start ? null : v })} />{/if}
  {#if tab === 'profile'}<ProfileEditor ondone={(name) => navigate(userPath(name))} />{:else if tab === 'privacy'}<PrivacySettings />{:else}<AppSettings />{/if}
</div>

<style>.page { max-width: 680px; margin: 0 auto; gap: 1.3rem; }</style>
