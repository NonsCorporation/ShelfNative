<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { BINGO_CELL_MAX, cellFromCatalog, type BingoCell } from '@/lib/bingo.svelte'
  import type { MediaType } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import MediaPicker from '@/components/media/MediaPicker.svelte'
  // Your answer to a prompt: a book or film, or a few words.
  let { prompt, type, current, onanswer, onClose }: { prompt: string; type?: MediaType; current: BingoCell | null; onanswer: (c: BingoCell | null) => void; onClose: () => void } = $props()
  let how = $state<'catalog' | 'text'>('catalog')
  // svelte-ignore state_referenced_locally
  let text = $state(current?.kind === 'text' ? current.title : '')
</script>

<Dialog title={prompt} {onClose} action={how === 'text' ? { label: t('bingoAnswerDone'), run: () => onanswer({ kind: 'text', title: text.trim() }), disabled: !text.trim() } : undefined}>
  <div class="col">
    {#if current}<div class="row"><span class="grow strong small">{current.title}</span><button class="btn small soft" onclick={() => onanswer(null)}>{t('bingoAnswerClear')}</button></div>{/if}
    <Tabs value={how} options={[{ id: 'catalog', label: t('bingoFromCatalog') }, { id: 'text', label: t('bingoCustomText') }]} onpick={(h) => (how = h)} />
    {#if how === 'catalog'}<MediaPicker {type} types library onpick={(m) => onanswer(cellFromCatalog(m as never))} />{:else}<input class="input" bind:value={text} maxlength={BINGO_CELL_MAX} placeholder={t('bingoAnswerPlaceholder')} aria-label={t('bingoAnswerTitle')} />{/if}
  </div>
</Dialog>
