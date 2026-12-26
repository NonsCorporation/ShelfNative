<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import IconButton from './IconButton.svelte'
  let { page, pages, onpick }: { page: number; pages: number; onpick: (p: number) => void } = $props()
  const shown = $derived([...new Set([1, page - 1, page, page + 1, pages])].filter((p) => p >= 1 && p <= pages))
</script>

{#if pages > 1}
  <nav>
    <IconButton icon="back" label={t('previousPage')} onclick={() => page > 1 && onpick(page - 1)} />
    {#each shown as p, i (p)}
      {#if i && p - shown[i - 1] > 1}<span class="muted">…</span>{/if}
      <button class="nums" class:on={p === page} aria-current={p === page ? 'page' : undefined} onclick={() => onpick(p)}>{p}</button>
    {/each}
    <IconButton icon="chevron" label={t('next')} onclick={() => page < pages && onpick(page + 1)} />
  </nav>
{/if}

<style>
  nav { display: flex; align-items: center; justify-content: center; gap: 0.25rem; margin: 2rem 0 0.5rem; }
  nav > button { min-width: 36px; height: 36px; border-radius: 999px; font-size: 0.88rem; }
  nav > button:hover { background: var(--fill); }
  .on { background: var(--fg) !important; color: var(--bg); font-weight: 600; }
</style>
