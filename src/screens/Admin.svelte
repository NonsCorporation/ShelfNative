<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { auth } from '@/state/auth.svelte'
  import { page as ownPage } from '@/state/router.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import Billing from '@/components/admin/Billing.svelte'
  import Bubbles from '@/components/admin/Bubbles.svelte'
  import Users from '@/components/admin/Users.svelte'
  import Walrus from '@/components/admin/Walrus.svelte'

  // For those who run SomeShelf; in English, as on the web.
  const at = ownPage()
  const TABS = [{ id: 'horizon', label: 'Horizon', icon: 'horizon' }, { id: 'users', label: 'Users', icon: 'people' }, { id: 'bubbles', label: 'Bubbles', icon: 'chat' }, { id: 'walrus', label: 'WALRUS', icon: 'sparkles' }] as const
  const tab = $derived(TABS.find((x) => x.id === at.get('tab'))?.id ?? 'horizon')
</script>

{#if auth.user?.role !== 'admin'}<Empty icon="lock" title={t('notAuthorized')} />
{:else}
  <div class="page col">
    <h1>{t('adminPanel')}</h1>
    <Tabs line value={tab} options={TABS} onpick={(id) => at.set({ tab: id === 'horizon' ? null : id, q: null })} />
    {#if tab === 'horizon'}<Billing />{:else if tab === 'users'}<Users />{:else if tab === 'bubbles'}<Bubbles />{:else}<Walrus />{/if}
  </div>
{/if}

<style>.page { max-width: 820px; margin: 0 auto; gap: 1.1rem; }</style>
