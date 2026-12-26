<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { recommendationService } from '@/services/recommendationService'
  import type { RecommendationItem } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'

  // Why something was recommended: what spoke for it, and how much.
  let { item, rec, onClose }: { item: RecommendationItem; rec?: string; onClose: () => void } = $props()
  let reasons = $state.raw<{ signal?: string; value?: number; because?: string }[]>([])
  let score = $state(1)
  $effect(() => {
    if (!rec) return
    void recommendationService.explain(rec, item.media.id).then((d) => {
      const r = d as { breakdown?: typeof reasons; score?: number } | null
      reasons = (r?.breakdown ?? []).filter((b) => (b.value ?? 0) > 0 || b.because)
      score = r?.score || 1
    }, () => {})
  })
</script>

<Dialog title={t('whyThis')} {onClose} compact>
  <div class="col">
    <h3>{item.media.title}</h3>
    {#if item.reason}<p class="muted">{item.reason}</p>{/if}
    {#each reasons as r, i (i)}
      <div class="col sig"><div class="row between small"><span class="strong">{(r.signal ?? '').replaceAll('_', ' ')}</span><span class="muted nums">{r.value ? `+${r.value.toFixed(2)}` : ''}</span></div>{#if r.because}<p class="muted tiny">{r.because}</p>{/if}<div class="bar"><i style:width="{Math.min(100, Math.max(4, ((r.value ?? 0) / score) * 100))}%"></i></div></div>
    {/each}
  </div>
</Dialog>

<style>
  .col { gap: 0.9rem; }
  .sig { gap: 0.3rem; }
  .bar { height: 5px; border-radius: 9px; background: var(--fill); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); border-radius: inherit; }
</style>
