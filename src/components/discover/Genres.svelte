<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import type { DiscoverGenre } from '@/services/discoverService'
  import type { CuratedListDiscoverEntry } from '@/types'
  import Fan from '@/ui/Fan.svelte'
  import Rail from '@/ui/Rail.svelte'
  import Poster from '@/components/media/Poster.svelte'
  import Block from './Block.svelte'
  import ListCard from './ListCard.svelte'

  // The genres, and what is in the one picked.
  let { genres, lists, value, onpick }: { genres: DiscoverGenre[]; lists: CuratedListDiscoverEntry[]; value: string; onpick: (genre: string) => void } = $props()
  const now = $derived(genres.find((g) => g.genre.toLowerCase() === value.toLowerCase()))
  const matching = $derived(now ? lists.filter((l) => l.genres?.includes(now.genre)) : [])
</script>

<Block title={t('exploreByGenre')} icon="tag" hint={t('exploreByGenreSubtitle')}>
  <div class="scroll-x">
    <button class="chip" class:on={!now} onclick={() => onpick('')}>{t('allGenres')}</button>
    {#each genres as g (g.genre)}<button class="chip" class:on={now === g} onclick={() => onpick(g.genre)}>{g.genre}<span class="tiny nums">{g.items.length}</span></button>{/each}
  </div>
  {#if now}
    <div class="covers">{#each now.items.slice(0, 18) as it (it.id)}<Poster item={it} typed />{/each}</div>
    {#if matching.length}<Rail size={210}>{#each matching as l (l.id)}<ListCard list={l} />{/each}</Rail>{/if}
  {:else}
    <div class="tiles">
      {#each genres.slice(0, 8) as g (g.genre)}
        <button class="card" onclick={() => onpick(g.genre)}>
          <Fan covers={g.items.filter((i) => i.coverUrl).slice(0, 3).map((i) => i.coverUrl)} title={g.genre} width={66} height={106} />
          <span class="strong cut">{g.genre}</span><span class="muted tiny">{t('nWorks', { n: g.items.length })}</span>
        </button>
      {/each}
    </div>
  {/if}
</Block>

<style>
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 0.8rem; }
  .card { display: flex; flex-direction: column; min-width: 0; text-align: left; }
  .card > :global(.fan) { margin-bottom: 0.7rem; }
  .card:hover { background: var(--fill); }
  @container screen (max-width: 620px) { .tiles { grid-template-columns: 1fr 1fr; } }
</style>
