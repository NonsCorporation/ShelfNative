<script lang="ts">
  import { page } from '$app/state';
  import { t } from '$lib/i18n.svelte';

  // The places the web client's mobile bar links to, plus search and the profile.
  const TABS = [
    { href: '/', label: () => t('home'), match: (p: string) => p === '/', d: 'M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z' },
    { href: '/library', label: () => t('library'), match: (p: string) => p.startsWith('/library'), d: 'M4 5h4v14H4zM10 5h4v14h-4zM16.5 6.2l3.7-1 3.6 13.6-3.8 1z' },
    { href: '/discover', label: () => t('discover'), match: (p: string) => p.startsWith('/discover'), d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm3.6 5.4-1.8 5.4-5.4 1.8 1.8-5.4z' },
    { href: '/search', label: () => t('search'), match: (p: string) => p.startsWith('/search'), d: 'M10.5 3a7.5 7.5 0 0 1 5.9 12.1l4.3 4.3-1.4 1.4-4.3-4.3A7.5 7.5 0 1 1 10.5 3zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z' },
    { href: '/me', label: () => t('profile'), match: (p: string) => p.startsWith('/me'), d: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4.4 0-8 2.2-8 5v2h16v-2c0-2.8-3.6-5-8-5z' },
  ];
</script>

<nav aria-label="Main">
  {#each TABS as tab (tab.href)}
    {@const active = tab.match(page.url.pathname)}
    <a href={tab.href} class:active aria-current={active ? 'page' : undefined}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={tab.d} fill={active ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg>
      <span>{tab.label()}</span>
    </a>
  {/each}
</nav>

<style>
  nav {
    position: fixed;
    inset: auto 0 0 0;
    z-index: 5;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    padding-bottom: var(--safe-bottom);
    border-top: 1px solid var(--border-subtle);
    background: color-mix(in srgb, var(--bg) 92%, transparent);
    backdrop-filter: blur(12px);
  }
  a {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 9px 0 8px;
    color: var(--text-muted);
    text-decoration: none;
    font-size: 0.65rem;
    font-weight: 500;
  }
  a.active {
    color: var(--text);
  }
  svg {
    width: 24px;
    height: 24px;
  }
</style>
