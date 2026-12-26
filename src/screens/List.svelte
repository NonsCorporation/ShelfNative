<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { app, ask, copy, failed } from '@/state/app.svelte'
  import { auth } from '@/state/auth.svelte'
  import { loadMine } from '@/state/library.svelte'
  import { navigate } from '@/state/router.svelte'
  import { deleteList, updateList } from '@/state/shelf.svelte'
  import { SITE_URL } from '@/lib/api'
  import { mediaPath } from '@/lib/paths'
  import { listService } from '@/services/listService'
  import type { CuratedListDetail } from '@/types'
  import Avatar from '@/ui/Avatar.svelte'
  import Cover from '@/ui/Cover.svelte'
  import Dialog from '@/ui/Dialog.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Fan from '@/ui/Fan.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Logo from '@/ui/Logo.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Official from '@/components/catalog/Official.svelte'
  import MediaPicker, { type Pick } from '@/components/media/MediaPicker.svelte'
  import Shelve from '@/components/media/Shelve.svelte'

  // A list: what is on it and why. Its maker writes here directly.
  let { id }: { id: string } = $props()
  let list = $state<CuratedListDetail | null>(null)
  let ready = $state(false)
  let adding = $state(false)
  let picked = $state.raw<Pick | null>(null)
  let why = $state('')
  const load = () => listService.getList(id).then((l) => ((list = l), (ready = true)), () => (ready = true))
  $effect(() => { void load(); void loadMine() })
  const own = $derived(!!list && !!auth.user && (list.user_id === auth.user.id || (!!list.official && auth.user.role === 'admin')))
  // svelte-ignore state_referenced_locally
  let was = { title: '', description: '' }
  $effect(() => { if (list) was = { title: list.title, description: list.description ?? '' } })
  function save() {
    if (!list) return
    list.title = list.title.trim() || was.title
    void updateList(list.id, list.title, list.description ?? '', list.official).catch(failed)
  }
  async function add() {
    await listService.addListItem(list!.id, picked!.id, why.trim()).then(load, failed)
    picked = null
    why = ''
  }
  const note = (mediaId: number, text: string) => listService.updateListItem(list!.id, mediaId, text.trim()).catch(failed)
  async function drop(mediaId: number) {
    await listService.removeListItem(list!.id, mediaId).then(() => { list!.items = list!.items.filter((i) => i.media_id !== mediaId); list!.count-- }, failed)
  }
  async function remove() {
    if (await ask({ title: `${t('delete')} “${list!.title}”?`, message: t('deleteListText') })) await deleteList(list!.id).then(() => navigate('/lists', { replace: true }), failed)
  }
</script>

