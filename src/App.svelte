<script lang="ts">
  import { untrack } from 'svelte'
  import { fly } from 'svelte/transition'
  import { app, toast } from '@/state/app.svelte'
  import { auth, refreshUser } from '@/state/auth.svelte'
  import { back, forward, navigate, router } from '@/state/router.svelte'
  import { t } from '@/state/i18n.svelte'
  import { loadPrivacy, prefs } from '@/state/prefs.svelte'
  import { forgetShelf, loadShelf, refreshUnread, shelf } from '@/state/shelf.svelte'
  import { startChat, stopChat } from '@/state/chat.svelte'
  import { isFocused, notify, onBack, onConnection, onLink, win } from '@/lib/native'
  import { isMac, isMobile } from '@/lib/platform'
  import { syncBingos } from '@/lib/bingo.svelte'
  import { find, type Shown } from './routes'
  import { inside, onLinkClick } from '@/shell/links'
  import Nav from '@/shell/Nav.svelte'
  import Top from '@/shell/Top.svelte'
  import Login from '@/shell/Login.svelte'
  import UpdateBanner from '@/shell/UpdateBanner.svelte'
  import MediaDialogs from '@/components/media/MediaDialogs.svelte'
  import ConfirmDialog from '@/ui/ConfirmDialog.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'

  let width = $state(innerWidth)
  const phone = $derived(isMobile || width <= 640)
  let top = $state<ReturnType<typeof Top>>()

  void refreshUser()
  onLink((url) => {
    const to = inside(url)
    if (to) navigate(to)
  })
  onConnection((c) => {
    if (c.sent) {
      toast(t('offlineSent'))
      app.shelfVersion++
    }
    if (c.online && !app.online && auth.unreachable) void refreshUser()
    app.online = c.online
    app.waiting = c.waiting
  })
  // Android's back: close what is on top first (every dialog listens for Escape), then go back a page.
  onBack(() => {
    if (document.querySelector('[role="dialog"], [data-over], [role="alertdialog"]')) dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    else if (router.path !== '/') back()
  })

  const me = $derived(auth.user?.id)
  $effect(() => {
    if (!me) return
    void loadShelf()
    void loadPrivacy()
    syncBingos(me)
    void startChat()
    const every = setInterval(async () => {
      const had = shelf.unread
      await refreshUnread()
      if (shelf.unread > had && prefs.notifications && !isFocused()) void notify('SomeShelf', t('newActivity', { n: shelf.unread }))
    }, 60_000)
    return () => {
      clearInterval(every)
      syncBingos(null)
      stopChat()
      forgetShelf()
    }
  })
  // Someone new is asked about themselves first.
  $effect(() => {
    if (auth.user?.finished_introduction === false && router.path !== '/welcome') untrack(() => navigate('/welcome', { replace: true }))
  })

  let shown = $state.raw<(Shown & { id: number }) | null>(null)
  let missing = $state(false)
  $effect(() => {
    const { id, path } = router
    void find(path).then((s) => {
      if (router.id !== id) return
      missing = !s
      shown = s && { ...s, id }
    })
  })
  const blocked = $derived(!!shown?.needs && !auth.user)

  // An open chat has a phone's whole screen.
  const whole = $derived(phone && !!auth.user && router.path === '/messages' && router.params.has('chat'))

  const TABS = ['/', '/library', '/discover', '/challenges', '/statistics', '/messages', '/notifications']
  function keydown(e: KeyboardEvent) {
    const mod = isMac ? e.metaKey : e.ctrlKey
    const typing = (e.target as Element).closest?.('input, textarea, [contenteditable="true"]')
    if (e.key === 'F11') void win.toggleFullscreen()
    else if (mod && (e.key === 'k' || e.key === 'f')) top?.focus()
    else if (e.key === '/' && !typing) top?.focus()
    else if ((e.altKey && e.key === 'ArrowLeft') || (isMac && mod && e.key === '[')) back()
    else if ((e.altKey && e.key === 'ArrowRight') || (isMac && mod && e.key === ']')) forward()
    else if (mod && TABS[Number(e.key) - 1]) navigate(TABS[Number(e.key) - 1])
    else if (mod && e.key === ',') navigate('/settings')
    else return
    e.preventDefault()
  }
  // The mouse's side buttons.
  function mouse(e: MouseEvent) {
    if (e.button === 3) back()
    else if (e.button === 4) forward()
  }
