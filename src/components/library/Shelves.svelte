<script lang="ts" module>
  export type ShelfKey = 'all' | 'wishlist' | 'active' | 'done' | 'dnf' | 'favorites'
</script>

<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { navigate } from '@/state/router.svelte'
  import { createCollection, createList, shelf as mine } from '@/state/shelf.svelte'
  import type { Collection } from '@/types'
  import Icon, { type IconName } from '@/ui/Icon.svelte'
  import Search from '@/ui/Search.svelte'

  // The side of the library: shelves, collections nested in each other, lists.
  let { shelf, collection, collections, readOnly, listsAt, onshelf, oncollection, onsettings }: {
    shelf: ShelfKey
    collection: number | null
    collections: Collection[]
    readOnly: boolean
    listsAt: string
    onshelf: (s: ShelfKey) => void
    oncollection: (id: number | null) => void
    onsettings: (c: Collection) => void
  } = $props()

  const shelves = $derived<{ id: ShelfKey; label: string; color?: string; icon?: IconName }[]>([
    { id: 'all', label: t('allItems'), icon: 'library' },
    { id: 'wishlist', label: t('shelfWishlist'), color: '#6768ab' },
    { id: 'active', label: t('shelfActive'), color: '#f5a623' },
    { id: 'done', label: t('shelfDone'), color: '#3ec98a' },
    { id: 'dnf', label: t('shelfDNF'), color: '#647da3' },
    ...(readOnly ? [] : [{ id: 'favorites' as const, label: t('favorites'), color: '#ff7a85' }]),
  ])
  let q = $state('')
  let looking = $state(false)
  let closed = $state<number[]>([])
  let all = $state(false)
  let naming = $state<number | 'root' | 'list' | null>(null)
  let name = $state('')
  const FEW = 7

  const needle = $derived(q.trim().toLowerCase())
  const lists = $derived(mine.lists.filter((l) => l.title.toLowerCase().includes(needle)))
  const kids = (id: number | null) => collections.filter((c) => (c.parent_id ?? null) === id)
  const roots = $derived(needle ? collections.filter((c) => c.name.toLowerCase().includes(needle)) : collections.filter((c) => c.parent_id === null || !collections.some((p) => p.id === c.parent_id)))
  const shown = $derived(all || needle ? roots : roots.slice(0, FEW))

  async function create() {
    const n = name.trim()
    const where = naming
    name = ''
    naming = null
    if (!n) return
    try {
      if (where === 'list') {
        const l = await createList(n)
        navigate(`/list/${l.uuid || l.id}`)
      } else await createCollection(n, typeof where === 'number' ? where : null)
    } catch (e) {
      failed(e)
    }
  }
  const start = (where: typeof naming) => ((naming = where), (name = ''), typeof where === 'number' && (closed = closed.filter((c) => c !== where)))
</script>

