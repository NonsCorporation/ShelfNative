<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { auth, signedIn } from '@/state/auth.svelte'
  import { startDirect } from '@/state/chat.svelte'
  import { navigate } from '@/state/router.svelte'
  import { chatRef } from '@/lib/chatFormat'
  import { acceptFriendRequest, cancelFriendRequest, follow, getFriendshipStatus, isFollowing, rejectFriendRequest, removeFriend, sendFriendRequest, unfollow, type FriendshipStatus } from '@/services/friendshipService'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Popover from '@/ui/Popover.svelte'

  // Following someone, being friends with them, writing to them.
  let { id, handle }: { id: number; handle: string } = $props()
  const NONE: FriendshipStatus = { status: 'none', isRequester: false }
  let friend = $state.raw(NONE)
  let following = $state(false)
  let busy = $state(false)
  $effect(() => {
    if (!auth.user) return
    void getFriendshipStatus(handle).then((f) => (friend = f))
    void isFollowing(handle).then((f) => (following = f))
  })
  async function turn(next: FriendshipStatus, f: (h: string) => Promise<boolean>) {
    if (!signedIn('profile') || busy) return
    busy = true
    const was = friend
    friend = next
    if (!(await f(handle).catch(() => false))) (friend = was), failed(t('friendsActionFailed'))
    busy = false
  }
  async function toggle() {
    if (!signedIn('profile') || busy) return
    busy = true
    following = !following
    if (!(await (following ? follow : unfollow)(handle).catch(() => false))) (following = !following), failed(t('friendsActionFailed'))
    busy = false
  }
  async function write() {
    if (!signedIn('profile') || busy) return
    busy = true
    const r = await startDirect(id)
    busy = false
    if (r.ok) navigate(`/messages?chat=${chatRef(r.data, auth.user!.id)}`)
    else failed(r.code === 'messages_not_allowed' ? t('chatNotAllowed') : r.error)
  }
</script>

<div class="row wrap">
  <button class="btn" class:primary={!following} class:soft={following} onclick={toggle}><Icon name={following ? 'check' : 'plus'} size={16} />{t(following ? 'following' : 'follow')}</button>
  {#if friend.status === 'accepted'}
    <Popover menu label={t('friendsLabel')} icon="people" width={210}><button class="danger" onclick={() => turn(NONE, removeFriend)}><Icon name="close" />{t('removeFriend')}</button></Popover>
  {:else if friend.status === 'pending' && friend.isRequester}
    <button class="btn" title={t('friendRequestHint')} onclick={() => turn(NONE, cancelFriendRequest)}><Icon name="close" size={16} />{t('cancelRequest')}</button>
  {:else if friend.status === 'pending'}
    <button class="btn primary" onclick={() => turn({ status: 'accepted', isRequester: false }, acceptFriendRequest)}><Icon name="check" size={16} />{t('acceptRequest')}</button>
    <IconButton icon="close" label={t('declineRequest')} onclick={() => turn(NONE, rejectFriendRequest)} />
  {:else}
    <button class="btn" onclick={() => turn({ status: 'pending', isRequester: true }, sendFriendRequest)}><Icon name="personPlus" size={16} />{t('addFriend')}</button>
  {/if}
  <button class="btn" onclick={write}><Icon name="chat" size={16} />{t('chatMessageButton')}</button>
</div>
