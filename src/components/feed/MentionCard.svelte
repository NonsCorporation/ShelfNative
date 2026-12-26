<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { mediaPath } from '@/lib/paths'
  import { TYPE_META } from '@/lib/typeMeta'
  import type { PostMention } from '@/services/activityService'
  import type { MediaItem } from '@/types'
  import Cover from '@/ui/Cover.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Shelve from '@/components/media/Shelve.svelte'
  // A work someone's post is about.
  let { m }: { m: PostMention } = $props()
  const item = $derived({ ...m, id: String(m.id), author: m.author ?? '' } as MediaItem)
  const meta = $derived(TYPE_META[m.type] ?? TYPE_META.book)
</script>

<div class="row one">
  <a class="c" href={mediaPath(item)}><Cover url={m.coverUrl} title={m.title} author={m.author} /></a>
  <div class="grow"><a class="strong small clamp2" href={mediaPath(item)}>{m.title}</a><p class="muted tiny cut"><Icon name={meta.icon} size={12} /> {#if m.author}{#if m.makerUuid}<a href="/p/{m.makerUuid}">{m.author}</a>{:else}{m.author}{/if} · {/if}{m.year || t(meta.labelKey)}</p></div>
  <Shelve {item} />
</div>

<style>
  .one { gap: 0.8rem; }
  .c { width: 38px; flex-shrink: 0; }
  .c :global(.cover) { border-radius: 5px; }
  p a { color: inherit; }
  .one :global(svg) { vertical-align: -2px; }
</style>
