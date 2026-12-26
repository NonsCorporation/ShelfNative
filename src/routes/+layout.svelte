<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { auth } from '$lib/auth.svelte';
  import Login from '$lib/Login.svelte';
  import TabBar from '$lib/TabBar.svelte';
  import UpdateBanner from '$lib/updates/UpdateBanner.svelte';

  let { children } = $props();

  onMount(() => {
    void auth.init();
  });
</script>

{#if auth.loading}
  <div class="splash"><div class="spinner"></div></div>
{:else if auth.user}
  <main>{@render children()}</main>
  <TabBar />
{:else}
  <Login />
{/if}
<UpdateBanner />

<style>
  main {
    /* room for the fixed tab bar (≈56px + the gesture area) */
    padding-bottom: calc(var(--safe-bottom) + 56px);
  }
  .splash {
    min-height: 100dvh;
    display: grid;
    place-items: center;
  }
  .spinner {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 3px solid var(--container-2);
    border-top-color: var(--primary);
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
