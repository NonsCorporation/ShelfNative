<script lang="ts">
  import { media, openMedia } from '@/state/media.svelte'
  import { app } from '@/state/app.svelte'
  import type { ShelfStatus } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import Stars from '@/ui/Stars.svelte'
  import RichText from '@/components/text/RichText.svelte'
  import { t } from '@/state/i18n.svelte'
  import DnfDialog from './DnfDialog.svelte'
  import FinishDialog from './FinishDialog.svelte'
  import Head from './Head.svelte'
  import History from './History.svelte'
  import Note from './Note.svelte'
  import ProgressDialog from './ProgressDialog.svelte'

  const close = () => (media.open = null)
  function done(status?: ShelfStatus) {
    const was = media.open
    close()
    was?.done?.(status)
    app.shelfVersion++
  }
</script>

{#if media.open}
  {@const { kind, item, done: after } = media.open}
  {#key kind}
    {#if kind === 'finish'}<FinishDialog {item} onClose={close} onDone={() => done('done')} />
    {:else if kind === 'dnf'}<DnfDialog {item} onClose={close} onDone={() => done('dnf')} />
    {:else if kind === 'progress'}<ProgressDialog {item} onClose={close} onDone={() => done('active')} onNext={(s) => openMedia(s === 'done' ? 'finish' : 'dnf', item, after)} />
    {:else}
      <Dialog title={t('historyTitle')} onClose={close}>
        <div class="col">
          <Head {item} />
          {#if item.rating}<Stars value={item.rating} size={19} />{/if}
          {#if item.review}<RichText html={item.review} />{/if}
          {#if item.status}<Note id={item.id} note={item.note} onchange={(n) => (item.note = n)} />{/if}
          <History {item} />
        </div>
      </Dialog>
    {/if}
  {/key}
{/if}

<style>.col { gap: 1.2rem; }</style>
