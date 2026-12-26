<script lang="ts">
  import type { Editor as TextEditor } from '@tiptap/core'
  import { onMount, tick, untrack } from 'svelte'
  import { i18n, t } from '@/state/i18n.svelte'
  import { ask, copy, failed } from '@/state/app.svelte'
  import { chat, deleteMessage, editMessage, loadOlder, openThread, send, showing } from '@/state/chat.svelte'
  import { chatTitle, dayLabel, formatClock, otherParticipant, previewText } from '@/lib/chatFormat'
  import { contentToEditorHtml, toMessageContent } from '@/lib/messageContent'
  import { userPath } from '@/lib/paths'
  import { isMobile } from '@/lib/platform'
  import { MESSAGE_MAX, type Chat, type ChatMessage } from '@/services/chatService'
  import Avatar from '@/ui/Avatar.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Popover from '@/ui/Popover.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Editor from '@/components/text/Editor.svelte'
  import ChatAvatar from './ChatAvatar.svelte'
  import MessageText from './MessageText.svelte'

  // One conversation: what was said, and the field to answer in. On a phone a message is answered by pulling it to the
  // right, and a tap on it shows what else can be done.
  let { chat: c, me, onback, ongroup }: { chat: Chat; me: number; onback?: () => void; ongroup: () => void } = $props()
  const id = untrack(() => c.id)
  const th = $derived(chat.threads[id])
  const messages = $derived(th?.messages ?? [])
  const people = $derived(new Map(c.participants.map((p) => [p.user_id, p])))
  const nameOf = (u: number) => (u === me ? t('chatYou') : people.get(u)?.name || people.get(u)?.username || t('chatDeletedUser'))
  const other = $derived(c.type === 'direct' ? otherParticipant(c, me) : undefined)
  const title = $derived(chatTitle(c, me, t('chatDeletedUser')))

  let text = $state('')
  let replying = $state.raw<ChatMessage | null>(null)
  let editing = $state.raw<ChatMessage | null>(null)
  let chosen = $state<number | null>(null)
  let flash = $state<number | null>(null)
  let busy = $state(false)
  let editor: TextEditor | null = null
  const words = $derived(toMessageContent(text))
  const length = $derived([...words].length)
  const focus = () => void tick().then(() => editor?.commands.focus('end'))

  // The newest stay in sight, unless you scrolled up; what loads above does not move what you are reading.
  let box: HTMLElement
  let inner: HTMLElement
  let stuck = true
  let was: { height: number; top: number } | null = null
  onMount(() => {
    showing(id)
    void openThread(id)
    const seen = new ResizeObserver(() => stuck && (box.scrollTop = box.scrollHeight))
    seen.observe(inner)
    seen.observe(box)
    return () => (showing(null), seen.disconnect())
  })
  $effect(() => {
    void messages.length
    if (was) box.scrollTop = box.scrollHeight - was.height + was.top
    else if (stuck) box.scrollTop = box.scrollHeight
    was = null
  })
  function older() {
    if (!th?.hasMore || th.loadingOlder) return
    was = { height: box.scrollHeight, top: box.scrollTop }
    void loadOlder(id)
  }
  function scrolled() {
    stuck = box.scrollHeight - box.scrollTop - box.clientHeight < 120
    if (box.scrollTop < 80) older()
  }
  function jump(to: number) {
    const el = box.querySelector(`[data-mid="${to}"]`)
    if (!el) return
    stuck = false
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    flash = to
    setTimeout(() => (flash = null), 1400)
  }

  const reply = (m: ChatMessage) => ((editing = null), (replying = m), (chosen = null), focus())
  const edit = (m: ChatMessage) => ((replying = null), (editing = m), (text = contentToEditorHtml(m.content)), (chosen = null), focus())
  function cancel() {
    if (editing) text = ''
    editing = replying = null
  }
  async function remove(m: ChatMessage) {
    chosen = null
    if (!(await ask({ title: t('chatDeleteTitle'), message: t('chatDeleteText'), confirm: t('chatDelete') }))) return
    const r = await deleteMessage(id, m.id)
    if (!r.ok) failed(r.error)
  }
  async function submit() {
    if (!words || busy) return
    if (length > MESSAGE_MAX) return failed(t('chatTooLong', { n: length, max: MESSAGE_MAX }))
    busy = true
    if (editing) {
      const r = await editMessage(id, editing.id, words)
      busy = false
      if (!r.ok) return failed(r.error)
      editing = null
      text = ''
      return
    }
    const draft = text, quoted = replying, said = words
    text = ''
    replying = null
    stuck = true
    const r = await send(id, said, quoted)
    busy = false
    if (!r.ok) {
      text ||= draft
      replying ??= quoted
      failed(r.error || t('chatSendFailed'))
    }
    if (!isMobile) focus()
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey && !isMobile && !e.isComposing) return void submit(), true
    if (e.key === 'Escape' && (editing || replying)) return e.stopPropagation(), cancel(), true
    if (e.key === 'ArrowUp' && !words && !editing) {
      const last = messages.findLast((m) => m.sender_id === me && !m.deleted_at && !m.pending)
      if (last) return edit(last), true
    }
    return false
  }

  // Pulled to the right: an answer to it.
  let pull = $state<{ id: number; x: number } | null>(null)
  let from: { x: number; y: number } | null = null
  const start = (e: TouchEvent) => (from = { x: e.touches[0].clientX, y: e.touches[0].clientY })
  function drag(e: TouchEvent, m: ChatMessage) {
    if (!from || m.deleted_at || m.pending) return
    const x = e.touches[0].clientX - from.x, y = e.touches[0].clientY - from.y
    if (!pull && (Math.abs(y) > 10 || x < 12)) return Math.abs(y) > 10 ? void (from = null) : undefined
    pull = { id: m.id, x: Math.max(0, Math.min(72, x)) }
  }
  function end(m: ChatMessage) {
    if (pull && pull.x > 48) reply(m)
    pull = from = null
  }
  const day = (n: number) => new Date(n * 1000).toDateString()
