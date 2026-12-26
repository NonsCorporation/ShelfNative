<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import type { Spotlights } from '@/services/discoverService'
  import type { MediaType } from '@/types'
  import Rail from '@/ui/Rail.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import Poster from '@/components/media/Poster.svelte'
  import Block from './Block.svelte'

  // What the most people have on a shelf, and how many are at it now.
  let { spotlights, more }: { spotlights: Spotlights; more?: string } = $props()
  let tab = $state<'all' | MediaType>('all')
  const items = $derived(
    [...new Map((tab === 'all' ? [...spotlights.book, ...spotlights.movie, ...spotlights.series].sort((a, b) => b.popularity - a.popularity) : spotlights[tab]).map((it) => [it.id, it])).values()].slice(0, 10),
  )
</script>

<Block title={t('popularNow')} icon="fire" {more}>
  {#snippet aside()}<Tabs value={tab} options={[{ id: 'all', label: t('filterAll') }, { id: 'book', label: t('books') }, { id: 'movie', label: t('movies') }, { id: 'series', label: t('seriesPlural') }]} onpick={(v) => (tab = v)} />{/snippet}
  <Rail size={138}>
    {#each items as it, i (it.id)}
      <Poster item={it} rank={i + 1} typed={tab === 'all'}>
        {#snippet below()}<span class="muted small cut">{#if it.communityRating > 0}<span class="gold nums">★ {it.communityRating.toFixed(1)}</span>{' '}{/if}{it.activeNow > 0 ? t(it.type === 'book' ? 'membersReading' : 'membersWatching', { n: it.activeNow }) : it.author || it.director}</span>{/snippet}
      </Poster>
    {/each}
  </Rail>
</Block>
