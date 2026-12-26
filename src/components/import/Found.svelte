<script lang="ts">
  import type { Snippet } from 'svelte'
  import Cover from '@/ui/Cover.svelte'
  // One thing a search brought back, with what can be done about it.
  let { cover, title, sub, note, children }: { cover?: string; title: string; sub?: string; note?: string; children: Snippet } = $props()
</script>

<div class="row"><span class="c"><Cover url={cover} {title} /></span><span class="grow"><span class="strong clamp2">{title}</span><span class="muted small clamp2">{sub}</span>{#if note}<span class="tiny accent strong">{note}</span>{/if}</span>{@render children()}</div>

<style>.row { padding: 0.45rem 0; } .c { width: 42px; flex-shrink: 0; } .grow > span { display: block; } .grow > .clamp2 { display: -webkit-box; }</style>
