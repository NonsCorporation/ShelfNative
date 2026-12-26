<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { copy } from '@/state/app.svelte'
  import { SITE_URL } from '@/lib/api'
  import { mediaPath } from '@/lib/paths'
  import { showDate } from '@/lib/dates'
  import { picture } from '@/lib/native'
  import { getEpisodeByNumber, getEpisodeByUuid, type EpisodeDetailResponse } from '@/services/episodeService'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'

  // One episode, by its id or by the series, season and number.
  let { uuid, series, season, number, onClose }: { uuid?: string; series?: string | number; season?: number; number?: number; onClose: () => void } = $props()
  let got = $state.raw<EpisodeDetailResponse | null>()
  $effect(() => void (uuid ? getEpisodeByUuid(uuid) : getEpisodeByNumber(series!, season!, number!)).then((r) => (got = r), () => (got = null)))
  const e = $derived(got?.episode)
  const from = $derived(got?.series && mediaPath({ type: 'series', uuid: got.series.uuid, id: String(got.series.id) }))
</script>

<Dialog title={e ? `S${e.season} · E${e.number}` : t('episodeInfo')} {onClose}>
  <div class="col">
    {#if got === undefined}<Skeleton count={2} />
    {:else if !e}<p class="muted center">{t('itemNotFound')}</p>
    {:else}
      {#if e.still_url}<img src={picture(e.still_url)} alt="" />{/if}
      <h2>{e.title || `S${e.season}E${e.number}`}</h2>
      <p class="muted small">{[got?.series?.title, showDate(e.air_date), e.runtime_min && t('minutesN', { n: e.runtime_min }), e.watched && t('watched')].filter(Boolean).join(' · ')}</p>
      <p>{e.overview?.trim() || t('noDescription')}</p>
      <div class="row">
        {#if from}<a class="btn soft" href={from} onclick={onClose}>{got?.series?.title}</a>{/if}
        {#if from && e.uuid}<button class="btn ghost" onclick={() => copy(`${SITE_URL}${from}?episode=${e.uuid}`, t('linkCopied'))}><Icon name="share" size={16} />{t('share')}</button>{/if}
      </div>
    {/if}
  </div>
</Dialog>

<style>
  .col { gap: 0.8rem; }
  img { width: 100%; aspect-ratio: 16 / 9; object-fit: cover; border-radius: 14px; background: var(--fill); }
</style>
