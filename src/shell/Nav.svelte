<script lang="ts">
  import type { IconName } from '@/ui/Icon.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Logo from '@/ui/Logo.svelte'
  import Avatar from '@/ui/Avatar.svelte'
  import Popover from '@/ui/Popover.svelte'
  import { t } from '@/state/i18n.svelte'
  import { auth, logout } from '@/state/auth.svelte'
  import { app } from '@/state/app.svelte'
  import { navigate, router } from '@/state/router.svelte'
  import { prefs, setPref } from '@/state/prefs.svelte'
  import { shelf } from '@/state/shelf.svelte'
  import { chat } from '@/state/chat.svelte'
  import { isLibrarian } from '@/services/librarianService'
  import { userPath } from '@/lib/paths'

  // The app's places: down the left on a computer, along the bottom on a phone.
  let { bottom = false }: { bottom?: boolean } = $props()

  type Place = { to: string; label: string; icon: IconName; count?: number; also?: string[] }
  const places = $derived<Place[]>([
    { to: '/', label: t('home'), icon: 'home', also: ['/post'] },
    { to: '/library', label: t('library'), icon: 'library', also: ['/lists', '/list'] },
    { to: '/discover', label: t('discover'), icon: 'compass', also: ['/b', '/m', '/p', '/series', '/franchise', '/search'] },
    { to: '/challenges', label: t('challenges'), icon: 'trophy', also: ['/challenge', '/bingo'] },
    { to: '/statistics', label: t('statistics'), icon: 'stats' },
  ])
  const more = $derived<Place[]>([
    { to: '/messages', label: t('chatTitle'), icon: 'chat', count: chat.unread, also: ['/chat'] },
    { to: '/notifications', label: t('notifications'), icon: 'bell', count: shelf.unread },
    { to: '/friends', label: t('friendsLabel'), icon: 'people' },
    ...(isLibrarian(auth.user?.role) ? [{ to: '/librarians', label: t('librarians'), icon: 'pencil' as const }] : []),
    ...(auth.user?.role === 'admin' ? [{ to: '/admin', label: t('adminPanel'), icon: 'shield' as const }] : []),
  ])
  const here = (p: Place) => [p.to, ...(p.also ?? [])].some((a) => router.path === a || (a !== '/' && router.path.startsWith(`${a}/`)))
  const mine = $derived(auth.user ? userPath(auth.user.username) : '')
</script>

