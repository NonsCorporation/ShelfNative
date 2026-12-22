<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { toast } from '@/state/app.svelte'
  import { createGroup, startDirect } from '@/state/chat.svelte'
  import type { Chat } from '@/services/chatService'
  import type { UserHit } from '@/services/userService'
  import Dialog from '@/ui/Dialog.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import People from './People.svelte'
  let { me, onopen, onClose }: { me: number; onopen: (c: Chat) => void; onClose: () => void } = $props()
  let kind = $state<'direct' | 'group'>('direct')
  let title = $state('')
  let members = $state.raw<UserHit[]>([])
  let busy = $state(false)
  let bad = $state('')
  async function pick(u: UserHit) {
    if (kind === 'group') return void (members = members.some((m) => m.id === u.id) ? members.filter((m) => m.id !== u.id) : [...members, u])
    busy = true
    const r = await startDirect(u.id)
    busy = false
    if (r.ok) onopen(r.data)
    else bad = r.code === 'messages_not_allowed' ? t('chatNotAllowed') : r.error
  }
  async function create() {
    busy = true
    const r = await createGroup(title.trim(), members.map((m) => m.id))
    busy = false
    if (!r.ok) return void (bad = r.error)
    const skipped = r.data.skipped_user_ids?.length ?? 0
    if (skipped) toast(t('chatSkipped', { n: skipped }))
    onopen(r.data)
  }
</script>

<Dialog title={t('chatNew')} {onClose} action={kind === 'group' ? { label: t('chatCreateGroup'), run: create, disabled: !title.trim() || busy } : undefined}>
  <div class="col">
    <Tabs value={kind} options={[{ id: 'direct', label: t('chatDirectTab'), icon: 'person' }, { id: 'group', label: t('chatGroupTab'), icon: 'people' }]} onpick={(k) => ((kind = k), (bad = ''))} />
    {#if kind === 'group'}<input class="input" maxlength="100" placeholder={t('chatGroupName')} aria-label={t('chatGroupName')} bind:value={title} />{/if}
    {#if bad}<p class="bad small" role="alert">{bad}</p>{/if}
    {#key kind}<People {me} picked={kind === 'group' ? members : undefined} onpick={pick} {busy} />{/key}
  </div>
</Dialog>
