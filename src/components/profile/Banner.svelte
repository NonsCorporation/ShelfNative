<script lang="ts">
  import type { Snippet } from 'svelte'
  import { bannerColor, photoColor } from '@/lib/avatarColor'
  import { bannerCss } from '@/lib/bannerColor'
  import { picture } from '@/lib/native'

  // The band over a profile: the colour chosen, else the photo's own, or a picture (Horizon).
  let { id, color, photo, image, auto = $bindable(''), children }: { id: number; color?: string | null; photo?: string | null; image?: string | null; auto?: string; children?: Snippet } = $props()
  let read = $state<string | null>(null)
  $effect(() => {
    let gone = false
    read = null
    void photoColor(photo).then((c) => gone || (read = c), () => {})
    return () => (gone = true)
  })
  $effect(() => void (auto = read ?? bannerColor(null, photo, id)))
</script>

<div class="banner" style:background={bannerCss(color) ?? read ?? bannerColor(null, photo, id)}>
  {#if image}<img src={image.startsWith('blob:') ? image : picture(image)} alt="" />{/if}
  {@render children?.()}
</div>

<style>
  .banner { position: relative; height: 170px; border-radius: 22px; transition: background-color 200ms ease; }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
  @container screen (max-width: 620px) { .banner { height: 128px; } }
</style>
