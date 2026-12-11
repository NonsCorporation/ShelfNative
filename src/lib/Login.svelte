<script lang="ts">
  import { auth } from '$lib/auth.svelte';
</script>

<main>
  <div class="mark">📚</div>
  <h1>Shelf</h1>
  <p class="tagline">Track what you read and watch.</p>

  {#if auth.error}
    <p class="error" role="alert">{auth.error}</p>
  {/if}

  <button onclick={() => auth.login()} disabled={auth.signingIn}>
    {auth.signingIn ? 'Signing in…' : 'Continue'}
  </button>
</main>

<style>
  main {
    min-height: 100dvh;
    padding: calc(var(--safe-top) + 24px) 24px calc(var(--safe-bottom) + 24px);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 8px;
  }
  .mark {
    width: 84px;
    height: 84px;
    border-radius: 24px;
    display: grid;
    place-items: center;
    font-size: 40px;
    background: var(--surface);
    margin-bottom: 12px;
  }
  h1 {
    margin: 0;
    font-size: 2rem;
    letter-spacing: -0.02em;
  }
  .tagline {
    margin: 0 0 24px;
    color: var(--muted);
  }
  .error {
    color: var(--danger);
    margin: 0 0 8px;
  }
  button {
    width: 100%;
    max-width: 320px;
    padding: 14px 20px;
    border: 0;
    border-radius: 14px;
    background: var(--primary);
    font-weight: 600;
    font-size: 1rem;
  }
  button:disabled {
    opacity: 0.6;
  }
</style>
