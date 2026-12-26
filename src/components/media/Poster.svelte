<script lang="ts">
  import type { Snippet } from 'svelte'
  import { t } from '@/state/i18n.svelte'
  import { noteStatus, own } from '@/state/library.svelte'
  import { setStatus } from '@/state/media.svelte'
  import type { CatalogItem } from '@/services/catalogService'
  import Icon from '@/ui/Icon.svelte'
  import MediaCard from './MediaCard.svelte'

  // A work from the catalog: on your shelf already, or one tap from "want to read".
  let { item, typed = false, rank, below }: { item: CatalogItem; typed?: boolean; rank?: number; below?: Snippet } = $props()
  const had = $derived(own(item.id))
  const author = $derived(item.type === 'book' ? item.author : item.director || item.author)
</script>

<div class="poster">
  <MediaCard item={{ ...item, author, status: had?.status }} {typed} {below} />
  {#if rank}<span class="rank nums">{rank}</span>{/if}
  {#if !had && /^\d+$/.test(item.id)}<button title={t('addToShelf')} aria-label={t('addToShelf')} onclick={() => setStatus(item, 'wishlist', (s) => noteStatus(item, s))}><Icon name="plus" size={17} /></button>{/if}
</div>

<style>
  .poster { position: relative; min-width: 0; container-type: inline-size; }
  .rank { position: absolute; top: 6px; left: 6px; min-width: 22px; padding: 0 6px; border-radius: 99px; text-align: center; font-size: 0.75rem; line-height: 22px; font-weight: 700; color: #fff; background: rgb(0 0 0 / 0.6); pointer-events: none; }
  button { position: absolute; right: 7px; top: calc(150cqw - 39px); display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; color: #fff; background: rgb(0 0 0 / 0.6); opacity: 0; transition: opacity 140ms ease, background-color 140ms ease; }
  .poster:hover button, button:focus-visible, :global(html.mobile) button { opacity: 1; }
  button:hover { background: var(--accent); }
</style>
