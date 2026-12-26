<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { librarianService, UrlImportError } from '@/services/librarianService'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'

  // A page about a book or a film, read into the catalogue. When the server is not let in there, its text is pasted.
  let { onClose, onimported }: { onClose: () => void; onimported: (id: string, created: boolean) => void } = $props()
  let url = $state('')
  let content = $state('')
  let paste = $state(false)
  let busy = $state(false)
  let error = $state('')
  const ok = $derived(!!url.trim() && !busy && (!paste || !!content.trim()))
  async function run(e: SubmitEvent) {
    e.preventDefault()
    if (!ok) return
    busy = true
    error = ''
    try {
      const r = await librarianService.importFromUrl(url.trim(), paste ? content : undefined)
      onimported(String(r.media.id), r.created)
    } catch (x) {
      error = (x as Error).message
      if (x instanceof UrlImportError && x.code === 'fetch_failed') paste = true
    }
    busy = false
  }
</script>

<Dialog title={t('importLinkTitle')} width={520} onClose={() => busy || onClose()}>
  <form class="col" onsubmit={run}>
    <p class="muted small">{t('importLinkSubtitle')}</p>
    <!-- svelte-ignore a11y_autofocus -->
    <input class="input" type="url" autofocus bind:value={url} disabled={busy} placeholder={t('importLinkPlaceholder')} aria-label={t('importLinkTitle')} />
    {#if error}<p class="bad small">{error}</p>{/if}
    {#if paste}<p class="muted small">{t('importLinkPasteHint')}</p><textarea class="input" rows="7" bind:value={content} disabled={busy} placeholder={t('importLinkPastePlaceholder')}></textarea>{/if}
    <div class="row end">{#if busy}<span class="muted small">{t('importLinkReading')}</span>{/if}<button class="btn primary" disabled={!ok}><Icon name="download" size={16} />{t(busy ? 'importing' : paste ? 'importLinkPasteAction' : 'import')}</button></div>
  </form>
</Dialog>
