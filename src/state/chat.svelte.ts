import { chatLine, isFocused, notify, setBadge } from '@/lib/native'
import { chatApi, type Chat, type ChatEvent, type ChatMessage, type Result } from '@/services/chatService'
import { auth } from './auth.svelte'
import { t } from './i18n.svelte'
import { prefs } from './prefs.svelte'

// Messages: the list of chats, the threads opened so far, how many are unread, and the live line (its socket is held by
// the Rust side, which reconnects it for as long as it takes).
export type Thread = { messages: ChatMessage[]; hasMore: boolean; loading: boolean; loadingOlder: boolean; error: string | null }
const empty = (): Thread => ({ messages: [], hasMore: false, loading: false, loadingOlder: false, error: null })

export const chat = $state({ unread: 0, chats: [] as Chat[], loaded: false, up: false, threads: {} as Record<number, Thread> })

/** The chat on the screen: read as it comes in. */
let open: number | null = null
let stop: (() => void) | null = null
const me = () => auth.user?.id ?? 0

const latest = (c: Chat) => c.last_message?.created_at ?? c.updated_at
const sorted = (l: Chat[]) => l.sort((a, b) => latest(b) - latest(a) || b.id - a.id)
const find = (id: number) => chat.chats.find((c) => c.id === id)

export async function refreshChatUnread() {
  const r = await chatApi.unreadTotal()
  if (r.ok) count(r.data.count)
}
function count(n: number) {
  chat.unread = Math.max(0, n)
  setBadge(chat.unread)
}

export async function loadChats() {
  const r = await chatApi.listChats()
  if (!r.ok) return
  // The server leaves out one-to-one chats with nothing in them yet: keep one that was just opened here.
  const ids = new Set(r.data.chats.map((c) => c.id))
  chat.chats = sorted([...r.data.chats, ...chat.chats.filter((c) => c.type === 'direct' && !c.last_message && !ids.has(c.id))])
  chat.loaded = true
}

async function markRead(id: number) {
  if (!isFocused()) return
  const c = find(id)
  const had = !!c?.unread_count
  if (c) c.unread_count = 0
  const r = await chatApi.markRead(id)
  if (r.ok && (had || !chat.loaded)) void refreshChatUnread()
}

/** Put a message in its thread, or bring the one there up to date. One's own is matched to the bubble shown while it was being sent. */
function put(msg: ChatMessage) {
  const thread = (chat.threads[msg.chat_id] ??= empty())
  const list = thread.messages
  let i = list.findIndex((m) => m.id === msg.id)
  if (i < 0 && msg.client_id) i = list.findIndex((m) => m.pending && m.client_id === msg.client_id)
  if (i >= 0) list[i] = { ...list[i], ...msg, pending: false }
  else thread.messages = [...list, msg].sort((a, b) => Number(!!a.pending) - Number(!!b.pending) || a.id - b.id)
}
function preview(msg: ChatMessage, unread: boolean) {
  const c = find(msg.chat_id)
  if (!c) return
  c.last_message = msg
  c.updated_at = Math.max(c.updated_at, msg.created_at)
  if (unread) c.unread_count++
  sorted(chat.chats)
}
const samePreview = (msg: ChatMessage) => {
  const c = find(msg.chat_id)
  if (c?.last_message?.id === msg.id) c.last_message = msg
}

function happened(ev: ChatEvent) {
  switch (ev.type) {
    case 'new_message': {
      const msg = ev.message
      const theirs = msg.sender_id !== me()
      const seen = open === msg.chat_id && isFocused()
      if (chat.threads[msg.chat_id]) put(msg)
      if (chat.loaded && !find(msg.chat_id)) void loadChats()
      preview(msg, theirs && !seen)
      if (theirs && !seen) count(chat.unread + 1)
      if (theirs && seen) void markRead(msg.chat_id)
      if (theirs && !isFocused() && prefs.notifications) {
        const from = find(msg.chat_id)?.participants.find((p) => p.user_id === msg.sender_id)
        void notify(from ? from.name || from.username : t('chatTitle'), msg.content.replace(/\s+/g, ' ').slice(0, 160))
      }
      break
    }
    case 'message_updated':
    case 'message_deleted': {
      const thread = chat.threads[ev.message.chat_id]
      if (thread) {
        put(ev.message)
        for (const m of thread.messages)
          if (m.reply_to?.id === ev.message.id) m.reply_to = { ...m.reply_to, content: ev.message.content, deleted: !!ev.message.deleted_at }
      }
      samePreview(ev.message)
      break
    }
    case 'chat_updated': {
      const old = find(ev.chat.id)
      if (old) Object.assign(old, ev.chat, { last_message: ev.chat.last_message ?? old.last_message, unread_count: old.unread_count })
      else chat.chats.push(ev.chat)
      sorted(chat.chats)
      break
    }
    case 'chat_removed':
      forgetChat(ev.chat_id)
  }
}

