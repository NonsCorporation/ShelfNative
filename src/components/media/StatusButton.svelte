<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, failed } from '@/state/app.svelte'
  import { auth, signedIn } from '@/state/auth.svelte'
  import { openMedia, setStatus } from '@/state/media.svelte'
  import { createCollection, createList, loadShelf, shelf } from '@/state/shelf.svelte'
  import { STATUS_COLOR, STATUS_ORDER, statusLabel } from '@/lib/shelf'
  import { collectionService } from '@/services/collectionService'
  import { listService } from '@/services/listService'
  import { libraryService } from '@/services/libraryService'
  import type { Collection, MediaItem, ShelfStatus } from '@/types'
  import Icon from '@/ui/Icon.svelte'
  import Popover from '@/ui/Popover.svelte'

  // Where something is on your shelf, and all that can be done about it: status, progress, collections, lists, hiding
  // it from others, taking it off.
  let { item, status, wide = false, onchange }: { item: MediaItem; status?: ShelfStatus; wide?: boolean; onchange?: (s: ShelfStatus | undefined) => void } = $props()

  const book = $derived(item.type === 'book')
  const color = $derived(status ? STATUS_COLOR[status] : 'var(--muted)')
  let progress = $state({ label: '', pct: 0 })
  let hidden = $derived(!!item.private)
  let inCollections = $state<number[]>([])
  let inLists = $state<number[]>([])
  let name = $state('')
  let naming = $state<'collection' | 'list' | null>(null)

  async function loadProgress() {
    progress = { label: '', pct: 0 }
    if (status !== 'active' || !auth.user) return
    if (book) {
      const last = (await libraryService.getProgress(item.id).catch(() => []))[0]
      if (!last?.page) return void (progress = { label: '', pct: last?.progress_pct ?? 0 })
      const total = item.pages ?? 0
      progress = { label: total ? t('pageShort', { n: last.page, total }) : t('pageOnly', { n: last.page }), pct: total ? Math.min(100, Math.round((last.page / total) * 100)) : last.progress_pct }
    } else if (item.type === 'series') {
      const { watched, total } = await libraryService.getEpisodeStats(item.id).catch(() => ({ watched: 0, total: 0 }))
      if (watched) progress = { label: t('epShort', { n: watched, total }), pct: total ? Math.round((watched / total) * 100) : 0 }
    }
  }
  $effect(() => void loadProgress())

  const changed = (s?: ShelfStatus) => {
    onchange?.(s)
    void loadProgress()
  }
  const track = () => openMedia('progress', { ...item, status }, changed)

  const tree = $derived.by(() => {
    const out: { c: Collection; depth: number }[] = []
    const walk = (parent: number | null, depth: number) => shelf.collections.filter((c) => (c.parent_id ?? null) === parent).forEach((c) => (out.push({ c, depth }), walk(c.id, depth + 1)))
    walk(null, 0)
    return out
  })
  const look = (node: Element) => {
    void node
    collectionService.getItemCollections(item.id).then((ids) => (inCollections = ids), () => {})
    listService.getItemLists(item.id).then((ids) => (inLists = ids), () => {})
  }
  async function toggleCollection(id: number) {
    inCollections = inCollections.includes(id) ? inCollections.filter((c) => c !== id) : [...inCollections, id]
    await collectionService.setItemCollections(item.id, $state.snapshot(inCollections)).catch(failed)
    void loadShelf()
  }
  async function toggleList(id: number) {
    const on = inLists.includes(id)
    inLists = on ? inLists.filter((l) => l !== id) : [...inLists, id]
    await (on ? listService.removeListItem(id, Number(item.id)) : listService.addListItem(id, item.id)).catch(failed)
    void loadShelf()
  }
  async function create() {
    const n = name.trim()
    if (!n) return
    try {
      if (naming === 'collection') await toggleCollection((await createCollection(n)).id)
      else await toggleList((await createList(n)).id)
      name = ''
      naming = null
    } catch (e) {
      failed(e)
    }
  }
  async function hide() {
    if (!hidden && !(await ask({ title: t('incognitoTitle'), message: t('incognitoText'), confirm: t('hideIt'), danger: false }))) return
    hidden = !hidden
    libraryService.setPrivate(item.id, hidden).catch((e) => ((hidden = !hidden), failed(e)))
  }
  async function remove() {
    if (!(await ask({ title: t('removeFromShelf'), message: t('removeFromShelfConfirm'), confirm: t('remove') }))) return
    await libraryService.deleteItem(item.id).then(() => changed(undefined), failed)
  }
  const add = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (signedIn('shelf')) void setStatus(item, 'wishlist', changed)
  }
</script>

