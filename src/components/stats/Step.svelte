<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  // A year, and the ones beside it.
  let { value, min, max, onpick }: { value: number; min: number; max: number; onpick: (y: number) => void } = $props()
</script>

<span class="row"><IconButton icon="back" size={16} label={t('prev')} onclick={() => value > min && onpick(value - 1)} /><b class="nums">{value}</b><span class="flip"><IconButton icon="back" size={16} label={t('next')} onclick={() => value < max && onpick(value + 1)} /></span></span>

<style>.row { gap: 0; } .flip { scale: -1 1; }</style>
