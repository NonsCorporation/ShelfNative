<script lang="ts">
  import { untrack } from 'svelte'
  import { t } from '@/state/i18n.svelte'
  import type { Episode, EpisodeInput } from '@/services/librarianService'
  import DateField from '@/ui/DateField.svelte'
  let { episode: e, label, onsave, oncancel }: { episode: Partial<Episode> & { season: number; number: number }; label: string; onsave: (e: EpisodeInput) => Promise<unknown>; oncancel: () => void } = $props()
  let f = $state(untrack(() => ({ season: String(e.season), number: String(e.number), title: e.title ?? '', air: e.air_date?.slice(0, 10) ?? '', min: e.runtime_min ? String(e.runtime_min) : '', still: e.still_url ?? '', text: e.overview ?? '' })))
  let busy = $state(false)
  async function save(ev: SubmitEvent) {
    ev.preventDefault()
    busy = true
    const season = parseInt(f.season)
    await onsave({ season: Number.isNaN(season) ? 1 : season, number: parseInt(f.number) || 1, title: f.title || undefined, air_date: f.air || undefined, runtime_min: parseInt(f.min) || undefined, still_url: f.still || undefined, overview: f.text || undefined })
    busy = false
  }
</script>

<form class="card col" onsubmit={save}>
  <div class="four"><label class="field"><span>{t('season')}</span><input class="input" type="number" min="0" bind:value={() => f.season, (v) => (f.season = String(v))} /></label><label class="field"><span>{t('episodeNumber')}</span><input class="input" type="number" min="1" bind:value={() => f.number, (v) => (f.number = String(v))} /></label><div class="field"><span>{t('airDate')}</span><DateField bind:value={f.air} /></div><label class="field"><span>{t('runtimeMin')}</span><input class="input" type="number" min="0" bind:value={() => f.min, (v) => (f.min = String(v ?? ''))} /></label></div>
  <label class="field"><span>{t('episodeTitle')}</span><input class="input" bind:value={f.title} /></label>
  <label class="field"><span>{t('stillUrl')}</span><input class="input" bind:value={f.still} /></label>
  <label class="field"><span>{t('synopsis')}</span><textarea class="input" rows="2" bind:value={f.text}></textarea></label>
  <div class="row end"><button type="button" class="btn ghost" onclick={oncancel}>{t('cancel')}</button><button class="btn primary" disabled={busy}>{label}</button></div>
</form>

<style>.four { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 0.7rem; }</style>
