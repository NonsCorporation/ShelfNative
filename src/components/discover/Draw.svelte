<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { TYPE_META } from '@/lib/typeMeta'
  import type { CatalogItem } from '@/services/catalogService'
  import { discoverService } from '@/services/discoverService'
  import type { MediaType } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon, { type IconName } from '@/ui/Icon.svelte'
  import Poster from '@/components/media/Poster.svelte'

  // Nothing in mind: say what you feel like, and turn over four cards.
  let { genres = [], pool, onClose }: { genres?: string[]; /** What to deal from when the server does not pick for you. */ pool: CatalogItem[]; onClose: () => void } = $props()

  const MOODS: { id: string; icon: IconName; color: string; genres: string[] }[] = [
    { id: 'moodCozy', icon: 'home', color: '#e5a86b', genres: ['romance', 'comedy', 'slice of life', 'family', 'feel-good', 'friendship', 'contemporary'] },
    { id: 'moodThrilling', icon: 'fire', color: '#e57373', genres: ['thriller', 'action', 'crime', 'suspense', 'mystery', 'adventure', 'spy'] },
    { id: 'moodMind', icon: 'globe', color: '#64b5f6', genres: ['science fiction', 'sci-fi', 'psychological', 'dystopia', 'mystery', 'speculative'] },
    { id: 'moodHeart', icon: 'heart', color: '#f06292', genres: ['drama', 'tragedy', 'romance', 'historical', 'coming of age'] },
    { id: 'moodWhimsical', icon: 'sparkles', color: '#ba8bf0', genres: ['fantasy', 'animation', 'adventure', 'magic', 'fairy', 'myth'] },
    { id: 'moodDark', icon: 'eyeOff', color: '#8fa3c7', genres: ['horror', 'thriller', 'crime', 'noir', 'gothic', 'dark', 'war'] },
    { id: 'moodEpic', icon: 'trophy', color: '#4dd0a1', genres: ['fantasy', 'adventure', 'epic', 'historical', 'war', 'science fiction'] },
    { id: 'moodFunny', icon: 'thumbUp', color: '#e0b32e', genres: ['comedy', 'humor', 'satire', 'parody'] },
  ]
  const ERAS: { id: string; from?: number; to?: number }[] = [
    { id: '' }, { id: '–1979', to: 1979 }, { id: '1980–89', from: 1980, to: 1989 }, { id: '1990–99', from: 1990, to: 1999 }, { id: '2000–09', from: 2000, to: 2009 }, { id: '2010–19', from: 2010, to: 2019 }, { id: '2020+', from: 2020 },
  ]
  let type = $state<MediaType | ''>('')
  let moods = $state<string[]>([])
  let picked = $state<string[]>([])
  let era = $state('')
  let hand = $state.raw<CatalogItem[] | null>(null)
  let open = $state<string[]>([])
  let widened = $state(false)
  let busy = $state(false)
  const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  /** Four that fit; when there are not as many, ever looser. */
  function fromPool(e: (typeof ERAS)[number], words: Set<string>) {
    const all = [...new Map(pool.map((i) => [i.id, i])).values()].sort(() => Math.random() - 0.5)
    const had = new Set(hand?.map((i) => i.id))
    all.sort((a, b) => Number(had.has(a.id)) - Number(had.has(b.id)) || Number(!a.coverUrl) - Number(!b.coverUrl))
    const kind = (i: CatalogItem) => !type || i.type === type
    const genre = (i: CatalogItem) => !words.size || (i.genre ?? []).some((g) => [...words].some((w) => g.toLowerCase().includes(w)))
    const when = (i: CatalogItem) => (!e.from && !e.to) || (!!i.year && i.year >= (e.from ?? 0) && i.year <= (e.to ?? 9999))
    const exact = all.filter((i) => kind(i) && genre(i) && when(i))
    hand = [...new Set([...exact, ...all.filter((i) => kind(i) && genre(i)), ...all.filter(kind)])].slice(0, 4)
    widened = exact.length < hand.length
  }
  async function deal() {
    busy = true
    const e = ERAS.find((x) => x.id === era)!
    const words = new Set([...picked.map((g) => g.toLowerCase()), ...MOODS.filter((m) => moods.includes(m.id)).flatMap((m) => m.genres)])
    const r = await discoverService.draw({ type: type || undefined, genres: [...words], yearMin: e.from, yearMax: e.to, exclude: hand?.map((i) => i.id), limit: 4 })
    if (r.walrus && r.items.length) {
      hand = r.items
      widened = r.widened
    } else fromPool(e, words)
    open = []
    busy = false
  }
