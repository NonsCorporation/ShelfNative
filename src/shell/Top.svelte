<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { back, navigate, router } from '@/state/router.svelte'
  import { auth } from '@/state/auth.svelte'
  import { shelf } from '@/state/shelf.svelte'
  import { isWindows } from '@/lib/platform'
  import { win } from '@/lib/native'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Search from '@/ui/Search.svelte'
  import Logo from '@/ui/Logo.svelte'

  // The strip along the top: the way back, search, and on Windows the window's own buttons. It is what the window is
  // moved by.
  let { phone = false }: { phone?: boolean } = $props()

  let query = $state('')
  let search = $state<ReturnType<typeof Search>>()
  let max = $state(false)
  if (isWindows) {
    const look = () => void win.isMaximized().then((m) => (max = m))
    look()
    win.onResized(look)
  }
  $effect(() => { query = router.path === '/search' ? (router.params.get('q') ?? '') : '' })
  function go() {
    if (query.trim()) navigate(`/search?q=${encodeURIComponent(query.trim())}`, { replace: router.path === '/search' })
  }
  export const focus = () => (phone ? navigate('/search') : search?.focus())
</script>

<header data-tauri-drag-region class:phone>
  {#if router.canGoBack && !(phone && router.path === '/')}
    <IconButton icon="back" label={t('back')} size={phone ? 24 : 18} onclick={back} />
  {:else if phone}
    <button class="logo" onclick={() => navigate('/')} aria-label={t('home')}><Logo size={34} /></button>
  {/if}
  {#if phone}
    <div class="grow"></div>
    <IconButton icon="search" label={t('search')} size={22} onclick={() => navigate('/search')} />
    {#if auth.user}<IconButton icon="bell" label={t('notifications')} size={22} count={shelf.unread} onclick={() => navigate('/notifications')} />{/if}
  {:else}
    <div class="search"><Search bind:this={search} bind:value={query} placeholder={t('searchPlaceholder')} onsubmit={go} /></div>
    <div class="grow drag" data-tauri-drag-region></div>
    {#if isWindows}
      <div class="window">
        <button aria-label={t('windowMinimize')} onclick={win.minimize}><Icon name="minimize" size={15} /></button>
        <button aria-label={t(max ? 'windowRestore' : 'windowMaximize')} onclick={win.toggleMaximize}><Icon name={max ? 'restore' : 'maximize'} size={15} /></button>
        <button class="x" aria-label={t('close')} onclick={win.close}><Icon name="close" size={16} /></button>
      </div>
    {/if}
  {/if}
</header>

<style>
  header { display: flex; align-items: center; gap: 0.5rem; height: 52px; flex-shrink: 0; padding: 0 0 0 1rem; }
  .search { width: min(440px, 60%); }
  .drag { align-self: stretch; }
  .window { display: flex; align-self: flex-start; }
  .window button { display: grid; place-items: center; width: 46px; height: 34px; color: var(--muted); }
  .window button:hover { color: var(--fg); background: var(--fill); }
  .window .x:hover { color: #fff; background: #e81123; }
  .phone { height: calc(52px + env(safe-area-inset-top)); padding: env(safe-area-inset-top) 0.4rem 0 0.5rem; gap: 0; }
  .logo { display: grid; padding-left: 0.4rem; color: var(--accent); }
</style>
