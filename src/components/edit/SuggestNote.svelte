<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { edit } from '@/state/edit.svelte'
  import Dialog from '@/ui/Dialog.svelte'
  let note = $state('')
</script>

<Dialog compact title={t('suggestEdit')} onClose={() => edit.note?.(null)} action={{ label: t('send'), run: () => edit.note?.(note.trim()) }}>
  <div class="col"><p class="muted small">{t('suggestHow')}</p><!-- svelte-ignore a11y_autofocus --><textarea class="input" rows="3" autofocus bind:value={note} placeholder={t('suggestNote')} aria-label={t('suggestNote')}></textarea></div>
</Dialog>
