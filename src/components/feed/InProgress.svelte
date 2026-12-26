<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { noteStatus } from '@/state/library.svelte'
  import { openMedia } from '@/state/media.svelte'
  import { mediaPath } from '@/lib/paths'
  import { libraryService } from '@/services/libraryService'
  import type { MediaItem } from '@/types'
  import Cover from '@/ui/Cover.svelte'
  // Something being read or watched, and how far.
  let { item, slim = false }: { item: MediaItem; slim?: boolean } = $props()
  let pct = $state(0)
  let n = $state(0)
  $effect(() => {
    void n
    if (item.type === 'book') void libraryService.getProgress(item.id).then(([p]) => (pct = p ? (p.page && item.pages ? Math.min(100, Math.round((p.page / item.pages) * 100)) : (p.progress_pct ?? 0)) : 0), () => {})
    else if (item.type === 'series') void libraryService.getEpisodeStats(item.id).then((s) => (pct = s.total ? Math.round((s.watched / s.total) * 100) : 0), () => {})
  })
  const go = () => openMedia(item.type === 'movie' ? 'finish' : 'progress', item, (s) => { n++; if (s && s !== item.status) noteStatus(item, s) })
</script>

<div class="row one" class:slim>
  <a href={mediaPath(item)}><Cover url={item.coverUrl} title={item.title} author={item.author} /></a>
  <button class="grow" onclick={go} title={t('updateProgress')}><span class="strong small clamp2">{item.title}</span><span class="row"><span class="bar"><i style:width="{pct}%"></i></span><span class="muted tiny nums">{pct}%</span></span></button>
</div>

<style>
  .one { gap: 0.8rem; }
  a { width: 44px; flex-shrink: 0; }
  a :global(.cover) { border-radius: 6px; }
  button { text-align: left; min-width: 0; padding: 0.3rem 0; }
  button:hover .strong { color: var(--accent); }
  button .row { margin-top: 0.35rem; }
  .bar { flex: 1; height: 5px; border-radius: 9px; background: var(--fill); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--accent); border-radius: inherit; transition: width 240ms ease; }
  .slim { width: 214px; flex-shrink: 0; padding: 0.5rem; border-radius: 14px; background: var(--card); }
  .slim a { width: 34px; }
</style>
