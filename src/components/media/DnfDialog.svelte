<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { dayToUnix, today } from '@/lib/dates'
  import { libraryService } from '@/services/libraryService'
  import type { MediaItem } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import DateField from '@/ui/DateField.svelte'
  import Head from './Head.svelte'

  let { item, onClose, onDone }: { item: MediaItem; onClose: () => void; onDone: () => void } = $props()
  let when = $state(today())
  let note = $state('')
  let share = $state(true)
  let busy = $state(false)
  async function save() {
    busy = true
    await libraryService.markDNF(item.id, { endedAt: dayToUnix(when) || undefined, note: note.trim(), share }).then(onDone, failed)
    busy = false
  }
</script>

<Dialog title={t('didNotFinish')} {onClose} action={{ label: busy ? t('saving') : t('save'), run: save, disabled: busy }}>
  <div class="col">
    <Head {item} />
    <div class="field"><span>{t(item.type === 'book' ? 'dnfDateStopped' : 'dnfDateStoppedWatching')}</span><DateField bind:value={when} max={today()} /></div>
    <label class="field"><span>{t('dnfReason')}</span><textarea class="input" bind:value={note} placeholder={t('dnfReasonPlaceholder')}></textarea></label>
    <label class="row between"><span>{t('shareToFeed')}</span><input type="checkbox" role="switch" bind:checked={share} /></label>
  </div>
</Dialog>

<style>.col { gap: 1rem; }</style>
