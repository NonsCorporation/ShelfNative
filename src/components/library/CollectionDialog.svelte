<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, failed } from '@/state/app.svelte'
  import { createCollection, deleteCollection, loadShelf, moveCollection, renameCollection, shelf, subtreeIds } from '@/state/shelf.svelte'
  import { collectionService } from '@/services/collectionService'
  import { libraryService } from '@/services/libraryService'
  import type { Collection, MediaItem } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Tabs from '@/ui/Tabs.svelte'

  // A collection: its name, where it is nested, moving what is in it, deleting it.
  let { collection, onClose }: { collection: Collection; onClose: (deleted?: boolean) => void } = $props()

  // svelte-ignore state_referenced_locally
  let name = $state(collection.name)
  let inside = $state<MediaItem[]>([])
  let busy = $state(false)
  let mode = $state<'old' | 'new'>('old')
  let target = $state<number | null>(null)
  let fresh = $state('')
  let take = $state(true)
  let drop = $state(false)
  const now = $derived(shelf.collections.find((c) => c.id === collection.id) ?? collection)
  const own = $derived(new Set(subtreeIds(shelf.collections, collection.id)))
  const parents = $derived(shelf.collections.filter((c) => !own.has(c.id)))
  const children = $derived(shelf.collections.filter((c) => c.parent_id === collection.id))
  const others = $derived(shelf.collections.filter((c) => c.id !== collection.id))
  const count = $derived(inside.length)
  libraryService.getItems().then((all) => (inside = all.filter((i) => i.collectionIds?.includes(collection.id))), () => {})

  async function doing(f: () => Promise<unknown>) {
    busy = true
    await f().catch(failed)
    busy = false
  }
  const rename = () => {
    const n = name.trim()
    if (!n || n === now.name) return void (name = now.name)
    void doing(() => renameCollection(collection.id, n))
  }
  const move = () =>
    doing(async () => {
      const to = mode === 'new' ? (await createCollection(fresh.trim())).id : target!
      await Promise.all(inside.map((i) => collectionService.setItemCollections(i.id, [...new Set([...(i.collectionIds ?? []), to])].filter((c) => !take || c !== collection.id))))
      if (take && drop) await deleteCollection(collection.id)
      await loadShelf()
      onClose(take && drop)
    })
  async function remove() {
    if (await ask({ title: `${t('delete')} “${now.name}”?`, message: t('deleteCollectionText') })) await doing(() => deleteCollection(collection.id).then(() => onClose(true)))
  }
</script>

<Dialog title={t('collections')} onClose={() => (rename(), onClose())}>
  <div class="col">
    <label class="field"><span>{t('name')}</span><input class="input" bind:value={name} maxlength="80" onblur={rename} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
    {#if parents.length || now.parent_id !== null}
      <label class="field"><span>{t('folder')}</span>
        <select class="input" value={now.parent_id ?? ''} disabled={busy} onchange={(e) => { const v = e.currentTarget.value; void doing(() => moveCollection(collection.id, v ? Number(v) : null)) }}>
          <option value="">{t('topLevel')}</option>
          {#each parents as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
        </select>
      </label>
    {/if}
    {#if children.length}
      <div class="row"><p class="muted small grow">{t('flattenCollectionHint')}</p><button class="btn soft small" disabled={busy} onclick={() => doing(() => Promise.all(children.map((c) => moveCollection(c.id, now.parent_id))))}>{t('flattenCollection')}</button></div>
    {/if}
    <hr />
    <div class="row between"><h3>{t('moveItems')}</h3><span class="muted small">{t('itemsCount', { n: count })}</span></div>
    {#if count}
      <Tabs value={mode} options={[{ id: 'old', label: t('toExisting') }, { id: 'new', label: t('toNew') }]} onpick={(m) => (mode = m)} />
      {#if mode === 'old'}
        <select class="input" bind:value={target}><option value={null} disabled>{t('collections')}…</option>{#each others as c (c.id)}<option value={c.id}>{c.name}</option>{/each}</select>
      {:else}<input class="input" bind:value={fresh} placeholder={t('collectionName')} maxlength="80" />{/if}
      <label class="row between small"><span>{t('removeAfterMoving', { name: now.name })}</span><input type="checkbox" role="switch" bind:checked={take} /></label>
      <label class="row between small"><span>{t('deleteAfterMoving', { name: now.name })}</span><input type="checkbox" role="switch" bind:checked={drop} disabled={!take} /></label>
      <button class="btn soft" disabled={busy || (mode === 'old' ? target === null : !fresh.trim())} onclick={move}>{t('moveN', { n: count })}</button>
    {:else}<p class="muted small">{t('nothingToMove')}</p>{/if}
    <hr />
    <button class="btn ghost danger" disabled={busy} onclick={remove}><Icon name="trash" size={16} />{t('deleteCollection')}</button>
  </div>
</Dialog>

<style>.col { gap: 0.9rem; }</style>
