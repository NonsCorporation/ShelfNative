<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import Icon from './Icon.svelte'
  import Popover from './Popover.svelte'

  // A day, as "YYYY-MM-DD", or '' for none.
  let { value = $bindable(''), min, max, placeholder = '—', clearable = true, onchange }: {
    value?: string; min?: string; max?: string; placeholder?: string; clearable?: boolean; onchange?: (v: string) => void
  } = $props()

  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const parse = (s: string) => new Date(`${s}T12:00:00`)
  let month = $state(new Date())
  $effect(() => { month = value ? parse(value) : new Date() })
  const today = iso(new Date())
  const days = $derived.by(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1, 12)
    const lead = (first.getDay() + 6) % 7
    return Array.from({ length: 42 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), 1 - lead + i, 12))
  })
  const names = $derived(Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(i18n.language, { weekday: 'narrow' })))
  const move = (years: number, months: number) => (month = new Date(month.getFullYear() + years, month.getMonth() + months, 1, 12))
  const no = (d: string) => (!!min && d < min) || (!!max && d > max)
  function pick(d: string, close: () => void) {
    value = d
    onchange?.(d)
    close()
  }
</script>

<Popover label={value ? parse(value).toLocaleDateString(i18n.language, { dateStyle: 'long' }) : placeholder} width={288} class="input date">
  {#snippet trigger()}
    <Icon name="calendar" size={16} />
    <span class="grow cut" class:muted={!value}>{value ? parse(value).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' }) : placeholder}</span>
  {/snippet}
  {#snippet children(close)}
    <div class="head">
      <button onclick={() => move(-1, 0)} aria-label="−1">«</button><button onclick={() => move(0, -1)} aria-label={t('prev')}><Icon name="back" /></button>
      <span class="strong">{month.toLocaleDateString(i18n.language, { month: 'long', year: 'numeric' })}</span>
      <button onclick={() => move(0, 1)} aria-label={t('next')}><Icon name="chevron" /></button><button onclick={() => move(1, 0)} aria-label="+1">»</button>
    </div>
    <div class="days">
      {#each names as n, i (i)}<span class="tiny muted">{n}</span>{/each}
      {#each days as d (iso(d))}
        {@const day = iso(d)}
        <button class:out={d.getMonth() !== month.getMonth()} class:today={day === today} class:on={day === value} disabled={no(day)} onclick={() => pick(day, close)}>{d.getDate()}</button>
      {/each}
    </div>
    <div class="row between">
      <button class="btn ghost small" disabled={no(today)} onclick={() => pick(today, close)}>{t('today')}</button>
      {#if clearable && value}<button class="btn ghost small" onclick={() => pick('', close)}>{t('clearDate')}</button>{/if}
    </div>
  {/snippet}
</Popover>

<style>
  :global(.input.date) { display: flex; align-items: center; gap: 0.55rem; text-align: left; }
  .head { display: flex; align-items: center; margin-bottom: 0.5rem; }
  .head span { flex: 1; text-align: center; text-transform: capitalize; font-size: 0.9rem; }
  .head button, .days button { display: grid; place-items: center; height: 34px; border-radius: 10px; font-size: 0.86rem; }
  .head button { width: 32px; color: var(--muted); }
  .head button:hover, .days button:hover { background: var(--fill); }
  .days { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; margin-bottom: 0.5rem; text-align: center; }
  .out { opacity: 0.35; }
  .today { color: var(--accent); font-weight: 700; }
  .days .on { background: var(--accent); color: var(--bg); opacity: 1; }
  :global(html.mobile) .days button, :global(html.mobile) .head button { height: 44px; font-size: 1rem; }
</style>
