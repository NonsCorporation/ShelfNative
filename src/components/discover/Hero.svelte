<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { picture } from '@/lib/native'
  import { mediaPath } from '@/lib/paths'
  import { TYPE_META } from '@/lib/typeMeta'
  import type { CatalogItem } from '@/services/catalogService'
  import Cover from '@/ui/Cover.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Shelve from '@/components/media/Shelve.svelte'

  // A few works worth a look, one after another.
  let { items }: { items: CatalogItem[] } = $props()
  let at = $state(0)
  let still = $state(false)
  const item = $derived(items[at % items.length])
  const go = (by: number) => (at = (at + by + items.length) % items.length)
  $effect(() => {
    if (items.length < 2 || still) return
    const timer = setInterval(() => go(1), 6500)
    return () => clearInterval(timer)
  })
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="hero" onpointerenter={(e) => (still = e.pointerType === 'mouse')} onpointerleave={() => (still = false)}>
  {#key item.id}
    {#if item.coverUrl}<img class="back" src={picture(item.coverUrl)} alt="" />{/if}
    <a class="c" href={mediaPath(item)}><Cover url={item.coverUrl} title={item.title} author={item.author} eager /></a>
    <div class="about">
      <h2 class="clamp2"><a href={mediaPath(item)}>{item.title}</a></h2>
      <p class="muted small row wrap"><Icon name={TYPE_META[item.type].icon} size={14} />{[item.type === 'book' ? item.author : item.director || item.author, item.year].filter(Boolean).join(' · ')}{#if item.communityRating > 0}<span class="gold strong nums">★ {item.communityRating.toFixed(1)}</span>{/if}</p>
      {#if item.description}<p class="clamp3 said">{item.description}</p>{/if}
      <div class="row wrap end-row"><Shelve {item} /></div>
    </div>
  {/key}
  {#if items.length > 1}
    <div class="row turn">
      <IconButton icon="back" label={t('back')} size={18} onclick={() => go(-1)} />
      <span class="tiny muted nums">{(at % items.length) + 1} / {items.length}</span>
      <IconButton icon="chevron" label={t('next')} size={18} onclick={() => go(1)} />
    </div>
  {/if}
</div>

<style>
  .hero { position: relative; display: flex; gap: 1.6rem; min-height: 268px; padding: 1.5rem; border-radius: 22px; overflow: hidden; background: var(--card); isolation: isolate; }
  .back { position: absolute; inset: -40px; z-index: -1; width: calc(100% + 80px); height: calc(100% + 80px); object-fit: cover; filter: blur(46px) saturate(1.4); opacity: 0.3; }
  .c { width: 146px; flex-shrink: 0; animation: rise 320ms ease; }
  .about { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.5rem; padding-bottom: 1.6rem; animation: rise 320ms ease; }
  .about h2 { font-size: 1.5rem; line-height: 1.2; }
  .said { max-width: 40rem; opacity: 0.85; }
  .end-row { margin-top: 0.6rem; }
  .turn { position: absolute; right: 0.8rem; bottom: 0.6rem; gap: 0.2rem; }
  @container screen (max-width: 620px) {
    .hero { gap: 1rem; padding: 1.1rem; }
    .c { width: 108px; }
    .about h2 { font-size: 1.2rem; }
  }
</style>
