<script lang="ts">
  import Cover from './Cover.svelte'
  // A few covers fanned out, for a list, a genre, someone's works. They spread when what they are in is pointed at.
  let { covers, title = '', width = 78, height = 124 }: { covers: (string | undefined)[]; title?: string; width?: number; height?: number } = $props()
</script>

<span class="fan" style:--w="{width}px" style:height="{height}px">{#each covers as c, i (i)}<span style:--i={i - (covers.length - 1) / 2}><Cover url={c} {title} /></span>{/each}</span>

<style>
  .fan { display: flex; justify-content: center; padding-top: 0.6rem; overflow: hidden; }
  .fan > span { width: var(--w); flex-shrink: 0; margin: 0 calc(var(--w) * -0.2); transform: rotate(calc(var(--i) * 8deg)) translateY(calc(max(var(--i), -1 * var(--i)) * 9px)); transform-origin: 50% 130%; transition: transform 200ms ease; }
  :global(a:hover) > .fan > span, :global(button:hover) > .fan > span { transform: rotate(calc(var(--i) * 13deg)) translateY(calc(max(var(--i), -1 * var(--i)) * 9px)); }
</style>
