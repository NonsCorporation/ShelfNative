<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon, { type IconName } from './Icon.svelte'
  import { pop, toBody } from './motion'
  import Sheet from './Sheet.svelte'
  import { isMobile } from '@/lib/platform'

  // A button and what opens from it: a panel beside it on a computer, a sheet from below on a phone.
  let { label, icon, trigger, menu = false, width = 260, class: kind = 'btn soft', children }: {
    label: string
    icon?: IconName
    /** The button's face, instead of its icon and label. */
    trigger?: Snippet<[boolean]>
    /** What is inside are menu items: picking one closes it. */
    menu?: boolean
    width?: number
    class?: string
    children: Snippet<[() => void]>
  } = $props()

  let open = $state(false)
  let button: HTMLButtonElement
  let panel = $state<HTMLElement>()
  let spot = $state({ x: 0, y: 0, up: false })
  const close = () => (open = false)

  function toggle(e: MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (open) return close()
    const r = button.getBoundingClientRect()
    const up = r.bottom > innerHeight * 0.62
    spot = { x: Math.max(8, Math.min(r.left + width > innerWidth - 8 ? r.right - width : r.left, innerWidth - width - 8)), y: up ? innerHeight - r.top + 6 : r.bottom + 6, up }
    open = true
  }
  const outside = (e: Event) => open && !isMobile && !panel?.contains(e.target as Node) && !button.contains(e.target as Node) && !(e.target as Element).closest?.('[data-over]')
  const appear = pop(0.94, 130)
</script>

<svelte:window
  onpointerdowncapture={(e) => outside(e) && close()}
  onscrollcapture={(e) => outside(e) && close()}
  onkeydowncapture={(e) => { if (open && !isMobile && e.key === 'Escape') { e.stopPropagation(); close(); button.focus() } }}
/>

<button bind:this={button} type="button" class={kind} aria-haspopup={menu ? 'menu' : 'dialog'} aria-expanded={open} title={label} aria-label={label} onclick={toggle}>
  {#if trigger}{@render trigger(open)}{:else if icon}<Icon name={icon} size={18} />{:else}{label}{/if}
</button>

{#if open}
  {#if isMobile}
    <div class="portal" {@attach toBody}>
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <Sheet {label} onClose={close}><div class="inside" class:menu onclick={(e) => { e.stopPropagation(); if (menu) close() }}>{@render children(close)}</div></Sheet>
    </div>
  {:else}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div
      class="panel inside" class:menu data-over bind:this={panel} {@attach toBody} transition:appear
      style="width: {width}px; left: {spot.x}px; {spot.up ? `bottom: ${spot.y}px; max-height: ${innerHeight - spot.y - 10}px` : `top: ${spot.y}px; max-height: ${innerHeight - spot.y - 10}px`}; transform-origin: {spot.up ? 'bottom' : 'top'}"
      onclick={(e) => { e.stopPropagation(); if (menu) close() }}
    >{@render children(close)}</div>
  {/if}
{/if}

<style>
  .portal { display: contents; }
  .panel { position: fixed; z-index: 105; overflow-y: auto; border-radius: 14px; background: var(--bg); border: 1px solid var(--line); box-shadow: 0 14px 40px rgb(0 0 0 / 0.24); }
  .inside { padding: 0.9rem; }
  .menu { padding: 5px; }
  :global(html.mobile) .inside { padding: 0.4rem 1.1rem 1.4rem; overflow-y: auto; }
  :global(html.mobile) .menu { padding: 0 0.6rem 1rem; }
  .menu :global(button), .menu :global(a) {
    display: flex; align-items: center; gap: 0.7rem; width: 100%; min-height: 34px; padding: 0.35rem 0.65rem; border-radius: 9px; text-align: left; font-size: 0.89rem;
  }
  .menu :global(button:hover), .menu :global(a:hover) { background: var(--fill); }
  .menu :global(button.danger:hover) { color: var(--danger); background: color-mix(in srgb, var(--danger) 10%, transparent); }
  .menu :global(svg) { flex-shrink: 0; color: var(--muted); }
  .menu :global(hr) { margin: 5px 0; }
  :global(html.mobile) .menu :global(button), :global(html.mobile) .menu :global(a) { min-height: 48px; font-size: 1rem; }
</style>