{#if list}
  <div class="page col">
    <div class="head">
      {#if list.items.length}<div class="fan"><Fan covers={list.items.slice(0, 3).map((i) => i.media?.cover_url)} title={list.title} width={84} height={136} /></div>{/if}
      <div class="grow col">
        <div class="row">
          {#if own}<input class="title grow" maxlength="150" aria-label={t('title')} bind:value={list.title} onblur={save} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />{:else}<h1 class="grow">{list.title}</h1>{/if}
          <IconButton icon="link" label={t('copyLink')} onclick={() => copy(`${SITE_URL}/list/${list!.uuid}`)} />
          {#if own}<IconButton icon="trash" label={t('delete')} danger onclick={remove} />{/if}
        </div>
        <div class="row small muted by">
          {#if list.official}<a class="row" href="/official"><span class="accent"><Logo size={20} /></span>SomeShelf</a>·{:else if list.owner_username}<a class="row" href="/u/{list.owner_username}"><Avatar id={list.user_id} url={list.owner_avatar_url} name={list.owner_name} size={22} />{list.owner_name || list.owner_username}</a>·{/if}
          <span>{t('itemsCount', { n: list.count })}</span>
        </div>
        {#if own}<textarea class="about" rows="2" maxlength="4000" placeholder={t('listAbout')} aria-label={t('description')} bind:value={list.description} onblur={save}></textarea>{:else if list.description}<p>{list.description}</p>{/if}
      </div>
    </div>
    {#if own}<Official bind:checked={() => !!list!.official, (v) => { list!.official = v; save() }} /><div><button class="btn primary" onclick={() => (adding = true)}><Icon name="plus" size={16} />{t('listAdd')}</button></div>{/if}
    <ol>
      {#each list.items as it, i (it.media_id)}
        <li>
          <span class="n nums muted">{i + 1}</span>
          {#if it.media}
            {@const m = it.media}
            {@const to = mediaPath({ type: m.type, uuid: m.uuid, id: String(m.id) })}
            <a class="c" href={to}><Cover url={m.cover_url} title={m.title} author={m.author} /></a>
            <div class="grow col">
              <a href={to}><span class="strong">{m.title}</span><br /><span class="muted small">{[m.author || m.director, m.year].filter(Boolean).join(' · ')}</span></a>
              {#if own}<textarea class="about small" rows="1" maxlength="1000" placeholder={t('listWhy')} aria-label={t('listWhy')} value={it.description ?? ''} onchange={(e) => note(it.media_id, e.currentTarget.value)}></textarea>{:else if it.description}<p class="small">{it.description}</p>{/if}
            </div>
            <Shelve item={{ id: String(m.id), uuid: m.uuid, type: m.type, title: m.title, author: m.author ?? '', director: m.director, coverUrl: m.cover_url, year: m.year }} />
          {:else}<span class="grow muted">{t('itemNotFound')}</span>{/if}
          {#if own}<IconButton icon="close" label={t('remove')} size={17} onclick={() => drop(it.media_id)} />{/if}
        </li>
      {:else}<Empty icon="list" title={t('noEntriesYet')} />{/each}
    </ol>
    {#if !own}<div class="card row wrap"><span class="grow"><span class="strong">{t('listCtaTitle')}</span><br /><span class="muted small">{t('listCtaText')}</span></span><button class="btn soft" onclick={() => (auth.user ? navigate('/lists?create=1') : (app.login = { reason: 'library' }))}>{t('listCtaButton')}</button></div>{/if}
  </div>
  {#if adding}
    <Dialog title={picked ? picked.title : t('listAdd')} onClose={() => ((adding = false), (picked = null))} onBack={picked ? () => (picked = null) : undefined} action={picked ? { label: t('add'), run: add } : undefined}>
      {#if picked}<textarea class="input" rows="4" maxlength="1000" placeholder={t('listWhy')} aria-label={t('listWhy')} bind:value={why}></textarea>
      {:else}<MediaPicker library types picked={new Set(list.items.map((i) => String(i.media_id)))} onpick={(p) => { if (!list!.items.some((i) => String(i.media_id) === p.id)) picked = p }} />{/if}
    </Dialog>
  {/if}
{:else if ready}<Empty icon="list" title={t('itemNotFound')} />{:else}<Skeleton count={5} />{/if}

<style>
  .page { max-width: 780px; margin: 0 auto; gap: 1.3rem; }
  .head { display: flex; gap: 1.5rem; }
  .fan { width: 200px; flex-shrink: 0; }
  .title, .about { width: 100%; padding: 0.2rem 0.5rem; margin: 0 -0.5rem; border: 0; border-radius: 10px; outline: 0; background: none; color: inherit; font: inherit; }
  .title { font-size: 1.55rem; font-weight: 680; letter-spacing: -0.015em; }
  .about { resize: none; field-sizing: content; }
  .title:hover, .about:hover, .title:focus, .about:focus { background: var(--fill); }
  .by, .by a { gap: 0.4rem; }
  .by a:hover { color: var(--fg); }
  ol { display: flex; flex-direction: column; margin: 0; padding: 0; list-style: none; }
  li { display: flex; align-items: center; gap: 0.9rem; padding: 0.8rem 0; border-top: 1px solid var(--line); }
  .n { width: 1.6rem; text-align: right; font-weight: 600; }
  .c { width: 56px; flex-shrink: 0; }
  li .col { gap: 0.25rem; }
  @container screen (max-width: 620px) { .head { flex-direction: column; } .fan { width: auto; } .n { display: none; } }
</style>
