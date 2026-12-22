<script lang="ts">
  import Icon, { type IconName } from './Icon.svelte'

  // A round button that is only its icon.
  let { icon, label, size = 18, danger = false, pressed, filled = false, count = 0, tally = 0, onclick }: {
    icon: IconName
    /** What it does, for the tooltip and screen readers. */
    label: string
    size?: number
    /** It deletes something: red under the pointer. */
    danger?: boolean
    /** A button that is on or off: on, it is filled with the accent. */
    pressed?: boolean
    filled?: boolean
    /** How many are new, on its corner. */
    count?: number
    /** How many there are, beside the icon. */
    tally?: number
    onclick?: (e: MouseEvent) => void
  } = $props()
</script>

<button type="button" class:danger class:on={pressed} class:tally={tally > 0} aria-pressed={pressed} {onclick} title={label} aria-label={label}>
  <Icon name={icon} {size} {filled} />
  {#if count}<b class="nums">{count > 99 ? '99+' : count}</b>{/if}
  {#if tally}<span class="nums">{tally}</span>{/if}
</button>

<style>
  button { position: relative; display: grid; place-items: center; width: 34px; height: 34px; flex-shrink: 0; border-radius: 50%; color: var(--muted); transition: background-color 120ms ease, color 120ms ease; }
  .tally { display: flex; align-items: center; justify-content: center; gap: 0.3rem; width: auto; padding: 0 0.6rem; border-radius: 999px; font-size: 0.82rem; font-weight: 600; }
  .tally.on { background: none; }
  button:hover { color: var(--fg); background: var(--fill); }
  button.on { color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, transparent); }
  button.danger:hover { color: var(--danger); background: color-mix(in srgb, var(--danger) 14%, transparent); }
  b { position: absolute; top: 1px; right: 0; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 999px; font-size: 10px; line-height: 16px; color: #fff; background: var(--danger); }
  :global(html.mobile) .tally { width: auto; }
  :global(html.mobile) button { width: 44px; height: 44px; }
  :global(html.mobile) .tally { width: auto; }
  :global(html.mobile) b { top: 5px; right: 4px; }
</style>
