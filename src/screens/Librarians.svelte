<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { auth } from '@/state/auth.svelte'
  import { navigate } from '@/state/router.svelte'
  import { isLibrarian } from '@/services/librarianService'
  import Empty from '@/ui/Empty.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import Users from '@/components/admin/Users.svelte'
  import Catalog from '@/components/librarians/Catalog.svelte'
  import People from '@/components/librarians/People.svelte'
  import Suggestions from '@/components/librarians/Suggestions.svelte'

  // Where librarians keep the catalogue in order.
  let { tab: wanted = 'catalog' }: { tab?: string } = $props()
  const TABS = $derived([{ id: 'catalog', label: t('tabCatalog'), icon: 'library' }, { id: 'authors', label: t('tabAuthors'), icon: 'people' }, { id: 'suggestions', label: t('tabSuggestions'), icon: 'bulb' }, ...(auth.user?.role === 'admin' ? [{ id: 'users', label: t('tabUsers'), icon: 'person' }] : [])] as { id: string; label: string; icon: 'library' }[])
  const tab = $derived(TABS.some((x) => x.id === wanted) ? wanted : 'catalog')
</script>

{#if !isLibrarian(auth.user?.role)}<Empty icon="lock" title={t('notAuthorized')} />
{:else}
  <div class="page col">
    <div><h1>{t('librarianDashboard')}</h1><p class="muted">{t('editMetadataSubtitle')}</p></div>
    <Tabs line value={tab} options={TABS} onpick={(id) => navigate(`/librarians/${id}`, { replace: true })} />
    {#if tab === 'catalog'}<Catalog />{:else if tab === 'authors'}<People />{:else if tab === 'suggestions'}<Suggestions />{:else}<Users />{/if}
  </div>
{/if}

<style>.page { max-width: 1000px; margin: 0 auto; gap: 1.1rem; }</style>
