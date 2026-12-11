<script lang="ts">
  import type { Snippet } from 'svelte';

  // Top bar for a pushed screen: back arrow, title, optional trailing action.
  let { title, children }: { title: string; children?: Snippet } = $props();
</script>

<header>
  <button class="back" onclick={() => history.back()} aria-label="Back">
    <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
  </button>
  <h1>{title}</h1>
  <div class="trail">{@render children?.()}</div>
</header>

<style>
  header {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: calc(var(--safe-top) + 8px) 8px 8px;
    background: var(--bg);
    border-bottom: 1px solid var(--border-subtle);
  }
  .back {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 0;
    background: none;
  }
  .back svg {
    width: 22px;
    height: 22px;
  }
  h1 {
    flex: 1;
    margin: 0;
    font-size: 1.1rem;
    font-weight: 600;
  }
  .trail {
    display: flex;
    align-items: center;
  }
</style>
