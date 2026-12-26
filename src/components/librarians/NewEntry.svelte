<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { librarianService } from '@/services/librarianService'
  import type { MediaType } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import Tabs from '@/ui/Tabs.svelte'

  // A new thing in the catalogue, by its name; the rest is filled in in the editor that opens after.
  let { onClose, onmade }: { onClose: () => void; onmade: (id: string) => void } = $props()
  let type = $state<MediaType>('book')
  let title = $state('')
  let by = $state('')
  let year = $state('')
  let busy = $state(false)
  async function run() {
    if (!title.trim() || busy) return
    busy = true
    await librarianService.createMedia({ type, title: title.trim(), author: by.trim(), director: type === 'book' ? undefined : by.trim(), year: parseInt(year) || undefined }).then((id) => onmade(String(id)), failed)
    busy = false
  }
</script>

<Dialog title={t('addEntry')} {onClose} action={{ label: t('add'), run, disabled: !title.trim() || busy }}>
  <form class="col" onsubmit={(e) => { e.preventDefault(); void run() }}>
    <Tabs value={type} options={[{ id: 'book', label: t('book'), icon: 'book' }, { id: 'movie', label: t('film'), icon: 'film' }, { id: 'series', label: t('series'), icon: 'tv' }]} onpick={(v) => (type = v)} />
    <!-- svelte-ignore a11y_autofocus -->
    <label class="field"><span>{t('title')}</span><input class="input" bind:value={title} autofocus /></label>
    <label class="field"><span>{t(type === 'book' ? 'author' : 'director')}</span><input class="input" bind:value={by} /></label>
    <label class="field"><span>{t('year')}</span><input class="input nums" inputmode="numeric" bind:value={year} /></label>
    <button hidden aria-label={t('add')}></button>
  </form>
</Dialog>
