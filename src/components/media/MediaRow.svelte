<script lang="ts">
  import type { Snippet } from 'svelte'
  import { t } from '@/state/i18n.svelte'
  import { showDate } from '@/lib/dates'
  import { mediaPath } from '@/lib/paths'
  import { STATUS_COLOR, statusLabel } from '@/lib/shelf'
  import { TYPE_META } from '@/lib/typeMeta'
  import { reviewToPlainText } from '@/lib/reviewText'
  import type { MediaItem } from '@/types'
  import Cover from '@/ui/Cover.svelte'
  import Icon from '@/ui/Icon.svelte'

  // One line of a list: cover, title, who made it, and what you did with it.
  let { item, progress, selected, onselect, ondetails, right, below }: {
    item: MediaItem
    progress?: { label: string; pct: number }
    selected?: boolean
    onselect?: () => void
    ondetails?: () => void
    right?: Snippet
    below?: Snippet
  } = $props()
  const picking = $derived(selected !== undefined)
  const last = $derived(
    ([['histFinished', item.finishedAt], ['histStarted', item.startedAt], ['histAdded', item.dateAdded]] as const).filter(([, d]) => d).sort((a, b) => b[1]!.localeCompare(a[1]!))[0],
  )
</script>

<div class="line" class:selected>
  <a href={mediaPath(item)} class="row grow" onclick={(e) => { if (picking) { e.preventDefault(); onselect?.() } }}>
    {#if picking}<span class="pick" class:on={selected}>{#if selected}<Icon name="check" size={14} />{/if}</span>{/if}
    <span class="c"><Cover url={item.coverUrl} title={item.title} author={item.author} /></span>
    <span class="grow col text">
      <span class="strong clamp2">{item.title}</span>
      <span class="muted small cut"><Icon name={TYPE_META[item.type].icon} size={13} /> {[item.author || item.director, item.year].filter(Boolean).join(' · ')}</span>
      <span class="row wrap small facts">
        {#if item.status}<span class="row st" style:--c={STATUS_COLOR[item.status]}><i></i>{statusLabel(item.type, item.status, t)}{progress?.label ? ` · ${progress.label}` : ''}</span>{/if}
        {#if item.rating}<span class="gold strong nums">★ {(item.rating / 2).toFixed(1)}</span>{/if}
        {#if last}<span class="muted">{t(last[0])} {showDate(last[1], true)}</span>{/if}
        {#if item.private}<span class="muted" title={t('incognitoOn')}><Icon name="eyeOff" size={13} /></span>{/if}
        {#if item.favorite}<span class="heart"><Icon name="heart" size={13} filled /></span>{/if}
      </span>
      {#if item.review}<span class="muted small clamp2">“{reviewToPlainText(item.review)}”</span>{/if}
    </span>
  </a>
  {@render below?.()}
  {#if right}<div class="right">{@render right()}</div>
  {:else if ondetails && !picking}<button class="more" title={t('historyTitle')} aria-label={t('historyTitle')} onclick={ondetails}><Icon name="clock" size={18} /></button>{/if}
</div>

<style>
  .line { display: flex; align-items: center; gap: 0.8rem; padding: 0.6rem; margin: 0 -0.6rem; border-radius: 14px; }
  .line:hover { background: var(--card); }
  .row.grow { gap: 1rem; }
  .c { width: 54px; flex-shrink: 0; }
  .text { gap: 0.15rem; -webkit-user-select: none; user-select: none; }
  .text :global(svg) { vertical-align: -2px; }
  .facts { gap: 0.2rem 0.8rem; }
  .st { gap: 0.4rem; }
  .st i { width: 8px; height: 8px; border-radius: 50%; background: var(--c); }
  .heart { color: #ff7a85; }
  .more { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; color: var(--muted); flex-shrink: 0; }
  .more:hover { background: var(--fill); color: var(--fg); }
  .right { flex-shrink: 0; max-width: 45%; }
  .pick { display: grid; place-items: center; width: 24px; height: 24px; flex-shrink: 0; border-radius: 50%; border: 2px solid var(--line); }
  .pick.on { color: var(--bg); background: var(--accent); border-color: var(--accent); }
</style>
