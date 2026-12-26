<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { loadShelf } from '@/state/shelf.svelte'
  import { collectionService } from '@/services/collectionService'
  import { libraryService } from '@/services/libraryService'
  import type { Collection } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import MediaPicker, { type Pick } from '@/components/media/MediaPicker.svelte'

  let { collection, onClose }: { collection: Collection; onClose: (changed: boolean) => void } = $props()
  let picked = $state.raw(new Set<string>())
  let shelved = new Set<string>()
  let changed = false
  libraryService.getItems().then((all) => {
    shelved = new Set(all.map((i) => i.id))
    picked = new Set(all.filter((i) => i.collectionIds?.includes(collection.id)).map((i) => i.id))
  }, failed)

  async function toggle(m: Pick) {
    const on = picked.has(m.id)
    picked = new Set(on ? [...picked].filter((i) => i !== m.id) : [...picked, m.id])
    changed = true
    try {
      if (!shelved.has(m.id)) {
        await libraryService.updateItem(m.id, { status: 'wishlist' })
        shelved.add(m.id)
      }
      const now = await collectionService.getItemCollections(m.id)
      await collectionService.setItemCollections(m.id, on ? now.filter((c) => c !== collection.id) : [...new Set([...now, collection.id])])
      void loadShelf()
    } catch (e) {
      failed(e)
    }
  }
</script>

<Dialog title={collection.name} onClose={() => onClose(changed)}><MediaPicker library {picked} onpick={toggle} /></Dialog>
