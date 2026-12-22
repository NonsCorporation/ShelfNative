<script lang="ts" generics="T extends string">
  import Icon, { type IconName } from './Icon.svelte'

  // One of a few, side by side. `line`: a page's own tabs, underlined.
  let { value, options, onpick, line = false }: { value: T; options: readonly { id: T; label: string; icon?: IconName; count?: number }[]; onpick: (id: T) => void; line?: boolean } = $props()
</script>

<div class="tabs scroll-x" class:line role="tablist">
  {#each options as o (o.id)}
    <button role="tab" aria-selected={o.id === value} onclick={() => onpick(o.id)}>
      {#if o.icon}<Icon name={o.icon} size={16} />{/if}{o.label}{#if o.count}<span class="tiny nums">{o.count}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .tabs { gap: 2px; padding: 3px; border-radius: 999px; background: var(--fill); width: fit-content; max-width: 100%; }
  button { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; min-height: 30px; padding: 0 0.95rem; border-radius: 999px; font-size: 0.86rem; font-weight: 550; color: var(--muted); white-space: nowrap; flex-shrink: 0; transition: background-color 140ms ease, color 140ms ease; }
  button:hover { color: var(--fg); }
  button[aria-selected='true'] { background: var(--bg); color: var(--fg); box-shadow: 0 1px 4px rgb(0 0 0 / 0.13); }
  .line { width: 100%; padding: 0; gap: 1.4rem; border-radius: 0; background: none; border-bottom: 1px solid var(--line); }
  .line button { min-height: 40px; padding: 0; border-radius: 0; border-bottom: 2px solid transparent; }
  .line button[aria-selected='true'] { background: none; box-shadow: none; border-color: var(--accent); }
  :global(html.mobile) button { min-height: 38px; }
</style>
