<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import Icon from './Icon.svelte'
  let { value = $bindable(''), placeholder = t('search'), autofocus = false, onsubmit, oninput }: { value?: string; placeholder?: string; autofocus?: boolean; onsubmit?: () => void; oninput?: () => void } = $props()
  let field: HTMLInputElement
  $effect(() => { if (autofocus) field.focus() })
  export const focus = () => (field.focus(), field.select())
</script>

<label>
  <Icon name="search" size={16} />
  <input bind:this={field} bind:value type="text" enterkeyhint="search" autocomplete="off" spellcheck="false" {placeholder} aria-label={placeholder} {oninput} onkeydown={(e) => e.key === 'Enter' && onsubmit?.()} />
  {#if value}<button type="button" aria-label={t('close')} onclick={() => { value = ''; oninput?.(); field.focus() }}><Icon name="close" size={15} /></button>{/if}
</label>

<style>
  label { display: flex; align-items: center; gap: 0.55rem; width: 100%; height: 36px; padding: 0 0.5rem 0 0.9rem; border-radius: 999px; color: var(--muted); background: var(--fill); border: 1px solid transparent; transition: border-color 120ms ease; }
  label:focus-within { border-color: color-mix(in srgb, var(--accent) 55%, transparent); }
  input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--fg); font: inherit; font-size: 0.9rem; }
  button { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; }
  :global(html.mobile) label { height: 46px; padding: 0 0.7rem 0 1.1rem; }
  :global(html.mobile) input { font-size: 1rem; }
</style>
