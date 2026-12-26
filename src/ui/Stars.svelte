<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import Icon from './Icon.svelte'

  // A score out of 10, in five stars and their halves. With `onchange` it can be set: by pointing, by a finger sliding
  // across, or with the arrow keys.
  let { value = 0, size = 16, onchange, onclear }: { value?: number | null; size?: number; onchange?: (v: number) => void; onclear?: () => void } = $props()

  const PATH = 'M12 3.2l2.7 5.5 6 .9-4.4 4.2 1 6-5.300-2.800-5.300 2.800 1-6-4.400-4.200 6-.9z'
  let over = $state<number | null>(null)
  let bar = $state<HTMLElement>()!
  const shown = $derived(over ?? value ?? 0)

  function at(x: number) {
    const r = bar.getBoundingClientRect()
    return Math.min(10, Math.max(1, Math.ceil(((x - r.left) / r.width) * 10)))
  }
  function key(e: KeyboardEvent) {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
    if (!by) return
    e.preventDefault()
    onchange?.(Math.min(10, Math.max(1, (value ?? 0) + by)))
  }
</script>

{#snippet stars()}
  {#each [0, 1, 2, 3, 4] as i (i)}
    {@const part = Math.min(1, Math.max(0, shown / 2 - i))}
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={PATH} class="off" />
      <path d={PATH} class="on" style="clip-path: inset(0 {(1 - part) * 100}% 0 0)" />
    </svg>
  {/each}
{/snippet}

<span class="all">
  {#if onchange}
    <span
      bind:this={bar} class="stars set" role="slider" tabindex="0" aria-label={t('rating')} aria-valuemin="0" aria-valuemax="10" aria-valuenow={value ?? 0}
      onpointermove={(e) => (over = at(e.clientX))} onpointerdown={(e) => (over = at(e.clientX))} onpointerleave={() => (over = null)}
      onpointerup={(e) => { onchange(at(e.clientX)); over = null }} onkeydown={key}
    >{@render stars()}</span>
    {#if value && onclear}<button aria-label={t('remove')} title={t('remove')} onclick={onclear}><Icon name="close" size={15} /></button>{/if}
  {:else}
    <span class="stars" role="img" aria-label="{(value ?? 0) / 2} / 5">{@render stars()}</span>
  {/if}
</span>

<style>
  .all { display: inline-flex; align-items: center; gap: 0.4rem; }
  .stars { display: inline-flex; }
  .set { touch-action: none; }
  svg { display: block; flex-shrink: 0; }
  .off { fill: color-mix(in srgb, var(--fg) 14%, transparent); }
  .on { fill: var(--gold); }
  button { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; color: var(--muted); }
  button:hover { background: var(--fill); color: var(--fg); }
</style>
