<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { PRIVACY_FACETS, prefs, setShowReactions, setVisibility, type Visibility } from '@/state/prefs.svelte'
  import { failed } from '@/state/app.svelte'
  import { chatApi, type MessagePrivacy } from '@/services/chatService'
  import Icon, { type IconName } from '@/ui/Icon.svelte'
  import Switch from '@/ui/Switch.svelte'
  import Tabs from '@/ui/Tabs.svelte'

  // Who may see each part of your profile, and write to you.
  const FACET = { shelf: ['privacyShelf', 'library'], ratings: ['privacyRatings', 'star'], activity: ['privacyActivity', 'clock'] } as const
  const seen = $derived([{ id: 'nobody', label: t('visibilityNobody'), icon: 'lock' }, { id: 'friends', label: t('visibilityFriends'), icon: 'people' }, { id: 'everyone', label: t('visibilityEveryone'), icon: 'globe' }] as const)
  const write = $derived([seen[0], seen[1], { id: 'following', label: t('msgPrivacyFollowing'), icon: 'personPlus' }, seen[2]] as const)
  const SEEN: Record<Visibility, string> = { nobody: 'visibilityNobodyHint', friends: 'visibilityFriendsHint', everyone: 'visibilityEveryoneHint' }
  const WRITE: Record<MessagePrivacy, string> = { nobody: 'msgPrivacyNobodyHint', friends: 'msgPrivacyFriendsHint', following: 'msgPrivacyFollowingHint', everyone: 'msgPrivacyEveryoneHint' }
  let messages = $state<MessagePrivacy | null>(null)
  $effect(() => void chatApi.getPrivacy().then((r) => { if (r.ok) messages = r.data.message_privacy }))
  async function setMessages(v: MessagePrivacy) {
    const was = messages
    messages = v
    const r = await chatApi.setPrivacy(v)
    if (r.ok) return
    messages = was
    failed(r.error)
  }
</script>

{#snippet head(icon: IconName, title: string, hint: string, now: string)}<div class="row"><span class="i"><Icon name={icon} size={19} /></span><div class="grow"><p class="strong">{title}</p><p class="muted small">{hint} {now}</p></div></div>{/snippet}

<div class="col">
  {#each PRIVACY_FACETS as f (f)}
    <section class="card col">{@render head(FACET[f][1], t(FACET[f][0]), t(`${FACET[f][0]}Hint`), t(SEEN[prefs.privacy[f]]))}<Tabs value={prefs.privacy[f]} options={seen} onpick={(v) => setVisibility(f, v)} /></section>
  {/each}
  {#if messages}<section class="card col">{@render head('chat', t('privacyMessages'), t('privacyMessagesHint'), '')}<Tabs value={messages} options={write} onpick={setMessages} /><p class="muted small">{t(WRITE[messages])}</p></section>{/if}
  <section class="card"><Switch checked={prefs.showReactions} label={t('settingsShowActivityReactions')} hint={t('settingsShowActivityReactionsHint')} icon="heart" onchange={setShowReactions} /></section>
  <p class="muted small center">{t('privacyAutosaved')}</p>
</div>

<style>
  section.col { gap: 0.85rem; }
  .i { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 12px; color: var(--accent); background: color-mix(in srgb, var(--accent) 13%, transparent); }
</style>