</script>

<svelte:window bind:innerWidth={width} onkeydown={keydown} onmouseup={mouse} onclick={onLinkClick} onauxclick={onLinkClick} oncontextmenu={(e) => { if (!import.meta.env.DEV && !(e.target as Element).closest('input, textarea, [contenteditable], p, .text')) e.preventDefault() }} />

<div class="app" class:phone>
  {#if !phone}<Nav />{/if}
  <div class="main">
    {#if !whole}<Top bind:this={top} {phone} />{/if}
    {#if !app.online}
      <div class="offline small" role="status"><Icon name="cloudOff" size={16} />{app.waiting ? t('offlineWaiting', { n: app.waiting }) : t('offline')}</div>
    {/if}
    <main id="screen" class:fill={shown?.fill && !blocked}>
      {#if auth.loading}
        <!-- Who it is decides what every screen shows. -->
      {:else if missing}
        <Empty icon="search" title={t('pageGone')}><button class="btn" onclick={() => navigate('/')}>{t('home')}</button></Empty>
      {:else if blocked}
        <Empty icon="lock" title={t(`loginModalTitle${shown!.needs![0].toUpperCase()}${shown!.needs!.slice(1)}`)} text={t(`loginModalText${shown!.needs![0].toUpperCase()}${shown!.needs!.slice(1)}`)}>
          <button class="btn primary" onclick={() => (app.login = { reason: shown!.needs })}>{t('authSignIn')}</button>
        </Empty>
      {:else if shown}
        {#key shown.id}<shown.Screen {...shown.props} />{/key}
      {/if}
    </main>
    {#if phone && !whole}<Nav bottom />{/if}
  </div>
</div>

<MediaDialogs />
<UpdateBanner />
{#if app.login}<Login {...app.login} />{/if}
{#if app.question}
  <ConfirmDialog title={app.question.title} message={app.question.message} confirmLabel={app.question.confirm} danger={app.question.danger ?? true} onConfirm={() => app.question?.answer(true)} onCancel={() => app.question?.answer(false)} />
{/if}
{#if app.toast}
  {#key app.toast.id}<div class="toast small" class:bad={app.toast.bad} role="status" transition:fly={{ y: 12, duration: prefs.animations ? 160 : 0 }}>{app.toast.text}</div>{/key}
{/if}

<style>
  .app { display: flex; height: 100%; }
  .main { display: flex; flex-direction: column; flex: 1; min-width: 0; }
  main { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 0.6rem 1.8rem 3rem; container: screen / inline-size; overscroll-behavior: contain; }
  .phone main { padding: 0.4rem 1rem 2rem; }
  .app main.fill { padding: 0; overflow: hidden; }
  .offline { display: flex; align-items: center; justify-content: center; gap: 0.5rem; padding: 0.35rem 1rem; color: var(--muted); background: var(--fill); }
  .toast { position: fixed; left: 50%; bottom: calc(26px + env(safe-area-inset-bottom)); translate: -50% 0; z-index: 200; max-width: min(90vw, 460px); padding: 0.6rem 1.15rem; border-radius: 999px; color: var(--bg); background: var(--fg); box-shadow: 0 10px 30px rgb(0 0 0 / 0.28); font-weight: 520; }
  .phone + .toast, .app.phone ~ .toast { bottom: calc(84px + env(safe-area-inset-bottom)); }
  .toast.bad { background: var(--danger); color: #fff; }
</style>