</script>

<div class="thread">
  <header class="row">
    {#if onback}<IconButton icon="back" label={t('chatBack')} onclick={onback} />{/if}
    {#if other}<a class="row grow" href={userPath(other.username)}><ChatAvatar chat={c} {me} size={38} /><span class="grow"><span class="strong cut">{title}</span><span class="muted small cut">@{other.username}</span></span></a>
    {:else}<button class="row grow" onclick={() => c.type === 'group' && ongroup()}><ChatAvatar chat={c} {me} size={38} /><span class="grow"><span class="strong cut">{title}</span>{#if c.type === 'group'}<span class="muted small cut">{t('chatMembers', { n: c.participants.length })}</span>{/if}</span></button>{/if}
    {#if c.type === 'group'}<IconButton icon="people" label={t('chatGroupSettings')} onclick={ongroup} />{/if}
  </header>
  <div class="box" bind:this={box} onscroll={scrolled}>
    <div class="inner" bind:this={inner}>
      {#if !messages.length}
        {#if th?.error}<p class="bad center">{th.error}</p>
        {:else if !th || th.loading}<Skeleton count={5} />
        {:else}<div class="hi"><ChatAvatar chat={c} {me} size={84} /><p class="strong">{title}</p><p class="muted">{t('chatNoMessages')}</p></div>{/if}
      {:else}
        {#if th?.hasMore}<button class="btn small older" disabled={th.loadingOlder} onclick={older}>{t(th.loadingOlder ? 'loading' : 'chatLoadEarlier')}</button>{/if}
        {#each messages as m, i (m.client_id ?? m.id)}
          {@const prev = messages[i - 1]}
          {@const own = m.sender_id === me}
          {@const fresh = !prev || day(prev.created_at) !== day(m.created_at)}
          {@const first = fresh || prev.sender_id !== m.sender_id || m.created_at - prev.created_at > 300}
          {#if fresh}<p class="day tiny muted">{dayLabel(m.created_at, i18n.language, t('chatToday'), t('chatYesterday'))}</p>{/if}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="one" class:own class:first ontouchstart={isMobile ? start : undefined} ontouchmove={isMobile ? (e) => drag(e, m) : undefined} ontouchend={isMobile ? () => end(m) : undefined}>
            {#if c.type === 'group' && !own}<span class="face">{#if first}<Avatar id={m.sender_id} url={people.get(m.sender_id)?.avatar_url} name={nameOf(m.sender_id)} size={28} />{/if}</span>{/if}
            {#if pull?.id === m.id}<span class="pulled accent" style:opacity={pull.x / 48}><Icon name="reply" size={18} /></span>{/if}
            <div class="said" style:translate={pull?.id === m.id ? `${pull.x}px 0` : undefined}>
              {#if c.type === 'group' && !own && first}<span class="tiny muted strong who">{nameOf(m.sender_id)}</span>{/if}
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
              <div class="bubble" class:gone={m.deleted_at} class:pending={m.pending} class:flash={flash === m.id} data-mid={m.id} onclick={(e) => isMobile && !m.deleted_at && !(e.target as Element).closest('a, button, .spoiler-text') && (chosen = chosen === m.id ? null : m.id)}>
                {#if m.reply_to && !m.deleted_at}<button class="quote" onclick={() => jump(m.reply_to!.id)}><span class="tiny strong">{nameOf(m.reply_to.sender_id)}</span><span class="small cut">{m.reply_to.deleted ? t('chatDeleted') : previewText(m.reply_to.content)}</span></button>{/if}
                {#if m.deleted_at}<i class="small">{t('chatDeleted')}</i>{:else}<MessageText content={m.content} />{/if}
                <span class="time nums">{#if m.edited_at && !m.deleted_at}{t('chatEdited')} · {/if}{formatClock(m.created_at, i18n.language)}</span>
              </div>
              {#if chosen === m.id}<div class="row acts"><button class="chip" onclick={() => reply(m)}><Icon name="reply" size={15} />{t('chatReply')}</button><button class="chip" onclick={() => ((chosen = null), copy(previewText(m.content)))}><Icon name="copy" size={15} />{t('copy')}</button>{#if own}<button class="chip" onclick={() => edit(m)}><Icon name="pencil" size={15} />{t('chatEdit')}</button><button class="chip bad" onclick={() => remove(m)}><Icon name="trash" size={15} />{t('chatDelete')}</button>{/if}</div>{/if}
            </div>
            {#if !isMobile && !m.deleted_at && !m.pending}
              <div class="tools row"><IconButton icon="reply" size={16} label={t('chatReply')} onclick={() => reply(m)} />
                <Popover menu label={t('actions')} class="btn dots" width={170}>{#snippet trigger()}<Icon name="more" size={16} />{/snippet}
                  <button onclick={() => copy(previewText(m.content))}><Icon name="copy" />{t('copy')}</button>
                  {#if own}<button onclick={() => edit(m)}><Icon name="pencil" />{t('chatEdit')}</button><button class="danger" onclick={() => remove(m)}><Icon name="trash" />{t('chatDelete')}</button>{/if}
                </Popover></div>
            {/if}
          </div>
        {/each}
      {/if}
    </div>
  </div>
  <footer>
    {#if editing || replying}<div class="row mode"><Icon name={editing ? 'pencil' : 'reply'} size={17} /><span class="grow"><span class="small strong accent cut">{editing ? t('chatEditing') : t('chatReplyingTo', { name: nameOf(replying!.sender_id) })}</span>{#if replying}<span class="small muted cut">{previewText(replying.content)}</span>{/if}</span><IconButton icon="close" size={16} label={t('cancel')} onclick={cancel} /></div>{/if}
    <div class="row write"><div class="grow"><Editor slim bind:value={text} placeholder={t('chatTypeMessage')} autofocus={!isMobile} onready={(e) => (editor = e)} onkey={key} /></div><button class="send" disabled={!words || busy} aria-label={t(editing ? 'save' : 'chatSend')} title={t(editing ? 'save' : 'chatSend')} onmousedown={(e) => e.preventDefault()} onclick={submit}><Icon name={editing ? 'check' : 'arrowUp'} size={20} /></button></div>
    {#if length > MESSAGE_MAX - 500}<p class="tiny nums count" class:bad={length > MESSAGE_MAX}>{length}/{MESSAGE_MAX}</p>{/if}
  </footer>
</div>

<style>
  .thread { display: flex; flex-direction: column; height: 100%; min-width: 0; }
  header { padding: calc(0.55rem + env(safe-area-inset-top)) 1rem 0.55rem; border-bottom: 1px solid var(--line); }
  header .grow { text-align: left; }
  header .grow > .grow > span { display: block; }
  .box { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; }
  .inner { display: flex; flex-direction: column; min-height: 100%; justify-content: flex-end; padding: 1rem; }
  .hi { display: grid; justify-items: center; gap: 0.4rem; margin: auto; }
  .older { align-self: center; margin-bottom: 0.6rem; }
  .day { align-self: center; padding: 0.15rem 0.7rem; margin: 0.9rem 0 0.4rem; border-radius: 99px; background: var(--fill); font-weight: 600; }
  .one { position: relative; display: flex; align-items: flex-end; gap: 0.5rem; margin-top: 2px; }
  .one.first { margin-top: 0.6rem; }
  .one.own { flex-direction: row-reverse; }
  .face { width: 28px; flex-shrink: 0; align-self: flex-start; padding-top: 1.1rem; }
  .said { max-width: min(76%, 560px); min-width: 0; }
  .who { display: block; padding: 0 0.7rem 0.1rem; }
  .bubble { width: fit-content; max-width: 100%; padding: 0.45rem 0.8rem; border-radius: 18px; background: var(--card); transition: box-shadow 200ms ease; }
  .own .said { display: flex; flex-direction: column; align-items: flex-end; }
  .own .bubble { color: var(--bg); background: var(--accent); }
  .first.own .bubble { border-top-right-radius: 6px; }
  .first:not(.own) .bubble { border-top-left-radius: 6px; }
  .bubble.gone, .own .bubble.gone { color: var(--muted); background: none; border: 1px solid var(--line); }
  .pending { opacity: 0.6; }
  .flash { box-shadow: 0 0 0 3px color-mix(in srgb, var(--gold) 70%, transparent); }
  .time { display: block; margin-top: 0.1rem; text-align: right; font-size: 0.66rem; opacity: 0.62; }
  .quote { display: block; width: 100%; margin: 0.1rem 0 0.35rem; padding: 0.25rem 0.55rem; border-radius: 9px; border-left: 3px solid currentColor; background: color-mix(in srgb, currentColor 12%, transparent); text-align: left; }
  .quote span { display: block; }
  .tools { opacity: 0; gap: 0; align-self: center; }
  .one:hover .tools, .tools:focus-within { opacity: 1; }
  .acts { flex-wrap: wrap; gap: 0.35rem; margin: 0.35rem 0; }
  .pulled { position: absolute; left: 0.4rem; bottom: 0.5rem; }
  .own .pulled { left: auto; right: calc(100% - 3rem); }
  footer { padding: 0.55rem 1rem calc(0.7rem + env(safe-area-inset-bottom)); }
  .mode { padding: 0 0.3rem 0.45rem; }
  .mode .grow > span { display: block; }
  .write { align-items: flex-end; }
  .send { display: grid; place-items: center; width: 40px; height: 40px; flex-shrink: 0; border-radius: 50%; color: var(--bg); background: var(--accent); }
  .count { padding: 0.25rem 0.5rem 0; text-align: right; }
</style>