{#snippet field()}
  <form onsubmit={(e) => (e.preventDefault(), create())}>
    <!-- svelte-ignore a11y_autofocus -->
    <input class="input" bind:value={name} placeholder={t('collectionName')} maxlength="80" autofocus onblur={create} onkeydown={(e) => e.key === 'Escape' && (e.stopPropagation(), (name = ''), (naming = null))} />
  </form>
{/snippet}

{#snippet node(c: Collection, depth: number)}
  {@const inner = needle ? [] : kids(c.id)}
  <div class="entry" class:on={collection === c.id} style:padding-left="{depth * 14}px">
    <button class="fold" class:closed={closed.includes(c.id)} disabled={!inner.length} aria-label={c.name} onclick={() => (closed = closed.includes(c.id) ? closed.filter((x) => x !== c.id) : [...closed, c.id])}>{#if inner.length}<Icon name="chevron" size={13} />{/if}</button>
    <button class="name" onclick={() => oncollection(collection === c.id ? null : c.id)}><Icon name="folder" size={16} /><span class="grow cut">{c.name}</span><span class="muted tiny nums count">{c.count || ''}</span></button>
    {#if !readOnly}
      <button class="act" title={t('newSubcollection')} aria-label={t('newSubcollection')} onclick={() => start(c.id)}><Icon name="plus" size={15} /></button>
      <button class="act" title={t('settingsTitle')} aria-label={t('settingsTitle')} onclick={() => onsettings(c)}><Icon name="more" size={15} /></button>
    {/if}
  </div>
  {#if naming === c.id}{@render field()}{/if}
  {#if !closed.includes(c.id)}{#each inner as k (k.id)}{@render node(k, depth + 1)}{/each}{/if}
{/snippet}

<div class="shelves">
  {#each shelves as s (s.id)}
    <button class="entry name flat" class:on={shelf === s.id && collection === null} onclick={() => onshelf(s.id)}>
      {#if s.color}<i style:background={s.color}></i>{:else}<Icon name={s.icon!} size={16} />{/if}<span class="grow cut">{s.label}</span>
    </button>
  {/each}

  {#if !readOnly || collections.length}
    <div class="row between head">
      <span class="label">{t('collections')}</span>
      <span class="row tools">
        {#if collections.length + mine.lists.length > 3}<button class="act show" title={t('search')} aria-label={t('search')} onclick={() => ((looking = !looking), (q = ''))}><Icon name="search" size={15} /></button>{/if}
        {#if !readOnly}<button class="act show" title={t('newCollection')} aria-label={t('newCollection')} onclick={() => start('root')}><Icon name="plus" size={16} /></button>{/if}
      </span>
    </div>
    {#if looking}<Search bind:value={q} placeholder={t('searchCollectionsAndLists')} autofocus />{/if}
    {#each shown as c (c.id)}{@render node(c, 0)}{/each}
    {#if naming === 'root'}{@render field()}{/if}
    {#if !collections.length && naming !== 'root'}<span class="muted small none">{t('noCollections')}</span>{/if}
    {#if roots.length > FEW && !needle}<button class="muted small none" onclick={() => (all = !all)}>{all ? t('showLess') : `${t('showAll')} (${roots.length})`}</button>{/if}
  {/if}

  {#if !readOnly}
    <div class="row between head">
      <a class="label quiet" href={listsAt} title={t('listsInfoTooltip')}>{t('lists')}</a>
      <button class="act show" title={t('listsNewList')} aria-label={t('listsNewList')} onclick={() => start('list')}><Icon name="plus" size={16} /></button>
    </div>
    {#each lists as l (l.id)}<a class="entry name flat" href="/list/{l.uuid || l.id}"><Icon name="listNumbers" size={16} /><span class="grow cut">{l.title}</span><span class="muted tiny nums">{l.count || ''}</span></a>{/each}
    {#if naming === 'list'}{@render field()}{/if}
    {#if !mine.lists.length && naming !== 'list'}<span class="muted small none">{t('noListsYet')}</span>{/if}
  {/if}
</div>

<style>
  .shelves { display: flex; flex-direction: column; gap: 1px; }
  .entry { display: flex; align-items: center; min-height: 32px; border-radius: 9px; font-size: 0.88rem; }
  .entry:hover { background: var(--fill); }
  .entry.on { background: color-mix(in srgb, var(--accent) 13%, transparent); color: var(--accent); font-weight: 600; }
  .name { display: flex; align-items: center; gap: 0.6rem; flex: 1; min-width: 0; text-align: left; min-height: 32px; }
  .flat { flex: none; padding: 0 0.6rem 0 0.55rem; }
  .name :global(svg) { flex-shrink: 0; color: var(--muted); }
  .on :global(svg) { color: inherit; }
  i { width: 9px; height: 9px; margin: 0 3.5px; border-radius: 50%; flex-shrink: 0; }
  .fold { display: grid; place-items: center; width: 16px; height: 30px; color: var(--muted); flex-shrink: 0; margin-left: 1px; }
  .fold :global(svg) { rotate: 90deg; transition: rotate 120ms ease; }
  .fold.closed :global(svg) { rotate: 0deg; }
  .fold:disabled { opacity: 1; }
  .act { display: none; place-items: center; width: 25px; height: 25px; border-radius: 50%; color: var(--muted); flex-shrink: 0; }
  .act:hover { color: var(--fg); background: var(--fill); }
  .entry:hover .act, .act.show, .act:focus-visible, :global(html.mobile) .act { display: grid; }
  .entry:hover .act:last-child { margin-right: 4px; }
  .count { margin-right: 0.55rem; }
  .entry:hover .count { margin-right: 0.2rem; }
  .head { margin: 1.1rem 0 0.25rem; padding: 0 0.25rem 0 0.55rem; min-height: 26px; }
  .tools { gap: 0; }
  .none { padding: 0.2rem 0.55rem; text-align: left; }
  form { padding: 0.25rem 0.1rem 0.25rem 0.4rem; }
  form .input { min-height: 32px; padding: 0.25rem 0.7rem; }
  :global(html.mobile) .entry, :global(html.mobile) .name { min-height: 46px; font-size: 1rem; }
  :global(html.mobile) .act { width: 40px; height: 40px; }
</style>
