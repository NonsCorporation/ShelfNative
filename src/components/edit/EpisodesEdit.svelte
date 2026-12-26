<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, failed, toast } from '@/state/app.svelte'
  import { change, librarian } from '@/state/edit.svelte'
  import { librarianService as api, type Episode, type EpisodeInput } from '@/services/librarianService'
  import type { MediaItem } from '@/types'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import EpisodeForm from './EpisodeForm.svelte'

  let { item, onchange }: { item: MediaItem; onchange: () => void } = $props()
  const ref = $derived(item.uuid ?? item.id)
  let list = $state.raw<Episode[] | null>(null)
  let doing = $state<number | 'add' | null>(null)
  let busy = $state(false)
  const load = () => api.getEpisodes(item.id).then((e) => (list = e), () => (list = []))
  $effect(() => void load())
  const seasons = $derived.by(() => {
    const m = new Map<number, Episode[]>()
    for (const e of list ?? []) m.set(e.season, [...(m.get(e.season) ?? []), e])
    return [...m].sort((a, b) => a[0] - b[0]).map(([n, l]) => ({ n, l: l.sort((a, b) => a.number - b.number) }))
  })
  const next = $derived.by(() => { const s = seasons.at(-1); return s ? { season: s.n, number: (s.l.at(-1)?.number ?? 0) + 1 } : { season: 1, number: 1 } })
  async function set(r: ReturnType<typeof change>) {
    const x = await r
    if (!x) return
    doing = null
    if (x === 'sent') return toast(t('suggestionSent'))
    await load()
    onchange()
  }
  const add = (e: EpisodeInput) => set(change(() => api.addEpisode(item.id, e), 'add_episode', ref, e))
  const save = (id: number) => (e: EpisodeInput) => set(change(() => api.updateEpisode(item.id, id, e), 'update_episode', `${ref}/${id}`, e))
  const drop = (id: number) => set(change(() => api.deleteEpisode(item.id, id), 'delete_episode', `${ref}/${id}`, {}))
  async function dropSeason(season: number, count: number) {
    if (!(await ask({ title: t('deleteSeason'), message: t('confirmDeleteSeason', { season, count }), confirm: t('delete'), danger: true }))) return
    await api.deleteSeason(item.id, season).then(() => (load(), onchange()), failed)
  }
  async function refresh() {
    busy = true
    await api.refreshEpisodes(item.id).then((r) => (toast(t('episodesFound', { n: r.added })), load(), onchange()), failed)
    busy = false
  }
</script>

<div class="row between wrap"><h3>{t('episodesTitle')} <span class="muted nums">{list?.length ?? ''}</span></h3><div class="row"><button class="btn small" onclick={() => (doing = 'add')}><Icon name="plus" size={15} />{t('addEpisode')}</button>{#if librarian() && item.tmdbId}<button class="btn small" disabled={busy} onclick={refresh}><Icon name="refresh" size={15} />{t(busy ? 'importing' : 'importFromTmdb')}</button>{/if}</div></div>
{#if doing === 'add'}<EpisodeForm episode={next} label={t('addEpisode')} onsave={add} oncancel={() => (doing = null)} />{/if}
{#if !list}<Skeleton count={3} />{:else if !list.length}<p class="muted">{t('noEpisodesYet')}</p>{/if}
{#each seasons as s (s.n)}
  <details open={seasons.length < 3}>
    <summary class="row"><b class="grow">{s.n ? `${t('season')} ${s.n}` : t('specials')} <span class="muted nums">{s.l.length}</span></b>{#if librarian()}<IconButton icon="trash" size={16} danger label={t('deleteSeason')} onclick={() => dropSeason(s.n, s.l.length)} />{/if}</summary>
    {#each s.l as e (e.id)}
      {#if doing === e.id}<EpisodeForm episode={e} label={t('save')} onsave={save(e.id)} oncancel={() => (doing = null)} />
      {:else}<div class="row one"><span class="muted nums n">{e.number}</span><span class="grow small"><b>{e.title || `${t('season')} ${e.season}`}</b><br /><span class="muted">{[e.air_date?.slice(0, 10), e.runtime_min && t('minutesN', { n: e.runtime_min })].filter(Boolean).join(' · ')}</span></span><IconButton icon="pencil" size={16} label="{t('edit')}: {e.title || e.number}" onclick={() => (doing = e.id)} /><IconButton icon="trash" size={16} danger label="{t('delete')}: {e.title || e.number}" onclick={() => drop(e.id)} /></div>{/if}
    {/each}
  </details>
{/each}

<style>summary { cursor: pointer; list-style: none; padding: 0.4rem 0; } .one { padding: 0.25rem 0; gap: 0.3rem; } .n { width: 2rem; }</style>
