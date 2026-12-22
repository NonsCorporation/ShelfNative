<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import { recommendationService, type MediaRecommendations, type WalrusKnob } from '@/services/recommendationService'
  import type { RecommendationItem } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Rail from '@/ui/Rail.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import MediaCard from './MediaCard.svelte'
  import Knobs from './Knobs.svelte'

  // More like this, which can be tuned, and why each one is there.
  let { id }: { id: string } = $props()
  let data = $state.raw<MediaRecommendations | null>(null)
  let knobs = $state.raw<WalrusKnob[]>([])
  let set = $state<Record<string, number>>({})
  let tuning = $state(false)
  let why = $state.raw<RecommendationItem | null>(null)
  let reasons = $state.raw<{ signal?: string; value?: number; because?: string }[]>([])
  let score = $state(1)

  async function load(tuned = false) {
    const r = await recommendationService.getRecommendations(id, { knobs: tuned ? $state.snapshot(set) : undefined, locale: i18n.language })
    data = r
    if (r.system_knobs?.length) knobs = r.system_knobs
    if (!tuned) set = r.system_applied_knobs ?? {}
  }
  $effect(() => void load())
  let timer: ReturnType<typeof setTimeout>
  const tuned = () => (clearTimeout(timer), (timer = setTimeout(() => load(true), 220)))

  async function explain(item: RecommendationItem) {
    why = item
    reasons = []
    if (!data?.system_rec_id) return
    const r = (await recommendationService.explain(data.system_rec_id, item.media.id).catch(() => null)) as { breakdown?: typeof reasons; score?: number } | null
    reasons = (r?.breakdown ?? []).filter((b) => (b.value ?? 0) > 0 || b.because)
    score = r?.score || 1
  }
</script>

{#if !data}<Skeleton count={1} />
{:else if data.system.length}
  <section>
    <div class="row between"><h2>{t('recommendationsSystem')}</h2>{#if knobs.length}<button class="chip" class:on={tuning} onclick={() => (tuning = !tuning)}><Icon name="sliders" size={15} />{t('tuneRecommendations')}</button>{/if}</div>
    {#if tuning}<Knobs {knobs} bind:set onchange={tuned} />{/if}
    <Rail>
      {#each data.system as r (r.media.id)}
        <div>
          <MediaCard item={{ ...r.media, coverUrl: r.media.cover_url, author: r.media.author || r.media.director }} typed />
          {#if r.reason}<button class="muted tiny clamp2 why" onclick={() => explain(r)}>{r.reason}</button>{/if}
        </div>
      {/each}
    </Rail>
  </section>
{/if}
{#if why}
  <Dialog title={t('whyThis')} onClose={() => (why = null)} compact>
    <div class="col">
      <h3>{why.media.title}</h3>
      {#if why.reason}<p class="muted">{why.reason}</p>{/if}
      {#each reasons as r, i (i)}
        <div class="col sig"><div class="row between small"><span class="strong">{(r.signal ?? '').replaceAll('_', ' ')}</span><span class="muted nums">{r.value ? `+${r.value.toFixed(2)}` : ''}</span></div>{#if r.because}<p class="muted tiny">{r.because}</p>{/if}<div class="bar"><i style:width="{Math.min(100, Math.max(4, ((r.value ?? 0) / score) * 100))}%"></i></div></div>
      {/each}
    </div>
  </Dialog>
{/if}

<style>
  section { display: flex; flex-direction: column; gap: 0.7rem; }
  .why { margin-top: 0.3rem; text-align: left; }
  .why:hover { color: var(--accent); }
  .col { gap: 0.9rem; }
  .sig { gap: 0.3rem; }
  .bar { height: 5px; border-radius: 9px; background: var(--fill); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); border-radius: inherit; }
</style>
