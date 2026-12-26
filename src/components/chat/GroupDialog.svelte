<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, copy, toast } from '@/state/app.svelte'
  import { forgetChat, putChat } from '@/state/chat.svelte'
  import { SITE_URL } from '@/lib/api'
  import { userPath } from '@/lib/paths'
  import { chatApi, type Chat, type ChatInvite, type Result } from '@/services/chatService'
  import type { UserHit } from '@/services/userService'
  import Avatar from '@/ui/Avatar.svelte'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import ChatAvatar from './ChatAvatar.svelte'
  import People from './People.svelte'

  // A group: its name, who is in it, the link that invites, and the way out.
  let { chat: c, me, ongone, onClose }: { chat: Chat; me: number; ongone: () => void; onClose: () => void } = $props()
  const admin = $derived(c.participants.find((p) => p.user_id === me)?.role === 'admin')
  // svelte-ignore state_referenced_locally
  let title = $state(c.title)
  let adding = $state(false)
  let more = $state.raw<UserHit[]>([])
  let invite = $state.raw<ChatInvite | null | undefined>()
  let busy = $state(false)
  let bad = $state('')
  $effect(() => void chatApi.getInvite(c.id).then((r) => (invite = r.ok ? r.data.invite : null)))
  const url = $derived(invite ? `${SITE_URL}/messages/invite/${invite.token}` : '')
  async function run<T>(f: () => Promise<Result<T>>, then: (d: T) => void) {
    if (busy) return
    busy = true
    bad = ''
    const r = await f()
    busy = false
    if (r.ok) then(r.data)
    else bad = r.error
  }
  const rename = () => title.trim() && title.trim() !== c.title && run(() => chatApi.renameGroup(c.id, title.trim()), putChat)
  const add = () => run(() => chatApi.addMembers(c.id, more.map((u) => u.id)), (r) => {
    putChat(r)
    adding = false
    more = []
    if (r.skipped_user_ids?.length) toast(t('chatSkipped', { n: r.skipped_user_ids.length }))
  })
  const drop = (id: number) => run(() => chatApi.removeMember(c.id, id), () => putChat({ ...c, participants: c.participants.filter((p) => p.user_id !== id) }))
  const gone = () => (forgetChat(c.id), ongone())
  const leave = async () => (await ask({ title: t('chatLeave'), message: t('chatLeaveConfirm'), confirm: t('chatLeave') })) && run(() => chatApi.leaveChat(c.id), gone)
  const remove = async () => (await ask({ title: t('chatDeleteGroup'), message: t('chatDeleteChatConfirm'), confirm: t('chatDelete') })) && run(() => chatApi.deleteChat(c.id), gone)
</script>

{#if adding}
  <Dialog title={t('chatAddMembers')} {onClose} onBack={() => (adding = false)} action={{ label: t('chatAdd'), run: add, disabled: busy || !more.length }}>
    {#if bad}<p class="bad small">{bad}</p>{/if}
    <People {me} picked={more} inside={c.participants.map((p) => p.user_id)} onpick={(u) => (more = more.some((m) => m.id === u.id) ? more.filter((m) => m.id !== u.id) : [...more, u])} />
  </Dialog>
{:else}
  <Dialog title={t('chatGroupSettings')} {onClose}>
    <div class="col all">
      <form class="row" onsubmit={(e) => (e.preventDefault(), void rename())}>
        <ChatAvatar chat={c} {me} size={54} />
        {#if admin}<input class="input grow" maxlength="100" aria-label={t('chatGroupName')} bind:value={title} />{#if title.trim() && title.trim() !== c.title}<button class="btn primary" disabled={busy}>{t('save')}</button>{/if}{:else}<h2>{c.title}</h2>{/if}
      </form>
      {#if bad}<p class="bad small" role="alert">{bad}</p>{/if}
      <section>
        <div class="row between"><h3>{t('chatMembers', { n: c.participants.length })}</h3><button class="btn soft small" onclick={() => (adding = true)}><Icon name="personPlus" size={15} />{t('chatAddMembers')}</button></div>
        {#each c.participants as p (p.user_id)}
          <div class="row one"><a class="row grow" href={userPath(p.username)} onclick={onClose}><Avatar id={p.user_id} url={p.avatar_url} name={p.name} size={36} /><span class="grow"><span class="strong cut">{p.user_id === me ? t('chatYou') : p.name || p.username}</span><span class="muted small cut">@{p.username}</span></span></a>
            {#if p.role === 'admin'}<span class="tag">{t('chatAdmin')}</span>{/if}
            {#if admin && p.user_id !== me}<IconButton icon="close" danger label={t('chatRemoveMember')} onclick={() => drop(p.user_id)} />{/if}</div>
        {/each}
      </section>
      <section class="col">
        <div><h3>{t('chatInviteLink')}</h3><p class="muted small">{t('chatInviteHint')}</p></div>
        {#if invite}
          <div class="row link"><span class="small muted cut grow">{url.replace(/^https?:\/\//, '')}</span><button class="btn soft small" onclick={() => copy(url, t('linkCopied'))}><Icon name="copy" size={15} />{t('chatInviteCopy')}</button></div>
          <div class="row"><button class="btn small" disabled={busy} onclick={() => run(() => chatApi.createInvite(c.id), (d) => (invite = d.invite))}>{t('chatInviteNew')}</button><button class="btn small danger" disabled={busy} onclick={() => run(() => chatApi.revokeInvite(c.id), () => (invite = null))}>{t('chatInviteRevoke')}</button></div>
        {:else if invite === null}<div><button class="btn soft" disabled={busy} onclick={() => run(() => chatApi.createInvite(c.id), (d) => (invite = d.invite))}><Icon name="link" size={16} />{t('chatInviteCreate')}</button></div>{/if}
      </section>
      <div class="row wrap"><button class="btn danger" onclick={leave}><Icon name="logout" size={16} />{t('chatLeave')}</button>{#if admin}<button class="btn danger" onclick={remove}><Icon name="trash" size={16} />{t('chatDeleteGroup')}</button>{/if}</div>
    </div>
  </Dialog>
{/if}

<style>
  .all { gap: 1.4rem; }
  .one { padding: 0.4rem 0; }
  .one .grow > span { display: block; }
  .link { padding: 0.3rem 0.35rem 0.3rem 0.9rem; border-radius: 999px; background: var(--fill); }
</style>
