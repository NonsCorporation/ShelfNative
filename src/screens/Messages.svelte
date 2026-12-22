<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { auth } from '@/state/auth.svelte'
  import { chat, loadChats, putChat } from '@/state/chat.svelte'
  import { back, navigate, page as ownPage, router } from '@/state/router.svelte'
  import { chatRef, findChatByRef, isFetchableChatRef } from '@/lib/chatFormat'
  import { chatApi, type Chat } from '@/services/chatService'
  import Empty from '@/ui/Empty.svelte'
  import ChatList from '@/components/chat/ChatList.svelte'
  import GroupDialog from '@/components/chat/GroupDialog.svelte'
  import NewChat from '@/components/chat/NewChat.svelte'
  import Thread from '@/components/chat/Thread.svelte'

  // Your chats and the one that is open: beside each other, or one at a time where there is no room.
  const at = ownPage()
  const me = auth.user!.id
  const ref = $derived(at.get('chat'))
  const open = $derived(ref ? findChatByRef(chat.chats, ref, me) : null)
  let missing = $state('')
  let making = $state(false)
  let group = $state(false)
  let width = $state(0)
  const both = $derived(width > 760)
  $effect(() => void loadChats())
  $effect(() => {
    if (!ref || !chat.loaded || open) return
    if (!isFetchableChatRef(ref)) return void (missing = ref)
    const asked = ref
    void chatApi.getChat(asked).then((r) => (r.ok ? putChat(r.data) : (missing = asked)))
  })
  function pick(c: Chat) {
    making = false
    if (both || ref) at.set({ chat: chatRef(c, me) })
    else navigate(`/messages?chat=${chatRef(c, me)}`)
  }
  const close = () => (router.canGoBack && !both ? back() : at.set({ chat: null }))
</script>

<div class="page" class:both bind:clientWidth={width}>
  {#if both || !ref}<div class="side"><ChatList {me} active={open?.id} onpick={pick} onnew={() => (making = true)} /></div>{/if}
  {#if both || ref}
    <div class="main">
      {#if open}{#key open.id}<Thread chat={open} {me} onback={both ? undefined : close} ongroup={() => (group = true)} />{/key}
      {:else if ref && missing === ref}<Empty icon="chat" title={t('chatNotFound')}><button class="btn" onclick={() => at.set({ chat: null })}>{t('chatBack')}</button></Empty>
      {:else if !ref}<Empty icon="chat" title={t('chatPick')} />{/if}
    </div>
  {/if}
</div>
{#if making}<NewChat {me} onopen={pick} onClose={() => (making = false)} />{/if}
{#if group && open}<GroupDialog chat={open} {me} ongone={() => ((group = false), close())} onClose={() => (group = false)} />{/if}

<style>
  .page { height: 100%; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
  .both { grid-template-columns: 320px minmax(0, 1fr); }
  .side { min-height: 0; padding: 0.4rem 0.8rem 0; }
  .both .side { border-right: 1px solid var(--line); }
  .main { min-height: 0; }
</style>
