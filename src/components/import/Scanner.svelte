<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import Icon from '@/ui/Icon.svelte'

  // Reads a barcode: with the camera, from a photo of it, or typed in where there is neither.
  let { onfound }: { onfound: (isbn: string) => void } = $props()
  let video = $state<HTMLVideoElement>()
  let trouble = $state('')
  let typed = $state('')
  let picker: HTMLInputElement
  $effect(() => {
    const el = video
    if (!el) return
    let gone = false
    let stop = () => {}
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error()
        const { BrowserMultiFormatReader } = await import('@zxing/browser')
        const c = await new BrowserMultiFormatReader().decodeFromConstraints({ video: { facingMode: 'environment' } }, el, (r) => {
          const code = r?.getText().trim()
          if (code && !gone) { gone = true; onfound(code) }
        })
        stop = () => c.stop()
        if (gone) stop()
      } catch {
        if (!gone) trouble = t('noCamera')
      }
    })()
    return () => { gone = true; stop() }
  })
  async function photo(file?: File) {
    if (!file) return
    const url = URL.createObjectURL(file)
    try {
      const { BrowserMultiFormatReader } = await import('@zxing/browser')
      onfound((await new BrowserMultiFormatReader().decodeFromImageUrl(url)).getText().trim())
    } catch {
      trouble = t('noBarcodeInPhoto')
    } finally {
      URL.revokeObjectURL(url)
      picker.value = ''
    }
  }
  const isbn = $derived(typed.replace(/[^0-9Xx]/g, ''))
</script>

<div class="col">
  {#if trouble}<p class="card muted small center">{trouble}</p>{/if}
  <div class="view" hidden={!!trouble}><!-- svelte-ignore a11y_media_has_caption --><video bind:this={video} muted playsinline></video><i></i></div>
  {#if !trouble}<p class="muted small center">{t('scanBarcodeHint')}</p>{/if}
  <form class="row" onsubmit={(e) => { e.preventDefault(); if (isbn.length >= 10) onfound(isbn) }}>
    <input class="input grow" inputmode="numeric" placeholder="ISBN" aria-label="ISBN" bind:value={typed} />
    <button class="btn primary" disabled={isbn.length < 10}>{t('search')}</button>
    <button type="button" class="btn" onclick={() => picker.click()}><Icon name="image" size={16} />{t('fromPhoto')}</button>
  </form>
  <input type="file" accept="image/*" hidden bind:this={picker} onchange={() => photo(picker.files?.[0])} />
</div>

<style>
  .view { position: relative; overflow: hidden; aspect-ratio: 4 / 3; border-radius: 16px; background: #000; }
  .view[hidden] { display: none; }
  video { width: 100%; height: 100%; object-fit: cover; display: block; }
  i { position: absolute; inset: 30% 12%; border: 2px solid #fff; border-radius: 14px; box-shadow: 0 0 0 999px rgb(0 0 0 / 0.35); }
</style>
