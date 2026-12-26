<script lang="ts">
  import { i18n } from '@/state/i18n.svelte'
  // A month of a year.
  let { value, min, max, onpick }: { value: { y: number; m: number }; min: number; max: number; onpick: (v: { y: number; m: number }) => void } = $props()
  const years = $derived(Array.from({ length: Math.max(1, max - min + 1) }, (_, i) => max - i))
</script>

<span class="row"><select class="input" aria-label="Month" value={value.m} onchange={(e) => onpick({ ...value, m: Number(e.currentTarget.value) })}>{#each { length: 12 } as _, m (m)}<option value={m}>{new Date(2020, m, 1).toLocaleString(i18n.language, { month: 'long' })}</option>{/each}</select><select class="input" aria-label="Year" value={value.y} onchange={(e) => onpick({ ...value, y: Number(e.currentTarget.value) })}>{#each years as y (y)}<option value={y}>{y}</option>{/each}</select></span>

<style>span { gap: 0.3rem; } select { width: auto; min-height: 34px; padding-block: 0.2rem; text-transform: capitalize; }</style>
