<script lang="ts">
  import Icon, { type IconName } from './Icon.svelte'
  // Something that is on or off, with what it means.
  let { checked = $bindable(false), label, hint, icon, disabled = false, onchange }: { checked?: boolean; label: string; hint?: string; icon?: IconName; disabled?: boolean; onchange?: (on: boolean) => void } = $props()
</script>

<label class="row" class:off={disabled}>
  {#if icon}<Icon name={icon} size={19} />{/if}
  <span class="grow"><span class="small strong">{label}</span>{#if hint}<span class="muted tiny">{hint}</span>{/if}</span>
  <input type="checkbox" role="switch" bind:checked {disabled} onchange={() => onchange?.(checked)} />
</label>

<style>
  label { gap: 0.8rem; min-height: 40px; }
  label > :global(svg) { color: var(--muted); }
  .grow > span { display: block; }
  .off { opacity: 0.5; }
</style>
