<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon from './Icon.svelte'

  // Things side by side that slide sideways: with a finger, a touchpad, or the arrows that show under the mouse.
  // `size`: the width of each, in pixels.
  let { children, size = 122 }: { children: Snippet; size?: number } = $props()
  let el = $state<HTMLElement>()!
  let more = $state({ left: false, right: false })
  const look = () => {
    if (!el) return
    more = { left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 }
  }
  $effect(() => {
    if (!el) return
    const seen = new ResizeObserver(look)
    const changed = new MutationObserver(look)
    seen.observe(el)
    changed.observe(el, { childList: true, subtree: true })
    return () => (seen.disconnect(), changed.disconnect())
  })
  const go = (to: number) => el?.scrollBy({ left: to * el.clientWidth * 0.8, behavior: 'smooth' })
</script>

<div class="rail">
  <div class="slide" bind:this={el} onscroll={look} style:--w="{size}px">{@render children()}</div>
  {#if more.left}<button class="left" tabindex="-1" aria-hidden="true" onclick={() => go(-1)}><Icon name="chevron" size={20} /></button>{/if}
  {#if more.right}<button class="right" tabindex="-1" aria-hidden="true" onclick={() => go(1)}><Icon name="chevron" size={20} /></button>{/if}
</div>

<style>
  .rail { position: relative; margin: 0 -0.5rem; }
  .slide { display: flex; gap: 1rem; overflow-x: auto; scrollbar-width: none; padding: 5px 0.5rem; scroll-snap-type: x proximity; scroll-padding: 0.5rem; }
  .slide > :global(*) { width: var(--w); flex-shrink: 0; scroll-snap-align: start; }
  button { position: absolute; top: 38%; translate: 0 -50%; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: var(--bg); border: 1px solid var(--line); box-shadow: 0 4px 16px rgb(0 0 0 / 0.18); opacity: 0; transition: opacity 140ms ease; }
  .rail:hover button { opacity: 1; }
  .left { left: -6px; }
  .left :global(svg) { rotate: 180deg; }
  .right { right: -6px; }
  :global(html.mobile) button { display: none; }
</style>
