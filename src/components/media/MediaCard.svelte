<script lang="ts">
  import type { Snippet } from 'svelte'
  import { t } from '@/state/i18n.svelte'
  import { mediaPath } from '@/lib/paths'
  import { STATUS_COLOR, statusLabel } from '@/lib/shelf'
  import { TYPE_META } from '@/lib/typeMeta'
  import type { MediaType, ShelfStatus } from '@/types'
  import Cover from '@/ui/Cover.svelte'
  import Icon from '@/ui/Icon.svelte'

  // A cover with its title under it, as on a shelf.
  type Shown = { id: string | number; uuid?: string; type: MediaType; title: string; author?: string; year?: number; coverUrl?: string; rating?: number; review?: string; status?: ShelfStatus; favorite?: boolean; private?: boolean }
  let { item, typed = false, progress, selected, onselect, below }: {
    item: Shown
    /** Say whether it is a book, a film or a series: where they are mixed. */
    typed?: boolean
    progress?: { label: string; pct: number }
    /** Being picked: true or false once picking is on. */
    selected?: boolean
    onselect?: () => void
    /** What is under the title, instead of the author. */
    below?: Snippet
  } = $props()
  const picking = $derived(selected !== undefined)
  const meta = $derived(TYPE_META[item.type] ?? TYPE_META.book)
</script>

<a class="card-link" class:selected href={mediaPath({ ...item, id: String(item.id) })} onclick={(e) => { if (picking) { e.preventDefault(); onselect?.() } }}>
  <span class="art">
    <Cover url={item.coverUrl} title={item.title} author={item.author} />
    {#if item.status}<span class="status" style:--c={STATUS_COLOR[item.status]} title={statusLabel(item.type, item.status, t)}></span>{/if}
    <span class="marks">
      {#if item.private}<i><Icon name="eyeOff" size={12} /></i>{/if}
      {#if item.favorite}<i class="heart"><Icon name="heart" size={12} filled /></i>{/if}
      {#if typed}<i title={t(meta.labelKey)}><Icon name={meta.icon} size={12} /></i>{/if}
    </span>
    {#if progress?.pct}<span class="progress"><i style:width="{progress.pct}%"></i></span>{/if}
    {#if picking}<span class="pick" class:on={selected}>{#if selected}<Icon name="check" size={15} />{/if}</span>{/if}
  </span>
  <span class="title clamp2" title={item.title}>{item.title}</span>
  {#if below}{@render below()}{:else}
    <span class="muted small cut sub">
      {#if progress?.label}{progress.label}{:else}{#if item.rating}<span class="gold nums">★ {(item.rating / 2).toFixed(1)}</span>{' '}{/if}{item.author || item.year || ''}{/if}
    </span>
  {/if}
</a>

<style>
  .card-link { display: flex; flex-direction: column; min-width: 0; border-radius: 10px; }
  .art { position: relative; display: block; transition: translate 160ms ease; }
  .card-link:hover .art { translate: 0 -3px; }
  .title { margin-top: 0.55rem; font-size: 0.88rem; font-weight: 560; line-height: 1.3; }
  .sub { margin-top: 0.1rem; }
  .status { position: absolute; left: 7px; bottom: 7px; width: 11px; height: 11px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 2.5px rgb(255 255 255 / 0.92); }
  .marks { position: absolute; top: 6px; right: 6px; display: flex; gap: 4px; }
  .marks i { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; color: #fff; background: rgb(0 0 0 / 0.55); }
  .marks .heart { color: #ff7a85; }
  .progress { position: absolute; inset: auto 0 0; height: 5px; border-radius: 0 0 9px 9px; overflow: hidden; background: rgb(0 0 0 / 0.45); }
  .progress i { display: block; height: 100%; background: var(--gold); }
  .progress + .pick { bottom: 12px; }
  .art:has(.progress) .status { bottom: 12px; }
  .pick { position: absolute; inset: 0; border-radius: 9px; background: rgb(0 0 0 / 0.35); }
  .pick :global(svg) { position: absolute; top: 9px; left: 9px; }
  .pick::before { content: ''; position: absolute; top: 6px; left: 6px; width: 22px; height: 22px; border-radius: 50%; border: 2px solid #fff; }
  .pick.on { color: #fff; background: none; box-shadow: inset 0 0 0 3px var(--accent); }
  .pick.on::before { background: var(--accent); border-color: var(--accent); }
</style>
