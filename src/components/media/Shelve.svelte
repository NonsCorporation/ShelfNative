<script lang="ts">
  import { noteStatus, own } from '@/state/library.svelte'
  import type { MediaItem } from '@/types'
  import StatusButton from './StatusButton.svelte'
  // Where something is on your shelf, for what comes from elsewhere: a feed, a search, someone's list.
  let { item, wide = false }: { item: MediaItem; wide?: boolean } = $props()
  const had = $derived(own(item.id))
</script>

<StatusButton item={had ?? item} status={had?.status} {wide} onchange={(s) => noteStatus(item, s)} />