export async function startChat() {
  if (stop) return
  stop = () => {}
  const off = await chatLine(
    (json) => {
      try {
        happened(JSON.parse(json))
      } catch {
        /* not one of ours */
      }
    },
    (up) => {
      chat.up = up
      if (!up) return
      // What may have come in while the line was down.
      void refreshChatUnread()
      if (chat.loaded) void loadChats()
      if (open !== null && chat.threads[open]) void openThread(open)
    },
  ).catch(() => () => {})
  stop = off
  void refreshChatUnread()
}
export function stopChat() {
  stop?.()
  stop = null
  Object.assign(chat, { chats: [], loaded: false, up: false, threads: {} })
  count(0)
}
addEventListener('focus', () => open !== null && void markRead(open))

export function showing(id: number | null) {
  open = id
  if (id !== null) void markRead(id)
}

export async function openThread(id: number) {
  const thread = (chat.threads[id] ??= empty())
  // `thread` above is the plain object: read it back through the state.
  const th = chat.threads[id] ?? thread
  th.loading = th.messages.length === 0
  th.error = null
  const r = await chatApi.messages(id)
  const now = chat.threads[id]
  if (!now) return
  now.loading = false
  if (!r.ok) return void (now.error = r.error)
  const fresh = [...r.data.messages].reverse()
  const known = new Set(fresh.map((m) => m.id))
  const last = fresh.at(-1)?.id ?? 0
  now.messages = [...fresh, ...now.messages.filter((m) => m.pending || (!known.has(m.id) && m.id > last))]
  now.hasMore = r.data.has_more
}

export async function loadOlder(id: number) {
  const th = chat.threads[id]
  const oldest = th?.messages.find((m) => !m.pending)
  if (!th?.hasMore || th.loadingOlder || !oldest) return
  th.loadingOlder = true
  const r = await chatApi.messages(id, oldest.id)
  th.loadingOlder = false
  if (!r.ok) return
  const known = new Set(th.messages.map((m) => m.id))
  th.messages = [...[...r.data.messages].reverse().filter((m) => !known.has(m.id)), ...th.messages]
  th.hasMore = r.data.has_more
}

export async function send(id: number, content: string, replyTo?: ChatMessage | null): Promise<Result<ChatMessage>> {
  const client_id = crypto.randomUUID()
  const now: ChatMessage = {
    id: -Date.now(), chat_id: id, sender_id: me(), content, created_at: Math.floor(Date.now() / 1000), client_id, pending: true,
    ...(replyTo ? { reply_to_id: replyTo.id, reply_to: { id: replyTo.id, sender_id: replyTo.sender_id, content: replyTo.content } } : {}),
  }
  put(now)
  preview(now, false)
  const r = await chatApi.send(id, content, client_id, replyTo?.id)
  if (r.ok) {
    put({ ...r.data, client_id: r.data.client_id ?? client_id })
    preview(r.data, false)
  } else {
    // Take the bubble back; whoever asked keeps the words.
    const th = chat.threads[id]
    if (th) th.messages = th.messages.filter((m) => m.client_id !== client_id || !m.pending)
    void loadChats()
  }
  return r
}

const changed = (r: Result<ChatMessage>) => {
  if (r.ok) {
    put(r.data)
    samePreview(r.data)
  }
  return r
}
export const editMessage = async (id: number, message: number, content: string) => changed(await chatApi.edit(id, message, content))
export const deleteMessage = async (id: number, message: number) => changed(await chatApi.remove(id, message))

/** A chat an answer brought (renamed, joined…): into the list. */
export function putChat(c: Chat) {
  const old = find(c.id)
  if (old) Object.assign(old, c, { last_message: c.last_message ?? old.last_message, unread_count: old.unread_count })
  else chat.chats.push({ ...c, unread_count: c.unread_count ?? 0 })
  sorted(chat.chats)
}
export function forgetChat(id: number) {
  chat.chats = chat.chats.filter((c) => c.id !== id)
  delete chat.threads[id]
  void refreshChatUnread()
}
export async function startDirect(userId: number) {
  const r = await chatApi.startDirect(userId)
  if (r.ok) putChat(r.data)
  return r
}
export async function createGroup(title: string, userIds: number[]) {
  const r = await chatApi.createGroup(title, userIds)
  if (r.ok) putChat(r.data)
  return r
}
