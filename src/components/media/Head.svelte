<script lang="ts">
  import type { MediaItem } from '@/types'
  import Cover from '@/ui/Cover.svelte'
  // What a dialog is about.
  let { item }: { item: MediaItem } = $props()
</script>

<div class="row">
  <div class="c"><Cover url={item.coverUrl} title={item.title} author={item.author} /></div>
  <div class="grow"><h3 class="clamp2">{item.title}</h3><span class="muted small cut">{item.author || item.director}</span></div>
</div>

<style>
  .row { gap: 0.9rem; }
  .c { width: 46px; flex-shrink: 0; }
</style>
