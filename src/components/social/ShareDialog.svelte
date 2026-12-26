<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { copy, failed, toast } from '@/state/app.svelte'
  import { saveFile } from '@/lib/native'
  import { toBlob } from '@/lib/draw'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'

  // Sharing something: a picture of it, with what is shown on it, and its link.
  type Option = { id: string; label: string; on: boolean }
  let { draw, link, name, options = [], onClose }: { draw: (on: Record<string, boolean>) => Promise<HTMLCanvasElement>; link?: string; name: string; options?: Option[]; onClose: () => void } = $props()
  // svelte-ignore state_referenced_locally
  let on = $state(Object.fromEntries(options.map((o) => [o.id, o.on])))
  let made = $state.raw<HTMLCanvasElement | null>(null)
  $effect(() => {
    let gone = false
    void draw($state.snapshot(on)).then((c) => gone || (made = c), failed)
    return () => (gone = true)
  })
  const show = (c: HTMLCanvasElement) => (node: HTMLElement) => node.replaceChildren(c)
  async function save() {
    if (!made) return
    try {
      if (await saveFile(`${name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'someshelf'}.png`, await toBlob(made))) toast(t('saved'))
    } catch (e) {
      failed(e)
    }
  }
</script>

<Dialog title={t('share')} {onClose} width={500}>
  <div class="col">
    <div class="picture">{#if made}{#key made}<div {@attach show(made)}></div>{/key}{/if}</div>
    {#if options.length}<div class="row wrap">{#each options as o (o.id)}<button class="chip" class:on={on[o.id]} onclick={() => (on[o.id] = !on[o.id])}>{o.label}</button>{/each}</div>{/if}
    <button class="btn primary" onclick={save} disabled={!made}><Icon name="download" size={17} />{t('saveImage')}</button>
    {#if link}<div class="row link"><span class="small muted cut grow">{link.replace(/^https?:\/\//, '')}</span><button class="btn soft small" onclick={() => copy(link, t('linkCopied'))}><Icon name="copy" size={15} />{t('copy')}</button></div>{/if}
  </div>
</Dialog>

<style>
  .col { gap: 1rem; }
  .picture { min-height: 180px; }
  .picture :global(canvas) { display: block; width: 100%; height: auto; border-radius: 16px; }
  .link { padding: 0.3rem 0.35rem 0.3rem 0.9rem; border-radius: 999px; background: var(--fill); }
</style>
