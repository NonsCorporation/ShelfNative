<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { auth, signedIn } from '@/state/auth.svelte'
  import { navigate, page as ownPage } from '@/state/router.svelte'
  import { createList, shelf } from '@/state/shelf.svelte'
  import { listService } from '@/services/listService'
  import type { CuratedListDiscoverEntry } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import ListCard from '@/components/discover/ListCard.svelte'

  // Someone's lists; yours, unless the address says whose (?by=).
  const at = ownPage()
  const by = $derived(at.get('by'))
  const own = $derived(!by || (!!auth.user && (auth.user.username.toLowerCase() === by.toLowerCase() || auth.user.uuid === by)))
  let lists = $state.raw<CuratedListDiscoverEntry[] | null>(null)
  $effect(() => {
    void shelf.lists.length
    const who = own ? auth.user?.uuid || auth.user?.username : by
    if (!who) return void (lists = [])
    void listService.userLists(who).then((l) => (lists = l), () => (lists = []))
  })
  // A list with nothing in it is only yours to see: the ones that come with covers may leave it out.
  const all = $derived(own && lists ? [...lists, ...shelf.lists.filter((l) => !lists!.some((x) => x.id === l.id)).map((l) => ({ ...l }) as unknown as CuratedListDiscoverEntry)] : lists)
  let creating = $state(false)
  let title = $state('')
  let busy = $state(false)
  $effect(() => { if (at.get('create')) { at.set({ create: null }); creating = signedIn('library') } })
  const create = () => {
    busy = true
    void createList(title.trim()).then((l) => navigate(`/list/${l.uuid || l.id}`), failed).finally(() => (busy = false))
  }
</script>

<div class="col page">
  <div class="row between wrap"><div class="grow"><h1>{t('lists')}</h1><p class="muted small">{t('listsPageSubtitle')}</p></div>{#if own}<button class="btn primary" onclick={() => signedIn('library') && (creating = true)}><Icon name="plus" size={16} />{t('listsNewList')}</button>{/if}</div>
  {#if !all}<Skeleton count={4} />
  {:else if all.length}<div class="lists">{#each all as l (l.id)}<ListCard list={l} />{/each}</div>
  {:else}<Empty icon="list" title={t('listsPageEmpty')} />{/if}
</div>
{#if creating}
  <Dialog title={t('listsNewList')} compact onClose={() => (creating = false)} action={{ label: t('create'), run: create, disabled: busy || !title.trim() }}>
    <!-- svelte-ignore a11y_autofocus -->
    <input class="input" autofocus maxlength="150" bind:value={title} placeholder={t('listsNamePlaceholder')} onkeydown={(e) => e.key === 'Enter' && title.trim() && create()} />
  </Dialog>
{/if}

<style>
  .page { gap: 1.6rem; }
  .lists { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 0.9rem; }
  @container screen (max-width: 620px) { .lists { grid-template-columns: 1fr 1fr; } }
</style>
