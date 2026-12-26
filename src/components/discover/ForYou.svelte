<script lang="ts">
  import { untrack } from 'svelte'
  import { i18n, t } from '@/state/i18n.svelte'
  import { auth } from '@/state/auth.svelte'
  import { recommendationService, type WalrusForYouItem, type WalrusKnob, type WalrusPreset } from '@/services/recommendationService'
  import { mapMedia } from '@/services/catalogService'
  import type { MediaType } from '@/types'
  import Icon from '@/ui/Icon.svelte'
  import Rail from '@/ui/Rail.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import Knobs from '@/components/media/Knobs.svelte'
  import Poster from '@/components/media/Poster.svelte'
  import Why from '@/components/media/Why.svelte'
  import Block from './Block.svelte'

  // What the server picks for you, which can be tuned.
  let items = $state.raw<WalrusForYouItem[]>([])
  let knobs = $state.raw<WalrusKnob[]>([])
  let presets = $state.raw<WalrusPreset[]>([])
  let on = $state(false)
  let rec = $state('')
  let type = $state<'' | MediaType>('')
  let preset = $state('')
  let set = $state<Record<string, number>>({})
  let tuning = $state(false)
  let why = $state.raw<WalrusForYouItem | null>(null)

  let seq = 0
  let timer: ReturnType<typeof setTimeout>
  const uniq = <T, K>(list: T[], by: (x: T) => K) => [...new Map(list.map((x) => [by(x), x])).values()]

  async function load() {
    const id = ++seq
    const snap = $state.snapshot(set)
    const r = await recommendationService.getForYou({ limit: 16, type, preset: preset || undefined, knobs: Object.keys(snap).length ? snap : undefined, locale: i18n.language }).catch(() => null)
    if (id !== seq) return
    if (!r) return void (on = false)
    on = r.enabled
    rec = r.rec_id ?? ''
    items = uniq(r.items, (x) => x.media.id)
    if (r.knobs?.length) knobs = uniq(r.knobs, (k) => k.id)
    if (r.presets?.length) presets = uniq(r.presets, (p) => p.id)
    if (r.applied_knobs && !Object.keys(set).length) set = r.applied_knobs
  }
  $effect(() => {
    const uid = auth.user?.id
    void i18n.language
    if (!uid) return
    untrack(() => void load())
    return () => {
      seq++
      clearTimeout(timer)
    }
  })
  const tuned = () => (clearTimeout(timer), (timer = setTimeout(load, 220)))
  const name = (id: string) => id.replaceAll('_', ' ').replace(/^\w/, (c) => c.toUpperCase())
</script>

{#if on && (items.length || type)}
  <Block title={t('forYou')} icon="sparkles">
    {#snippet aside()}
      <Tabs value={type} options={[{ id: '', label: t('all') }, { id: 'book', label: t('books') }, { id: 'movie', label: t('movies') }, { id: 'series', label: t('seriesPlural') }]} onpick={(v) => { type = v; void load() }} />
      {#if knobs.length}<button class="chip" class:on={tuning} aria-label={t('tuneRecommendations')} title={t('tuneRecommendations')} onclick={() => (tuning = !tuning)}><Icon name="sliders" size={16} /></button>{/if}
    {/snippet}
    {#if tuning}
      {#if presets.length}<div class="scroll-x">{#each presets as p (p.id)}<button class="chip" class:on={preset === p.id} onclick={() => { preset = p.id; set = { ...p.knobs }; tuned() }}>{name(p.id)}</button>{/each}</div>{/if}
      <Knobs {knobs} bind:set onchange={() => { preset = ''; tuned() }} />
    {/if}
    <Rail size={138}>
      {#each items as r (r.media.id)}
        <div>
          <Poster item={mapMedia(r.media as never)} typed={!type} />
          {#if r.reason}<button class="muted tiny clamp2 why" onclick={() => (why = r)}>{r.reason}</button>{/if}
        </div>
      {/each}
    </Rail>
  </Block>
{/if}
{#if why}<Why item={why} {rec} onClose={() => (why = null)} />{/if}

<style>
  .why { margin-top: 0.3rem; text-align: left; }
  .why:hover { color: var(--accent); }
</style>
