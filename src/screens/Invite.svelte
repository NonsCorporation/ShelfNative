<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { auth, signedIn } from '@/state/auth.svelte'
  import { putChat } from '@/state/chat.svelte'
  import { navigate } from '@/state/router.svelte'
  import { chatApi, type InvitePreview } from '@/services/chatService'
  import Avatar from '@/ui/Avatar.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  // A link into a group.
  let { token }: { token: string } = $props()
  let p = $state.raw<InvitePreview | null>(null)
  let bad = $state(false)
  let busy = $state(false)
  $effect(() => {
    void auth.user?.id
    void chatApi.previewInvite(token).then((r) => (r.ok ? (p = r.data) : (bad = true)))
  })
  const go = (id: number) => navigate(`/messages?chat=${id}`, { replace: true })
  async function join() {
    if (!signedIn('messages')) return
    if (p!.is_member) return go(p!.id)
    busy = true
    const r = await chatApi.joinInvite(token)
    busy = false
    if (!r.ok) return failed(r.status === 404 ? t('chatInviteInvalid') : r.error)
    putChat(r.data)
    go(r.data.id)
  }
</script>

{#if bad}<Empty icon="link" title={t('chatInviteInvalidTitle')} text={t('chatInviteInvalid')}><button class="btn" onclick={() => navigate('/messages')}>{t('chatTitle')}</button></Empty>
{:else if !p}<Skeleton count={3} />
{:else}
  <div class="card col">
    <p class="muted">{t('chatInviteHeading')}</p>
    <Avatar id="chat-{p.id}" url={p.avatar_url} name={p.title} size={84} />
    <h1>{p.title}</h1>
    <p class="muted small">{t('chatMembers', { n: p.member_count })}</p>
    <div class="row faces">{#each p.participants.slice(0, 6) as u (u.user_id)}<Avatar id={u.user_id} url={u.avatar_url} name={u.name} size={32} />{/each}</div>
    <button class="btn primary" disabled={busy} onclick={join}>{t(!auth.user ? 'chatInviteSignIn' : p.is_member ? 'chatInviteOpen' : 'chatInviteJoin')}</button>
  </div>
{/if}

<style>
  .card { max-width: 400px; margin: 3rem auto; padding: 2rem; align-items: center; text-align: center; }
  .faces { gap: 0.3rem; }
</style>
