<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import type { WalrusKnob } from '@/services/recommendationService'

  // The sliders that say what to recommend.
  let { knobs, set = $bindable(), onchange }: { knobs: WalrusKnob[]; set: Record<string, number>; onchange: () => void } = $props()
  const ends = (k: WalrusKnob) => {
    if (k.low || k.high) return { title: k.label, low: k.low, high: k.high }
    const [low, high] = k.label.split('<->').map((s) => s.trim())
    return high ? { low, high } : { title: k.label, low: k.min, high: k.max }
  }
  function put(k: WalrusKnob, v: number) {
    set = { ...set, [k.id]: v }
    onchange()
  }
</script>

<div class="card knobs">
  {#each knobs as k (k.id)}
    {@const e = ends(k)}
    <label title={k.help}>
      {#if e.title}<span class="small strong">{e.title}</span>{/if}
      <span class="row between tiny muted"><span>{e.low}</span><span>{e.high}</span></span>
      <input type="range" min={k.min} max={k.max} step={(k.max - k.min) / 20 || 0.05} value={set[k.id] ?? k.default} oninput={(ev) => put(k, Number(ev.currentTarget.value))} />
    </label>
  {/each}
  <button class="btn ghost small" onclick={() => { set = Object.fromEntries(knobs.map((k) => [k.id, k.default])); onchange() }}>{t('reset')}</button>
</div>

<style>
  .knobs { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 0.9rem 1.6rem; align-items: end; }
  label { display: flex; flex-direction: column; gap: 0.15rem; }
  input { width: 100%; accent-color: var(--accent); }
</style>
