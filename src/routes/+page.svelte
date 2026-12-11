<script lang="ts">
  import { auth } from '$lib/auth.svelte';
  import Library from '$lib/Library.svelte';
  import Login from '$lib/Login.svelte';
</script>

{#if auth.loading}
  <div class="splash"><div class="spinner"></div></div>
{:else if auth.user}
  <Library />
{:else}
  <Login />
{/if}

<style>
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
