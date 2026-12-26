<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import { chat } from '@/state/chat.svelte'
  import { chatTitle, formatChatTime, otherParticipant, previewText } from '@/lib/chatFormat'
  import type { Chat } from '@/services/chatService'
  import IconButton from '@/ui/IconButton.svelte'
  import Search from '@/ui/Search.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import ChatAvatar from './ChatAvatar.svelte'
  let { me, active, onpick, onnew }: { me: number; active?: number; onpick: (c: Chat) => void; onnew: () => void } = $props()
  let query = $state('')
  const title = (c: Chat) => chatTitle(c, me, t('chatDeletedUser'))
  const shown = $derived.by(() => {
    const q = query.trim().toLowerCase()
    return q ? chat.chats.filter((c) => title(c).toLowerCase().includes(q) || c.participants.some((p) => p.username.toLowerCase().includes(q))) : chat.chats
  })
  const said = (c: Chat) => {
    const last = c.last_message
    if (last) return `${last.sender_id === me ? `${t('chatYou')}: ` : ''}${last.deleted_at ? t('chatDeleted') : previewText(last.content)}`
    const other = c.type === 'direct' && otherParticipant(c, me)
    return other ? `@${other.username}` : t('chatMembers', { n: c.participants.length })
  }
</script>

<div class="list col">
  <div class="row between top"><h1>{t('chatTitle')}</h1><IconButton icon="pencil" label={t('chatNew')} onclick={onnew} /></div>
  {#if chat.chats.length > 4}<Search bind:value={query} placeholder={t('chatSearchPlaceholder')} />{/if}
  <div class="chats">
    {#if !chat.loaded}<Skeleton count={5} />
    {:else if !shown.length}<div class="none muted small center"><p class="strong">{t(query ? 'chatNoPeople' : 'chatEmpty')}</p>{#if !query}<p>{t('chatEmptyHint')}</p>{/if}</div>
    {:else}
      {#each shown as c (c.id)}
        <button class="row" class:on={c.id === active} onclick={() => onpick(c)}>
          <ChatAvatar chat={c} {me} size={46} />
          <span class="grow">
            <span class="row between"><span class="strong cut">{title(c)}</span>{#if c.last_message}<span class="muted tiny nums">{formatChatTime(c.last_message.created_at, i18n.language)}</span>{/if}</span>
            <span class="row between"><span class="small cut" class:muted={!c.unread_count} class:strong={c.unread_count}>{said(c)}</span>{#if c.unread_count}<b class="nums">{c.unread_count > 99 ? '99+' : c.unread_count}</b>{/if}</span>
          </span>
        </button>
      {/each}
    {/if}
  </div>
</div>

<style>
  .list { height: 100%; gap: 0.7rem; }
  .top { padding-left: 0.4rem; }
  .chats { flex: 1; min-height: 0; overflow-y: auto; }
  button.row { width: 100%; gap: 0.8rem; padding: 0.6rem; border-radius: 15px; text-align: left; }
  button.row:hover { background: var(--fill); }
  button.on { background: color-mix(in srgb, var(--accent) 14%, transparent); }
  b { flex-shrink: 0; min-width: 1.25rem; padding: 0 0.35rem; border-radius: 99px; text-align: center; font-size: 0.72rem; line-height: 1.25rem; color: var(--bg); background: var(--accent); }
  .none { padding: 3rem 1rem; }
</style>
