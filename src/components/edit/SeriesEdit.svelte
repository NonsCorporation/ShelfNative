<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, failed, toast } from '@/state/app.svelte'
  import { connectionService as api } from '@/services/connectionService'
  import type { Franchise, SeriesPageData } from '@/types'
  import Cover from '@/ui/Cover.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import MediaPicker from '@/components/media/MediaPicker.svelte'
  import Finder from './Finder.svelte'

  // A series: its name, its place in a universe, what is in it and in what order.
  let { uuid, onchange, ondelete }: { uuid: string; onchange?: () => void; ondelete?: () => void } = $props()
  let data = $state.raw<SeriesPageData | null>(null)
  let f = $state({ name: '', description: '', role: '' })
  let universe = $state<{ id: number; name: string } | null>(null)
  let adding = $state(false)
  let busy = $state(false)
  async function load(first = false) {
    const d = await api.getSeries(uuid)
    data = d
    if (d && first) {
      f = { name: d.series.name, description: d.series.description ?? '', role: d.series.role ?? '' }
      universe = d.series.franchise_id ? { id: d.series.franchise_id, name: d.franchise?.name ?? t('franchiseTitle') } : null
    }
  }
  $effect(() => void load(true))
  async function act(run: () => Promise<unknown>) {
    busy = true
    await run().then(() => load().then(() => onchange?.()), failed)
    busy = false
  }
  const save = () => act(async () => {
    const s = data!.series
    await api.updateSeries(uuid, { name: f.name.trim() || s.name, type: s.type, description: f.description.trim() || undefined, role: f.role || undefined, franchise_id: universe?.id ?? null, parent_series_id: s.parent_series_id ?? null })
    toast(t('saved'))
  })
  const put = (media_id: number, position: number, label?: string) => api.setSeriesItem(uuid, { media_id, position, label: label || undefined })
  const swap = (i: number, j: number) => act(() => { const a = data!.items[i], b = data!.items[j]; return Promise.all([put(a.media.id, b.position, a.label), put(b.media.id, a.position, b.label)]) })
  async function drop() {
    if (!(await ask({ title: t('deleteSeries'), message: t('deleteSeriesConfirm'), confirm: t('delete'), danger: true }))) return
    await api.deleteSeries(uuid).then(() => ondelete?.(), failed)
  }
</script>

{#if !data}<Skeleton count={3} />
{:else}
  <div class="col">
    <label class="field"><span>{t('seriesName')}</span><input class="input" bind:value={f.name} /></label>
    <label class="field"><span>{t('seriesDescription')}</span><textarea class="input" rows="3" bind:value={f.description}></textarea></label>
    <label class="field"><span>{t('seriesRole')}</span><select class="input" bind:value={f.role}><option value="">—</option>{#each ['main', 'spinoff', 'prequel', 'sequel', 'interquel'] as r (r)}<option value={r}>{t(`role_${r}`)}</option>{/each}</select></label>
    <div class="field"><span>{t('franchiseMembership')}</span>{#if universe}<span><span class="tag">{universe.name}<button aria-label={t('delete')} onclick={() => (universe = null)}><Icon name="close" size={12} /></button></span></span>{:else}<Finder placeholder={t('attachFranchise')} find={api.searchFranchises} make={(name) => api.createFranchise({ name })} making={(name) => t('createFranchiseNamed', { name })} onpick={(x: Franchise) => (universe = x)} />{/if}</div>
    <div class="row between"><button class="btn danger small" onclick={drop}><Icon name="trash" size={15} />{t('deleteSeries')}</button><button class="btn primary" disabled={busy} onclick={save}>{t(busy ? 'saving' : 'saveChanges')}</button></div>
    <p class="label">{t('seriesEntries', { n: data.items.length })}</p>
    {#each data.items as x, i (x.media.id)}
      <div class="row one">
        <span class="col ud"><button aria-label="{t('moveUp')}: {x.media.title}" disabled={!i || busy} onclick={() => swap(i, i - 1)}><Icon name="sortUp" size={14} /></button><button aria-label="{t('moveDown')}: {x.media.title}" disabled={i === data.items.length - 1 || busy} onclick={() => swap(i, i + 1)}><Icon name="sortDown" size={14} /></button></span>
        <span class="c"><Cover url={x.media.cover_url} title={x.media.title} /></span><b class="grow small clamp2">{x.media.title}</b>
        <input class="input n" type="number" step="0.5" aria-label={t('position')} title={t('position')} value={x.position} onchange={(e) => act(() => put(x.media.id, parseFloat(e.currentTarget.value) || 0, x.label))} />
        <input class="input l" placeholder={t('labelOptional')} aria-label={t('labelOptional')} value={x.label ?? ''} onchange={(e) => act(() => put(x.media.id, x.position, e.currentTarget.value.trim()))} />
        <IconButton icon="close" size={16} label="{t('removeLabel')}: {x.media.title}" onclick={() => act(() => api.removeSeriesItem(uuid, x.media.id))} />
      </div>
    {:else}<p class="muted small">{t('noEntriesYet')}</p>{/each}
    {#if adding}<MediaPicker type={data.series.type} picked={new Set(data.items.map((x) => String(x.media.id)))} limit={8} onpick={(m) => { if (!data!.items.some((x) => String(x.media.id) === m.id)) void act(() => put(Number(m.id), Math.max(0, ...data!.items.map((x) => x.position)) + 1)) }} />
    {:else}<div><button class="btn small" onclick={() => (adding = true)}><Icon name="plus" size={15} />{t('addWork')}</button></div>{/if}
  </div>
{/if}

<style>
  .one { gap: 0.5rem; }
  .ud { gap: 0; }
  .ud button { padding: 0.2rem; color: var(--muted); }
  .ud button:disabled { opacity: 0.25; }
  .c { width: 34px; flex-shrink: 0; }
  .n { width: 4.2rem; } .l { width: 7.5rem; }
  .tag { display: inline-flex; gap: 0.3rem; align-items: center; }
</style>
