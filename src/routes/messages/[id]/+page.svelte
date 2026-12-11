<script lang="ts">
  import { tick } from 'svelte';
  import { page } from '$app/state';
  import { api } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { t } from '$lib/i18n.svelte';
  import { chatIdentity, type Chat, type ChatMessage } from '$lib/chat';
  import Avatar from '$lib/Avatar.svelte';

  // One conversation: newest messages at the bottom, a composer pinned above the
  // keyboard. Polls for new messages while open (no push socket in the app yet).
  let chat = $state<Chat | null>(null);
  let messages = $state<ChatMessage[]>([]);
  let hasMore = $state(false);
  let loading = $state(true);
  let missing = $state(false);
  let draft = $state('');
  let sending = $state(false);
  let list = $state<HTMLElement>();

  const me = $derived(auth.user?.id);
  const who = $derived(chat ? chatIdentity(chat, me) : { name: '' });
  const byId = $derived(new Map((chat?.participants ?? []).map((p) => [p.user_id, p])));

  async function scrollToEnd() {
    await tick();
    list?.scrollTo({ top: list.scrollHeight });
  }

  const asc = (a: ChatMessage[]) => [...a].sort((x, y) => x.created_at - y.created_at || x.id - y.id);

  async function open(ref: string) {
    loading = true;
    const c = await api.get<Chat>(`/api/chats/${ref}`);
    if (!c.ok) {
      missing = true;
      loading = false;
      return;
    }
    chat = c.body;
    const m = await api.get<{ messages?: ChatMessage[]; has_more?: boolean }>(`/api/chats/${c.body.id}/messages?limit=50`);
    if (m.ok) {
      messages = asc(m.body.messages ?? []);
      hasMore = Boolean(m.body.has_more);
    }
    loading = false;
    void api.post(`/api/chats/${c.body.id}/read`);
    await scrollToEnd();
  }

  async function poll() {
    if (!chat) return;
    const m = await api.get<{ messages?: ChatMessage[] }>(`/api/chats/${chat.id}/messages?limit=50`);
    if (!m.ok) return;
    const fresh = m.body.messages ?? [];
    const known = new Map(messages.filter((x) => !x.pending).map((x) => [x.id, x]));
    let added = false;
    for (const x of fresh) {
      if (!known.has(x.id)) added = true;
      known.set(x.id, x);
    }
    const pending = messages.filter((x) => x.pending);
    messages = [...asc([...known.values()]), ...pending];
    if (added) {
      void api.post(`/api/chats/${chat.id}/read`);
      await scrollToEnd();
    }
  }

  async function older() {
    if (!chat || !hasMore || messages.length === 0) return;
    const before = messages.find((m) => !m.pending)?.id;
    const m = await api.get<{ messages?: ChatMessage[]; has_more?: boolean }>(`/api/chats/${chat.id}/messages?limit=50&before=${before}`);
    if (!m.ok) return;
    messages = asc([...(m.body.messages ?? []), ...messages.filter((x) => !x.pending)]);
    hasMore = Boolean(m.body.has_more);
  }

  async function send() {
    const content = draft.trim();
    if (!content || !chat || sending) return;
    sending = true;
    draft = '';
    const clientId = crypto.randomUUID();
    const optimistic: ChatMessage = {
      id: -Date.now(),
      chat_id: chat.id,
      sender_id: me ?? 0,
      content,
      created_at: Math.floor(Date.now() / 1000),
      pending: true,
    };
    messages = [...messages, optimistic];
    await scrollToEnd();
    const res = await api.post<ChatMessage>(`/api/chats/${chat.id}/messages`, { content, client_id: clientId });
    messages = messages.filter((x) => x !== optimistic);
    if (res.ok) messages = asc([...messages.filter((x) => !x.pending), res.body, ...messages.filter((x) => x.pending)]);
    else draft = content;
    sending = false;
    await scrollToEnd();
  }

  $effect(() => {
    const ref = page.params.id;
    if (ref) void open(ref);
  });

  $effect(() => {
    if (!chat) return;
    const timer = setInterval(poll, 4000);
    return () => clearInterval(timer);
  });

  function onKey(e: KeyboardEvent) {
    // Enter sends on a hardware keyboard; the soft keyboard's Enter adds a newline.
    if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) {
      e.preventDefault();
      void send();
    }
  }
</script>

<div class="screen">
  <header>
    <button class="back" onclick={() => history.back()} aria-label="Back">
      <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </button>
    {#if chat}<Avatar url={who.avatar} name={who.name} size={34} />{/if}
    <h1>{who.name}</h1>
  </header>

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if missing}
    <p class="note">{t('noResults')}</p>
  {:else}
    <div class="list" bind:this={list}>
      {#if hasMore}<button class="older" onclick={older}>{t('loadMore')}</button>{/if}
      {#each messages as m (m.id)}
        {@const mine = m.sender_id === me}
        <div class="msg" class:mine>
          {#if chat?.type === 'group' && !mine}<span class="from">{byId.get(m.sender_id)?.name ?? ''}</span>{/if}
          <p class:pending={m.pending} class:deleted={!!m.deleted_at}>{m.deleted_at ? 'Message deleted' : m.content}</p>
        </div>
      {/each}
    </div>

    <form onsubmit={(e) => { e.preventDefault(); void send(); }}>
      <textarea bind:value={draft} rows="1" placeholder="Message" onkeydown={onKey}></textarea>
      <button type="submit" disabled={!draft.trim() || sending} aria-label="Send">
        <svg viewBox="0 0 24 24"><path d="M4 12l16-8-6 16-3-7z" fill="currentColor" /></svg>
      </button>
    </form>
  {/if}
</div>

<style>
  /* This screen owns the whole viewport (the layout's tab-bar padding is cancelled). */
  .screen {
    position: fixed;
    inset: 0;
    z-index: 6;
    display: flex;
    flex-direction: column;
    background: var(--bg);
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: calc(var(--safe-top) + 8px) 8px 8px;
    border-bottom: 1px solid var(--border-subtle);
  }
  .back {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 0;
    background: none;
  }
  .back svg {
    width: 22px;
    height: 22px;
  }
  h1 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
  }
  .list {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px;
  }
  .older {
    align-self: center;
    padding: 6px 14px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface);
    font-size: 0.78rem;
  }
  .msg {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    max-width: 82%;
  }
  .msg.mine {
    align-self: flex-end;
    align-items: flex-end;
  }
  .from {
    margin: 0 8px 2px;
    font-size: 0.7rem;
    color: var(--text-muted);
  }
  .msg p {
    margin: 0;
    padding: 8px 12px;
    border-radius: 16px 16px 16px 4px;
    background: var(--container-2);
    font-size: 0.92rem;
    line-height: 1.35;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .msg.mine p {
    border-radius: 16px 16px 4px 16px;
    background: var(--primary);
  }
  .msg p.pending {
    opacity: 0.6;
  }
  .msg p.deleted {
    font-style: italic;
    color: var(--text-muted);
    background: var(--surface);
  }
  form {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    padding: 8px 12px calc(var(--safe-bottom) + 8px);
    border-top: 1px solid var(--border-subtle);
  }
  textarea {
    flex: 1;
    max-height: 120px;
    padding: 10px 14px;
    border-radius: 20px;
    border: 1px solid var(--border-subtle);
    background: var(--input);
    font-size: 0.95rem;
    resize: none;
  }
  form button {
    flex: none;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--primary);
  }
  form button:disabled {
    opacity: 0.4;
  }
  form button svg {
    width: 20px;
    height: 20px;
  }
  .note {
    padding: 80px 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.875rem;
  }
</style>
