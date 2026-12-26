<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { openUrl } from '@/lib/native'
  import { bubbleIcon } from '@/lib/bubbleIcons'
  import { bubbleAt, dismissBubble, dismissedIds } from '@/lib/bubbleRotation'
  import { getActiveBubbles, type ActiveBubbles, type Bubble } from '@/services/bubbleService'
  import IconButton from '@/ui/IconButton.svelte'
  import Pill from './Pill.svelte'

  // The message at the top of the feed: the one an admin set for now, or a word about suggestions.
  let got = $state.raw<ActiveBubbles | null | undefined>()
  let gone = $state.raw(dismissedIds(Date.now()))
  let clock = $state({ server: 0, open: 0 })
  $effect(() => {
    const opened = Date.now()
    let skew = 0
    const tick = () => (clock = { server: Date.now() + skew, open: Date.now() - opened })
    void getActiveBubbles().then((d) => {
      if (d) skew = d.now * 1000 - Date.now()
      tick()
      got = d
    })
    const timer = setInterval(tick, 15000)
    return () => clearInterval(timer)
  })
  const now = $derived.by<Partial<Bubble> | null>(() => {
    if (got === undefined) return null
    if (!got?.any) return { text: t('feedBubbleSuggest'), href: '/suggestions', icon: 'IoBulb', color: '#8b7bd8' }
    const b = bubbleAt(got.bubbles.filter((x) => !gone.has(x.id)), Math.floor(clock.server / 1000))
    return b && clock.open >= b.delay_seconds * 1000 ? b : null
  })
  function close() {
    dismissBubble(now as Bubble, Date.now())
    gone = new Set([...gone, now!.id!])
  }
</script>

{#if now}
  <div class="row">
    <Pill text={now.text!} href={now.href!} icon={bubbleIcon(now.icon!)} color={now.color} background={now.background} onclick={(e) => { if (/^https?:/.test(now.href!)) { e.preventDefault(); void openUrl(now.href!) } }} />
    {#if now.dismissible}<IconButton icon="close" size={16} label={t('close')} onclick={close} />{/if}
  </div>
{/if}

<style>.row { min-width: 0; gap: 0.2rem; }</style>
