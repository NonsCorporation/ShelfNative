<script lang="ts" generics="T">
  import { untrack, type Snippet } from 'svelte'
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import Dialog from '@/ui/Dialog.svelte'
  // A long list, a page at a time.
  let { title, load, item, wide = false, onClose }: { title: string; load: (offset: number) => Promise<{ items: T[]; total: number }>; item: Snippet<[T]>; wide?: boolean; onClose: () => void } = $props()
  let items = $state.raw<T[]>([])
  let total = $state(0)
  let busy = $state(false)
  async function more() {
    busy = true
    await load(items.length).then((r) => ((items = [...items, ...r.items]), (total = r.total)), failed)
    busy = false
  }
  $effect(() => untrack(() => void more()))
</script>

<Dialog title={total ? `${title} · ${total}` : title} {onClose} width={480}>
  <div class="col"><div class:wide>{#each items as x, i (i)}{@render item(x)}{/each}</div>
    {#if items.length < total}<button class="btn soft" disabled={busy} onclick={more}>{t('loadMore')}</button>{/if}</div>
</Dialog>

<style>.wide { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); justify-items: center; gap: 1rem; }</style>
