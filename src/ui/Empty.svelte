<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon, { type IconName } from './Icon.svelte'
  let { icon = 'library', title, text, children }: { icon?: IconName; title: string; text?: string; children?: Snippet } = $props()
</script>

<div>
  <span><Icon name={icon} size={26} /></span>
  <h2>{title}</h2>
  {#if text}<p class="muted small">{text}</p>{/if}
  {@render children?.()}
</div>

<style>
  div { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; padding: 3.5rem 1rem; text-align: center; }
  span { display: grid; place-items: center; width: 60px; height: 60px; margin-bottom: 0.4rem; border-radius: 50%; color: var(--muted); background: var(--fill); }
  p { max-width: 26rem; }
</style>
