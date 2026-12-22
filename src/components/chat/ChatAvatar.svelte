<script lang="ts">
  import { otherParticipant } from '@/lib/chatFormat'
  import type { Chat } from '@/services/chatService'
  import Avatar from '@/ui/Avatar.svelte'
  let { chat: c, me, size = 44 }: { chat: Chat; me: number; size?: number } = $props()
  const other = $derived(c.type === 'direct' ? otherParticipant(c, me) : undefined)
</script>

{#if c.type === 'direct'}<Avatar id={other?.user_id ?? 0} url={other?.avatar_url} name={other?.name} {size} />{:else}<Avatar id="chat-{c.id}" url={c.avatar_url} name={c.title} {size} />{/if}
