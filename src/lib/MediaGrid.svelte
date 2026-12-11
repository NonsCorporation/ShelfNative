<script lang="ts">
  import { creatorLine, mediaHref, type Media } from '$lib/media';

  // A cover grid of catalog titles; each opens its page.
  let { items, label }: { items: Media[]; label?: (m: Media) => string | undefined } = $props();
</script>

<ul class="grid">
  {#each items as m (m.id)}
    <li>
      <a href={mediaHref(m)}>
        <div class="cover">
          {#if m.cover_url}
            <img src={m.cover_url} alt="" loading="lazy" />
          {:else}
            <div class="placeholder">{m.title}</div>
          {/if}
          {#if label?.(m)}<span class="badge">{label(m)}</span>{/if}
        </div>
        <p class="t">{m.title}</p>
        <p class="s">{creatorLine(m)}</p>
      </a>
    </li>
  {/each}
</ul>

<style>
  .grid {
    list-style: none;
    margin: 0;
    padding: 8px 16px;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    gap: 16px 12px;
  }
  a {
    display: block;
    color: inherit;
    text-decoration: none;
  }
  .cover {
    position: relative;
    aspect-ratio: 2 / 3;
    overflow: hidden;
    border-radius: 10px;
    background: var(--container);
  }
  .cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .placeholder {
    height: 100%;
    padding: 8px;
    display: grid;
    place-items: center;
    text-align: center;
    font-size: 0.75rem;
    color: var(--text-muted);
  }
  .badge {
    position: absolute;
    left: 6px;
    bottom: 6px;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--primary);
    font-size: 0.65rem;
    font-weight: 600;
  }
  .t {
    margin: 6px 0 0;
    font-size: 0.8rem;
    font-weight: 600;
    line-height: 1.25;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .s {
    margin: 2px 0 0;
    font-size: 0.7rem;
    color: var(--text-muted);
  }
</style>