</script>

<Dialog title={t('drawTitle')} {onClose} onBack={hand ? () => (hand = null) : undefined} width={720} action={hand ? { label: t('drawAgain'), run: deal, disabled: busy } : { label: t('drawDeal'), run: deal, disabled: busy }}>
  {#if hand}
    {#if hand.length}
      <p class="muted small center">{open.length < hand.length ? t('drawPick') : widened ? t('drawWidened') : t('drawOpen')}</p>
      <div class="hand">
        {#each hand as it, i (it.id)}
          <div class="slot" style:animation-delay="{i * 90}ms">
            {#if open.includes(it.id)}<div class="up"><Poster item={it} typed /></div>
            {:else}<button class="down" aria-label={t('drawPick')} onclick={() => (open = [...open, it.id])}><Icon name="sparkles" size={30} /></button>{/if}
          </div>
        {/each}
      </div>
      {#if open.length < hand.length}<div class="center"><button class="btn soft" onclick={() => (open = hand!.map((i) => i.id))}><Icon name="eye" size={16} />{t('drawAll')}</button></div>{/if}
    {:else}<Empty icon="dice" title={t('drawNone')} />{/if}
  {:else}
    <div class="col steps">
      <div class="col"><h3>{t('drawWhat')}</h3><div class="row wrap">
        <button class="chip" class:on={!type} onclick={() => (type = '')}>{t('all')}</button>
        {#each [['book', 'books'], ['movie', 'movies'], ['series', 'seriesPlural']] as const as [k, l] (k)}<button class="chip" class:on={type === k} onclick={() => (type = k)}><Icon name={TYPE_META[k].icon} size={15} />{t(l)}</button>{/each}
      </div></div>
      <div class="col"><h3>{t('drawFeel')}</h3><div class="moods">
        {#each MOODS as m (m.id)}<button class="mood" class:on={moods.includes(m.id)} style:--c={m.color} onclick={() => (moods = flip(moods, m.id))}><Icon name={m.icon} size={22} /><span class="small strong">{t(m.id)}</span></button>{/each}
      </div></div>
      {#if genres.length}<div class="col"><h3>{t('genre')}</h3><div class="row wrap">{#each genres.slice(0, 14) as g (g)}<button class="chip" class:on={picked.includes(g)} onclick={() => (picked = flip(picked, g))}>{g}</button>{/each}</div></div>{/if}
      <div class="col"><h3>{t('drawWhen')}</h3><div class="row wrap">{#each ERAS as e (e.id)}<button class="chip nums" class:on={era === e.id} onclick={() => (era = e.id)}>{e.id || t('all')}</button>{/each}</div></div>
    </div>
  {/if}
</Dialog>

<style>
  .steps { gap: 1.5rem; }
  .moods { display: grid; grid-template-columns: repeat(auto-fill, minmax(116px, 1fr)); gap: 0.6rem; }
  .mood { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.45rem; min-height: 84px; border-radius: 16px; background: color-mix(in srgb, var(--c) 10%, transparent); border: 2px solid transparent; }
  .mood :global(svg) { color: var(--c); }
  .mood.on { border-color: var(--c); background: color-mix(in srgb, var(--c) 20%, transparent); }
  .hand { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1rem; margin: 1.2rem 0 1.4rem; }
  .slot { animation: rise 360ms ease backwards; }
  .up { animation: turn 340ms ease; }
  .down { display: grid; place-items: center; width: 100%; aspect-ratio: 2 / 3; border-radius: 12px; color: #fff; background: linear-gradient(145deg, color-mix(in srgb, var(--accent) 80%, #fff), color-mix(in srgb, var(--accent) 75%, #000)); transition: transform 160ms ease; }
  .down:hover { transform: translateY(-6px) rotate(-1deg); }
  @keyframes turn { from { transform: perspective(700px) rotateY(90deg); } }
  @media (max-width: 640px) { .hand { grid-template-columns: 1fr 1fr; } .slot { max-width: 190px; } }
</style>
