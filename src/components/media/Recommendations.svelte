<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import { recommendationService, type MediaRecommendations, type WalrusKnob } from '@/services/recommendationService'
  import type { RecommendationItem } from '@/types'
  import Icon from '@/ui/Icon.svelte'
  import Rail from '@/ui/Rail.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import MediaCard from './MediaCard.svelte'
  import Knobs from './Knobs.svelte'
  import Why from './Why.svelte'

  // More like this, which can be tuned, and why each one is there.
  let { id }: { id: string } = $props()
  let data = $state.raw<MediaRecommendations | null>(null)
  let knobs = $state.raw<WalrusKnob[]>([])
  let set = $state<Record<string, number>>({})
  let tuning = $state(false)
  let why = $state.raw<RecommendationItem | null>(null)

  async function load(tuned = false) {
    const r = await recommendationService.getRecommendations(id, { knobs: tuned ? $state.snapshot(set) : undefined, locale: i18n.language })
    data = r
    if (r.system_knobs?.length) knobs = r.system_knobs
    if (!tuned) set = r.system_applied_knobs ?? {}
  }
  $effect(() => void load())
  let timer: ReturnType<typeof setTimeout>
  const tuned = () => (clearTimeout(timer), (timer = setTimeout(() => load(true), 220)))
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
          {#if r.reason}<button class="muted tiny clamp2 why" onclick={() => (why = r)}>{r.reason}</button>{/if}
        </div>
      {/each}
    </Rail>
  </section>
{/if}
{#if why}<Why item={why} rec={data?.system_rec_id} onClose={() => (why = null)} />{/if}

<style>
  section { display: flex; flex-direction: column; gap: 0.7rem; }
  .why { margin-top: 0.3rem; text-align: left; }
  .why:hover { color: var(--accent); }
</style>
