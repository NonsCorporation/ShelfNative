<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { loadShelf } from '@/state/shelf.svelte'
  import { catalogService, type CatalogItem } from '@/services/catalogService'
  import { libraryService } from '@/services/libraryService'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Found from './Found.svelte'
  import Scanner from './Scanner.svelte'

  // A book off the shelf in front of you onto the one here, by its barcode. One after another, if there are many.
  let { onClose }: { onClose: (added: boolean) => void } = $props()
  let step = $state<'scan' | 'look' | 'none' | 'found'>('scan')
  let books = $state.raw<CatalogItem[]>([])
  let added = $state<string[]>([])
  let busy = $state('')
  async function look(isbn: string) {
    step = 'look'
    try {
      books = (await catalogService.searchFill(isbn, { limit: 3 })).items.filter((i) => i.type === 'book')
      step = books.length ? 'found' : 'none'
    } catch {
      step = 'none'
    }
  }
  async function add(i: CatalogItem) {
    busy = i.id
    try {
      await libraryService.addItem({ id: i.id, type: i.type, title: i.title, author: i.author, coverUrl: i.coverUrl, year: i.year, genre: i.genre, description: i.description, status: 'wishlist' })
      added.push(i.id)
      void loadShelf()
    } catch (e) {
      failed(e)
    }
    busy = ''
  }
</script>

<Dialog title={t('scanBarcode')} width={480} onClose={() => onClose(added.length > 0)} onBack={step === 'scan' ? undefined : () => (step = 'scan')}>
  {#if step === 'scan'}<Scanner onfound={look} />
  {:else if step === 'look'}<p class="muted center">{t('looking')}</p><Skeleton count={2} />
  {:else}
    {#if step === 'none'}<p class="muted center">{t('isbnNotFound')}</p>{/if}
    {#if step === 'found'}{#each books as b (b.id)}<Found cover={b.coverUrl} title={b.title} sub={[b.author, b.year].filter(Boolean).join(' · ')}><button class="btn small" class:primary={!added.includes(b.id)} disabled={!!busy || added.includes(b.id)} onclick={() => add(b)}><Icon name={added.includes(b.id) ? 'check' : 'plus'} size={15} />{t(added.includes(b.id) ? 'inLibrary' : 'addToShelf')}</button></Found>{/each}{/if}
    <div class="center"><button class="btn" onclick={() => (step = 'scan')}><Icon name="barcode" size={16} />{t('scanAnother')}</button></div>
  {/if}
</Dialog>

<style>.center { padding: 1rem 0; }</style>