{#snippet account()}
  {#if auth.user}
    <button onclick={() => navigate(mine)}><Icon name="person" />{t('profile')}</button>
    <button onclick={() => navigate('/settings')}><Icon name="gear" />{t('settingsTitle')}</button>
    {#if bottom}
      {#each more.slice(2) as p (p.to)}<button onclick={() => navigate(p.to)}><Icon name={p.icon} />{p.label}</button>{/each}
      <button onclick={() => navigate('/challenges')}><Icon name="trophy" />{t('challenges')}</button>
      <button onclick={() => navigate('/statistics')}><Icon name="stats" />{t('statistics')}</button>
    {/if}
    <button onclick={() => navigate('/suggestions')}><Icon name="bulb" />{t('siteSuggestionsTitle')}</button>
    <button onclick={() => navigate('/about')}><Icon name="info" />{t('about')}</button>
    <hr />
    <button class="danger" onclick={logout}><Icon name="logout" />{t('logout')}</button>
  {:else}
    <button onclick={() => (app.login = {})}><Icon name="login" />{t('authSignIn')}</button>
    <button onclick={() => navigate('/settings')}><Icon name="gear" />{t('settingsTitle')}</button>
    {#if bottom}<button onclick={() => navigate('/challenges')}><Icon name="trophy" />{t('challenges')}</button>{/if}
    <button onclick={() => navigate('/suggestions')}><Icon name="bulb" />{t('siteSuggestionsTitle')}</button>
    <button onclick={() => navigate('/about')}><Icon name="info" />{t('about')}</button>
  {/if}
{/snippet}

{#if bottom}
  <nav class="bottom">
    {#each places.filter((p) => p.to !== '/challenges' && p.to !== '/statistics') as p (p.to)}
      <button class:on={here(p)} aria-current={here(p) ? 'page' : undefined} onclick={() => navigate(p.to)}><Icon name={p.icon} size={23} filled={false} /><span>{p.label}</span></button>
    {/each}
    <button class:on={router.path.startsWith('/messages')} onclick={() => navigate('/messages')}>
      <Icon name="chat" size={23} /><span>{t('chatTitle')}</span>{#if chat.unread}<b class="nums">{chat.unread}</b>{/if}
    </button>
    <Popover label={t('account')} menu class="tab">
      {#snippet trigger()}
        {#if auth.user}<Avatar id={auth.user.id} url={auth.user.avatar_url} size={24} />{:else}<Icon name="person" size={23} />{/if}<span>{t('profile')}</span>
      {/snippet}
      {#snippet children()}{@render account()}{/snippet}
    </Popover>
  </nav>
{:else}
  <nav class="side" class:slim={!prefs.sidebar}>
    <div class="brand" data-tauri-drag-region><button onclick={() => navigate('/')} aria-label={t('home')}><Logo size={30} /></button><strong>SomeShelf</strong></div>
    {#each [places, more] as group, i (i)}
      {#if i}<hr />{/if}
      {#each group as p (p.to)}
        <button class="place" class:on={here(p)} title={prefs.sidebar ? undefined : p.label} aria-current={here(p) ? 'page' : undefined} onclick={() => navigate(p.to)}>
          <Icon name={p.icon} size={20} /><span class="grow cut">{p.label}</span>{#if p.count}<b class="nums">{p.count > 99 ? '99+' : p.count}</b>{/if}
        </button>
      {/each}
    {/each}
    <div class="grow" data-tauri-drag-region></div>
    <div class="foot">
      {#if auth.user || !prefs.sidebar}
        <Popover label={t('account')} menu width={220} class="me">
          {#snippet trigger()}
            {#if auth.user}
              <Avatar id={auth.user.id} url={auth.user.avatar_url} size={30} />
              <span class="grow cut">{auth.user.name || auth.user.username}</span>
            {:else}<Icon name="person" size={20} />{/if}
          {/snippet}
          {#snippet children()}{@render account()}{/snippet}
        </Popover>
      {:else}
        <button class="btn primary grow" onclick={() => (app.login = {})}>{t('authSignIn')}</button>
      {/if}
      <button class="fold" title={t('collapseSidebar')} aria-label={t('collapseSidebar')} onclick={() => setPref('sidebar', !prefs.sidebar)}><Icon name="sidebar" size={18} /></button>
    </div>
  </nav>
{/if}

<style>
  .side { display: flex; flex-direction: column; gap: 2px; width: 216px; flex-shrink: 0; padding: 0 0.7rem 0.7rem; background: var(--card); border-right: 1px solid var(--line); overflow-y: auto; overflow-x: hidden; }
  .brand { display: flex; align-items: center; gap: 0.4rem; height: 52px; padding-left: 0.35rem; flex-shrink: 0; margin-bottom: 0.35rem; color: var(--accent); }
  .brand strong { color: var(--fg); font-size: 1.02rem; letter-spacing: -0.01em; pointer-events: none; }
  .brand button { display: grid; }
  :global(html.mac) .brand { margin-top: 30px; }
  .place { display: flex; align-items: center; gap: 0.75rem; height: 38px; padding: 0 0.7rem; border-radius: 11px; text-align: left; font-size: 0.92rem; font-weight: 520; color: var(--muted); flex-shrink: 0; transition: background-color 120ms ease, color 120ms ease; }
  .place:hover { color: var(--fg); background: var(--fill); }
  .place.on { color: var(--accent); background: color-mix(in srgb, var(--accent) 13%, transparent); font-weight: 620; }
  hr { margin: 0.5rem 0.7rem; width: auto; }
  b { min-width: 19px; height: 19px; padding: 0 5px; border-radius: 999px; font-size: 11px; line-height: 19px; text-align: center; color: #fff; background: var(--danger); }
  .foot { display: flex; align-items: center; gap: 0.3rem; }
  .foot :global(.me) { display: flex; align-items: center; gap: 0.6rem; flex: 1; min-width: 0; height: 44px; padding: 0 0.45rem; border-radius: 11px; text-align: left; font-size: 0.9rem; font-weight: 550; }
  .foot :global(.me:hover), .fold:hover { background: var(--fill); }
  .fold { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; color: var(--muted); flex-shrink: 0; }
  .slim { width: 62px; }
  .slim .brand strong, .slim .place span, .slim .foot :global(.me span) { display: none; }
  .slim .brand { padding-left: 0.4rem; }
  .slim .place { justify-content: center; padding: 0; position: relative; }
  .slim .place b { position: absolute; top: 2px; right: 2px; }
  .slim .foot { flex-direction: column; }
  .slim .foot :global(.me) { justify-content: center; width: 100%; flex: none; }

  .bottom { display: flex; flex-shrink: 0; padding: 6px 4px calc(6px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); background: var(--bg); }
  .bottom > button, .bottom :global(.tab) { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 4px 0; color: var(--muted); font-size: 0.68rem; font-weight: 560; }
  .bottom :global(span) { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bottom > .on { color: var(--accent); }
  .bottom b { position: absolute; top: 0; left: calc(50% + 6px); }
</style>
