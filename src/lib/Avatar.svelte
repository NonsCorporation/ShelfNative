<script lang="ts">
  // A round user avatar: their photo, else the first letter of their name.
  let { url, name = '', size = 40 }: { url?: string; name?: string; size?: number } = $props();
  const initial = $derived((name || '?').trim().charAt(0).toUpperCase());
</script>

<span class="avatar" style:width="{size}px" style:height="{size}px" style:font-size="{size * 0.42}px">
  {#if url}
    <img src={url} alt="" loading="lazy" />
  {:else}
    {initial}
  {/if}
</span>

<style>
  .avatar {
    flex: none;
    display: inline-grid;
    place-items: center;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: 50%;
    background: var(--container-2);
    font-weight: 600;
    color: var(--text-muted);
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
</style>
