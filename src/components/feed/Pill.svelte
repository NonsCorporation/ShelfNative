<script lang="ts">
  import Icon, { type IconName } from '@/ui/Icon.svelte'
  // A dark pill with moving water at its end.
  let { text, href, icon, color = 'var(--accent)', background, onclick }: { text: string; href: string; icon: IconName; color?: string; background?: string; onclick?: (e: MouseEvent) => void } = $props()
</script>

<a {href} {onclick} style:--c="color-mix(in oklab, {color} 72%, #707070)" style:background={background || '#0d0d0e'}>
  <span class="water" aria-hidden="true">{#each [[0.22, 11, 0], [0.32, 7.5, 14], [0.5, 5, 30]] as [o, s, y], i (i)}<svg viewBox="0 0 200 40" preserveAspectRatio="none" style:opacity={o} style:top="{y}%" style:animation-duration="{s}s" style:animation-direction={i === 1 ? 'reverse' : 'normal'}><path d="M0 18 Q25 6 50 18 T100 18 T150 18 T200 18 V40 H0 Z" /></svg>{/each}</span>
  <span class="i"><Icon name={icon} size={17} filled /></span><span class="cut">{text}</span>
</a>

<style>
  a { position: relative; display: inline-flex; align-items: center; gap: 0.55rem; min-width: 0; max-width: 100%; min-height: 34px; padding: 0 4rem 0 0.8rem; border-radius: 999px; overflow: hidden; color: #fff; font-size: 0.84rem; isolation: isolate; }
  a:hover { filter: brightness(1.15); }
  .i { display: grid; color: var(--c); }
  .water { position: absolute; inset: 0 0 0 auto; width: 46%; z-index: -1; -webkit-mask-image: linear-gradient(to right, transparent, #000 70%); mask-image: linear-gradient(to right, transparent, #000 70%); }
  svg { position: absolute; left: 0; width: 200%; height: 100%; fill: var(--c); animation: drift linear infinite; }
  @keyframes drift { to { translate: -50% 0; } }
</style>
