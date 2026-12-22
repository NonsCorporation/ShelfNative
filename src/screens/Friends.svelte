<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, copy, failed } from '@/state/app.svelte'
  import { auth } from '@/state/auth.svelte'
  import { startDirect } from '@/state/chat.svelte'
  import { navigate, page as ownPage } from '@/state/router.svelte'
  import { SITE_URL } from '@/lib/api'
  import { chatRef } from '@/lib/chatFormat'
  import { userPath } from '@/lib/paths'
  import { acceptFriendRequest, cancelFriendRequest, listFriendships, rejectFriendRequest, removeFriend, type FriendEntry } from '@/services/friendshipService'
  import Avatar from '@/ui/Avatar.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Search from '@/ui/Search.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Tabs from '@/ui/Tabs.svelte'

  // Your friends, who asked to be one, and whom you asked.
  const at = ownPage()
  const me = auth.user!.id
  const tab = $derived((['requests', 'sent'] as const).find((x) => x === at.get('tab')) ?? 'friends')
  let all = $state.raw<Record<'friends' | 'requests' | 'sent', FriendEntry[]> | null>(null)
  let query = $state('')
  let busy = $state(false)
  const load = async () => {
    const [friends, requests, sent] = await Promise.all([listFriendships('friends', me), listFriendships('pending', me), listFriendships('sent', me)])
    all = { friends, requests, sent }
  }
  $effect(() => void load())
  const people = $derived.by(() => {
    const list = all?.[tab] ?? []
    const q = tab === 'friends' ? query.trim().toLowerCase().replace(/^@/, '') : ''
    return q ? list.filter((f) => f.name.toLowerCase().includes(q) || f.username.toLowerCase().includes(q)) : list
  })
  async function act(f: () => Promise<boolean>) {
    busy = true
    if (!(await f().catch(() => false))) failed(t('friendsActionFailed'))
    await load()
    busy = false
  }
  async function write(p: FriendEntry) {
    busy = true
    const r = await startDirect(p.userId)
    busy = false
    if (r.ok) navigate(`/messages?chat=${chatRef(r.data, me)}`)
    else failed(r.code === 'messages_not_allowed' ? t('chatNotAllowed') : r.error)
  }
  const drop = async (p: FriendEntry) => (await ask({ title: t('removeFriend'), message: t('friendsRemoveConfirm', { name: p.name }), confirm: t('removeFriend'), danger: true })) && act(() => removeFriend(p.username))
</script>

<div class="page col">
  <div class="row between wrap"><h1>{t('friendsLabel')}</h1><a class="btn soft" href="/search?tab=users"><Icon name="personPlus" size={16} />{t('friendsFind')}</a></div>
  <Tabs line value={tab} options={[{ id: 'friends', label: t('friendsLabel'), count: all?.friends.length }, { id: 'requests', label: t('friendsRequests'), count: all?.requests.length }, { id: 'sent', label: t('friendsSent'), count: all?.sent.length }]} onpick={(v) => at.set({ tab: v === 'friends' ? null : v })} />
  {#if !all}<Skeleton count={5} />
  {:else}
    {#if tab === 'friends' && all.friends.length > 6}<Search bind:value={query} placeholder={t('friendsSearch')} />{/if}
    {#if !people.length}
      {#if tab !== 'friends'}<Empty icon="people" title={t(tab === 'sent' ? 'friendsNoSent' : 'friendsNoRequests')} />
      {:else if query}<p class="muted center">{t('friendsNoMatch')}</p>
      {:else}<Empty icon="people" title={t('friendsPageEmpty')}><button class="btn primary" onclick={() => copy(SITE_URL)}><Icon name="link" size={16} />{t('copyInviteLink')}</button></Empty>{/if}
    {:else}
      <div>
        {#each people as p (p.username)}
          <div class="row one">
            <a class="row grow" href={userPath(p.username)}><Avatar id={p.userId} url={p.avatarUrl} name={p.name} size={46} /><span class="grow"><span class="strong cut">{p.name}</span><span class="muted small cut">@{p.username}</span></span></a>
            {#if tab === 'friends'}<IconButton icon="chat" label={t('chatMessageButton')} onclick={() => busy || write(p)} /><IconButton icon="close" danger label={t('removeFriend')} onclick={() => busy || drop(p)} />
            {:else if tab === 'requests'}<button class="btn primary small" disabled={busy} onclick={() => act(() => acceptFriendRequest(p.username))}><Icon name="check" size={15} />{t('acceptRequest')}</button><IconButton icon="close" label={t('declineRequest')} onclick={() => busy || act(() => rejectFriendRequest(p.username))} />
            {:else}<button class="btn small" disabled={busy} onclick={() => act(() => cancelFriendRequest(p.username))}>{t('cancelRequest')}</button>{/if}
          </div>
        {/each}
      </div>
    {/if}
  {/if}
</div>

<style>
  .page { max-width: 640px; margin: 0 auto; gap: 1.2rem; }
  .one { padding: 0.55rem 0.7rem; margin: 0 -0.7rem; border-radius: 15px; }
  .one:hover { background: var(--fill); }
  .one .grow > span { display: block; }
</style>
