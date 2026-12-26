<script lang="ts">
  import type { Editor as Ed } from '@tiptap/core'
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { auth } from '@/state/auth.svelte'
  import { save, saved } from '@/state/saved'
  import { loadLinkPreview, type LinkPreview } from '@/lib/linkPreview'
  import { mediaPath } from '@/lib/paths'
  import { reviewToPlainText } from '@/lib/reviewText'
  import { activityService, updatePost, type Activity } from '@/services/activityService'
  import Avatar from '@/ui/Avatar.svelte'
  import Cover from '@/ui/Cover.svelte'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Popover from '@/ui/Popover.svelte'
  import MediaPicker, { type Pick } from '@/components/media/MediaPicker.svelte'
  import Editor from '@/components/text/Editor.svelte'

  // Writing a post, or changing one. What is written stays as a draft until it is posted.
  let { post, onposted, onclose }: { post?: Activity; onposted: (p?: Activity) => void; onclose?: () => void } = $props()
  const DRAFT = 'postDraft'
  // svelte-ignore state_referenced_locally
  const start = post ? { html: post.text ?? '', official: !!post.official } : saved(DRAFT, { html: '', official: false })
  let html = $state(start.html)
  let official = $state(start.official)
  // svelte-ignore state_referenced_locally
  let open = $state(!!post)
  let picking = $state(false)
  let busy = $state(false)
  let editor = $state.raw<Ed | null>(null)
  let href = $state('')
  let shown = $state.raw<LinkPreview[]>([])
  const admin = $derived(auth.user?.role === 'admin')
  $effect(() => {
    if (!post) save(DRAFT, { html, official })
  })

  const ids = $derived([...new Set([...html.matchAll(/\/(?:b|m)\/([a-zA-Z0-9-]+)/gi)].map((m) => m[1].toLowerCase()))].slice(0, 20).join(','))
  $effect(() => {
    let gone = false
    void Promise.all(ids.split(',').filter(Boolean).map((id) => loadLinkPreview({ kind: 'media', id }))).then((all) => {
      if (!gone) shown = all.filter((p, i): p is LinkPreview => !!p && all.findIndex((x) => x?.href === p.href) === i)
    })
    return () => (gone = true)
  })

  const mention = (m: Pick) => {
    editor?.chain().focus().insertContent([{ type: 'text', text: m.title, marks: [{ type: 'link', attrs: { href: mediaPath(m) } }] }, { type: 'text', text: ' ' }]).run()
    picking = false
  }
  function link(close: () => void) {
    const url = href.trim()
    const c = editor?.chain().focus()
    close()
    if (!c) return
    if (!url) c.extendMarkRange('link').unsetLink().run()
    else if (editor!.state.selection.empty) c.insertContent([{ type: 'text', text: url, marks: [{ type: 'link', attrs: { href: url } }] }, { type: 'text', text: ' ' }]).run()
    else c.extendMarkRange('link').setLink({ href: url }).run()
  }
  async function send() {
    if (!html.trim() || busy) return
    busy = true
    try {
      if (post) {
        const p = await updatePost(post.postUuid || post.postId, html, admin ? official : undefined)
        if (!p) throw new Error(t('postError'))
        onposted(p)
      } else {
        if (!(await activityService.createPost(html, admin && official))) throw new Error(t('postError'))
        html = ''
        official = false
        open = false
        onposted()
      }
    } catch (e) {
      failed(e)
    }
    busy = false
  }
  const draft = $derived(reviewToPlainText(html))
</script>

{#if auth.user}
  {#if !open}
    <button class="card row closed" onclick={() => (open = true)}><Avatar id={auth.user.id} url={auth.user.avatar_url} name={auth.user.name} size={34} /><span class="grow muted cut">{draft || t('writePostPlaceholder')}</span>{#if draft}<span class="tag">{t('postDraft')}</span>{/if}<Icon name="pencil" size={18} /></button>
  {:else}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="col" onkeydown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send() } }}>
      <Editor bind:value={html} kind="post" autofocus placeholder={t('writePostPlaceholder')} onready={(e) => (editor = e)}>
        {#snippet tools()}
          <Popover label={t('fmtLink')} icon="link" width={290}>
            {#snippet children(close)}
              <form class="row" onsubmit={(e) => { e.preventDefault(); link(close) }}>
                <!-- svelte-ignore a11y_autofocus -->
                <input class="input grow" bind:value={href} placeholder="https://" autofocus {@attach () => { href = editor?.getAttributes('link').href ?? '' }} /><button class="btn soft">{t('add')}</button>
              </form>
            {/snippet}
          </Popover>
          <button class="btn ghost small" onclick={() => (picking = true)}><Icon name="book" size={16} />{t('mentionMedia')}</button>
        {/snippet}
      </Editor>
      {#if shown.length}
        <div class="row wrap">{#each shown as p (p.href)}<span class="row card about"><span class="c"><Cover url={p.image} title={p.title} /></span><span class="grow"><span class="strong tiny cut">{p.title}</span><span class="muted tiny cut">{p.subtitle}</span></span></span>{/each}</div>
      {/if}
      {#if admin}<label class="row between"><span><span class="small strong">{t('officialToggle')}</span><br /><span class="muted tiny">{t('officialToggleHint')}</span></span><input type="checkbox" role="switch" bind:checked={official} /></label>{/if}
      <div class="row end"><button class="btn ghost" onclick={() => { open = false; onclose?.() }}>{t('cancel')}</button><button class="btn primary" disabled={busy || !html.trim()} onclick={send}>{t(post ? 'save' : 'postSubmit')}</button></div>
    </div>
  {/if}
{/if}
{#if picking}<Dialog title={t('mentionMedia')} onClose={() => (picking = false)}><MediaPicker library types onpick={mention} /></Dialog>{/if}

<style>
  .closed { width: 100%; padding: 0.6rem 1rem 0.6rem 0.7rem; gap: 0.8rem; text-align: left; color: var(--muted); }
  .closed:hover { background: var(--fill); }
  .about { gap: 0.6rem; padding: 0.4rem; width: 210px; }
  .about .grow > span { display: block; }
  .c { width: 28px; flex-shrink: 0; }
  .c :global(.cover) { border-radius: 4px; }
</style>
