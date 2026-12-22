<script lang="ts" module>
  export type Episode = { id: number; uuid?: string; season: number; number: number; title?: string; overview?: string; air_date?: string; runtime_min?: number; still_url?: string }
</script>

<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed, toast } from '@/state/app.svelte'
  import { auth, signedIn } from '@/state/auth.svelte'
  import { authedFetch } from '@/lib/api'
  import { showDate } from '@/lib/dates'
  import { picture } from '@/lib/native'
  import { isLibrarian, librarianService } from '@/services/librarianService'
  import { libraryService } from '@/services/libraryService'
  import Icon from '@/ui/Icon.svelte'
  import EpisodeDialog from './EpisodeDialog.svelte'

  // A series' episodes by season: which are seen, and the next one.
  let { id }: { id: string } = $props()
  type Got = { seasons: { season: number; episodes: Episode[] }[]; watched: Record<string, number>; watched_count: number; total: number }
  let got = $state<Got | null>(null)
  let season = $state<number | null>(null)
  let looking = $state(false)
  let shown = $state<Episode | null>(null)
  const load = async () => {
    const r = await authedFetch(`/api/media/${id}/episodes`)
    if (r.ok) got = await r.json()
  }
  $effect(() => void load().catch(() => {}))
  const all = $derived(got?.seasons.flatMap((s) => s.episodes) ?? [])
  const next = $derived(all.find((e) => !got!.watched[e.id]))
  const now = $derived(got?.seasons.find((s) => s.season === (season ?? next?.season ?? got?.seasons[0]?.season)))
  const name = (s: number) => (s ? `${t('season')} ${s}` : t('specials'))

  async function watch(e: Episode) {
    if (!got || !signedIn('shelf')) return
    const on = !got.watched[e.id]
    if (on) got.watched[e.id] = Math.floor(Date.now() / 1000)
    else delete got.watched[e.id]
    got.watched_count += on ? 1 : -1
    await libraryService.setEpisodeWatched(e.id, on).catch(failed)
  }
  async function fetchNew() {
    looking = true
    try {
      const { added } = await librarianService.refreshEpisodes(id)
      if (added) await load()
      toast(added ? t('episodesAdded', { count: added }) : t('noNewEpisodes'))
    } catch (e) {
      failed(e)
    }
    looking = false
  }
</script>

{#if got && (got.total || isLibrarian(auth.user?.role))}
  <section id="episodes">
    <div class="row between">
      <h2>{t('episodes')} <span class="muted small nums">{got.watched_count}/{got.total}</span></h2>
      {#if isLibrarian(auth.user?.role)}<button class="btn ghost small" disabled={looking} onclick={fetchNew}><Icon name="refresh" size={15} />{t('fetchNewEpisodes')}</button>{/if}
    </div>
    {#if got.total}
      <div class="bar"><i style:width="{(got.watched_count / got.total) * 100}%"></i></div>
      {#if auth.user}
        {#if next}<div class="row card up"><div class="grow"><span class="tiny muted">{t('epNextUp')}</span><p class="strong cut">S{next.season} · E{next.number} {next.title ?? ''}</p></div><button class="btn primary small" onclick={() => watch(next!)}><Icon name="check" size={16} />{t('markWatched')}</button></div>
        {:else}<p class="small" style:color="var(--done)">{t('epAllWatched')}</p>{/if}
      {/if}
      {#if got.seasons.length > 1}<div class="scroll-x">{#each got.seasons as s (s.season)}<button class="chip" class:on={s === now} onclick={() => (season = s.season)}>{name(s.season)}</button>{/each}</div>{/if}
      <div class="eps">
        {#each now?.episodes ?? [] as e (e.id)}
          <div class="row ep">
            <button class="row grow" onclick={() => (shown = e)}>
              <span class="still">{#if e.still_url}<img src={picture(e.still_url)} alt="" loading="lazy" />{:else}<Icon name="tv" size={20} />{/if}</span>
              <span class="grow"><span class="strong small clamp2">{e.number}. {e.title || name(e.season)}</span><span class="muted tiny">{[showDate(e.air_date), e.runtime_min && t('minutesN', { n: e.runtime_min })].filter(Boolean).join(' · ')}</span>{#if e.overview}<span class="muted tiny clamp2">{e.overview}</span>{/if}</span>
            </button>
            {#if auth.user}<button class="tick" class:on={got.watched[e.id]} aria-pressed={!!got.watched[e.id]} title={t(got.watched[e.id] ? 'watched' : 'markWatched')} aria-label={t(got.watched[e.id] ? 'watched' : 'markWatched')} onclick={() => watch(e)}><Icon name="check" size={16} /></button>{/if}
          </div>
        {/each}
      </div>
    {/if}
  </section>
{/if}
{#if shown}<EpisodeDialog uuid={shown.uuid} series={id} season={shown.season} number={shown.number} onClose={() => (shown = null)} />{/if}

<style>
  section { display: flex; flex-direction: column; gap: 0.8rem; scroll-margin-top: 1rem; }
  .bar { height: 6px; border-radius: 9px; background: var(--fill); overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: inherit; background: var(--accent); transition: width 200ms ease; }
  .up { padding: 0.7rem 0.9rem; }
  .ep { padding: 0.35rem 0; }
  .ep > button:first-child { text-align: left; gap: 0.9rem; }
  .ep .grow > span { display: block; }
  .ep .clamp2 { display: -webkit-box; }
  .ep .still { display: grid; place-items: center; width: 112px; aspect-ratio: 16 / 9; flex-shrink: 0; border-radius: 9px; overflow: hidden; background: var(--fill); color: var(--muted); }
  .still img { width: 100%; height: 100%; object-fit: cover; }
  .tick { display: grid; place-items: center; width: 34px; height: 34px; flex-shrink: 0; border-radius: 50%; border: 1.5px solid var(--line); color: var(--muted); }
  .tick:hover { border-color: var(--accent); color: var(--accent); }
  .tick.on { background: var(--accent); border-color: var(--accent); color: var(--bg); }
</style>
