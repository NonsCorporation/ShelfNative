<script lang="ts">
  import { picture } from '@/lib/native'
  import { hashHue } from '@/lib/hashHue'

  // A cover, never an empty box: with none, or one that does not load, it is drawn from the title and the author. Its
  // corners are a book's, or a film's poster.
  let { url, title = '', author = '', eager = false, square = false }: { url?: string | null; title?: string; author?: string; eager?: boolean; square?: boolean } = $props()

  let broken = $state<string | null>(null)
  let shown = $state(false)
  const hue = $derived(hashHue(`${title}${author}`))
</script>

<span class="cover" class:square>
  {#if url && broken !== url}
    <img
      src={picture(url)} alt={title} loading={eager ? 'eager' : 'lazy'} decoding="async" class:shown
      onerror={() => (broken = url)}
      onload={(e) => {
        shown = true
        const i = e.currentTarget as HTMLImageElement
        if (i.naturalWidth < 4) broken = url
      }}
    />
  {:else}
    <span class="drawn" style:background="hsl({hue}, 22%, 17%)">
      <span class="by">{author}</span>
      <span class="name">{title}</span>
      <i></i>
    </span>
  {/if}
</span>

<style>
  .cover {
    display: block; position: relative; width: 100%; aspect-ratio: 2 / 3; overflow: hidden; border-radius: 9px; container-type: inline-size; flex-shrink: 0;
    background: var(--fill); box-shadow: 0 2px 8px rgb(0 0 0 / 0.13);
  }
  .cover::after { content: ''; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--fg) 9%, transparent); pointer-events: none; }
  .square { aspect-ratio: 1; }
  img { display: block; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 200ms ease; }
  img.shown { opacity: 1; }
  .drawn { display: flex; flex-direction: column; justify-content: space-between; height: 100%; padding: 9cqw; color: #f1eee6; text-align: center; }
  .by { font-size: clamp(5px, 8.5cqw, 15px); opacity: 0.7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name { font-family: Georgia, serif; font-size: clamp(6px, 13cqw, 26px); line-height: 1.15; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 5; line-clamp: 5; overflow: hidden; }
  i { width: 22%; height: 1px; margin: 0 auto; background: currentColor; opacity: 0.4; }
  @container (max-width: 42px) { .by, .name, i { display: none; } }
</style>