{#snippet picks(kind: 'collection' | 'list')}
  <span class="label">{t(kind === 'collection' ? 'collections' : 'lists')}</span>
  <div class="row wrap picks">
    {#if kind === 'collection'}
      {#each tree as { c, depth } (c.id)}<button class="chip small" class:on={inCollections.includes(c.id)} onclick={() => toggleCollection(c.id)}>{depth ? '↳ ' : ''}{c.name}</button>{/each}
    {:else}
      {#each shelf.lists as l (l.id)}<button class="chip small" class:on={inLists.includes(l.id)} onclick={() => toggleList(l.id)}>{l.title}</button>{/each}
    {/if}
    {#if naming === kind}
      <form class="row grow" onsubmit={(e) => (e.preventDefault(), create())}>
        <!-- svelte-ignore a11y_autofocus -->
        <input class="input grow" bind:value={name} placeholder={t('collectionName')} autofocus onkeydown={(e) => e.key === 'Escape' && (e.stopPropagation(), (naming = null))} />
        <button class="btn soft small" disabled={!name.trim()}>{t('create')}</button>
      </form>
    {:else}
      <button class="chip small" onclick={() => ((naming = kind), (name = ''))} aria-label={t(kind === 'collection' ? 'newCollection' : 'listsNewList')}><Icon name="plus" size={14} />{t('create')}</button>
    {/if}
  </div>
{/snippet}

<div class="status" class:wide style:--c={hidden ? 'var(--muted)' : color}>
  {#if status}
    <Popover label={statusLabel(item.type, status, t)} width={310} class="btn on-shelf">
      {#snippet trigger()}
        {#if hidden}<Icon name="eyeOff" size={15} />{:else}<i></i>{/if}
        <span class="cut">{statusLabel(item.type, status, t)}{#if progress.label}<span class="muted"> · {progress.label}</span>{/if}</span>
        <Icon name="chevron" size={14} />
      {/snippet}
      {#snippet children(close)}
        <div class="col body" {@attach look}>
          <div class="col statuses">
            {#each STATUS_ORDER as s (s)}
              <button class:on={s === status} style:--c={STATUS_COLOR[s]} onclick={() => { close(); void setStatus({ ...item, status }, s, changed) }}><i></i><span class="grow">{statusLabel(item.type, s, t)}</span>{#if s === status}<Icon name="check" size={16} />{/if}</button>
            {/each}
          </div>
          {#if status === 'active' && item.type !== 'movie'}
            <button class="btn soft" onclick={() => { close(); track() }}><Icon name="stats" size={16} />{t('updateProgress')}{#if progress.pct}<span class="muted nums">{progress.pct}%</span>{/if}</button>
          {/if}
          {@render picks('collection')}
          {@render picks('list')}
          <hr />
          <div class="row wrap">
            <button class="btn ghost small" onclick={() => { close(); void hide() }}><Icon name={hidden ? 'eye' : 'eyeOff'} size={15} />{hidden ? t('incognitoOn') : t('incognitoAsk')}</button>
            <button class="btn ghost small danger" onclick={() => { close(); void remove() }}><Icon name="trash" size={15} />{t('removeFromShelf')}</button>
          </div>
        </div>
      {/snippet}
    </Popover>
    {#if status === 'active' && item.type !== 'movie'}
      <button class="btn soft go" title={t('updateProgress')} aria-label={t('updateProgress')} onclick={(e) => { e.preventDefault(); e.stopPropagation(); track() }}><Icon name="stats" size={16} />{#if progress.pct}<span class="nums">{progress.pct}%</span>{/if}</button>
    {/if}
  {:else}
    <button class="btn" class:primary={wide} class:soft={!wide} onclick={add}><Icon name="plus" size={16} />{t('addToShelf')}</button>
  {/if}
</div>

<style>
  .status { display: flex; gap: 0.4rem; min-width: 0; }
  .status :global(.on-shelf) { min-width: 0; flex-shrink: 1; border-color: transparent; color: var(--fg); background: color-mix(in srgb, var(--c) 17%, transparent); }
  .status :global(.on-shelf:hover) { background: color-mix(in srgb, var(--c) 26%, transparent); }
  .status :global(.on-shelf > svg:last-child) { rotate: 90deg; color: var(--muted); flex-shrink: 0; }
  .wide, .wide > :global(.btn:first-child) { width: 100%; }
  .wide > :global(.btn) { min-height: 40px; }
  .wide .go { width: auto; }
  i { width: 9px; height: 9px; border-radius: 50%; background: var(--c); flex-shrink: 0; }
  .statuses { gap: 1px; }
  .statuses button { display: flex; align-items: center; gap: 0.7rem; min-height: 34px; padding: 0 0.6rem; margin: 0 -0.35rem; border-radius: 9px; text-align: left; font-size: 0.9rem; }
  .statuses button:hover { background: var(--fill); }
  .statuses .on { font-weight: 620; }
  .statuses :global(svg) { color: var(--c); }
  .picks { gap: 0.35rem; }
  .chip.small { min-height: 27px; padding: 0 0.65rem; font-size: 0.79rem; }
  .picks .input { min-height: 28px; padding: 0.2rem 0.7rem; }
  :global(html.mobile) .statuses button { min-height: 46px; font-size: 1rem; }
  :global(html.mobile) .chip.small { min-height: 36px; font-size: 0.88rem; }
</style>
