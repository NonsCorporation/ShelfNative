<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { bingoPath } from '@/lib/bingo.svelte'
  import { shortTimeAgo, type BingoFeedRun } from '@/services/activityService'
  import Board from '@/components/bingo/Board.svelte'
  let { run: r, player }: { run: BingoFeedRun; player: string } = $props()
</script>

<a class="row" href={bingoPath(r.boardId, player, r.runId)}>
  <span class="b"><Board rows={r.rows} cols={r.cols} cells={r.cells ?? []} free={r.freeCenter} kind={r.kind} mask={r.mask} answers={r.answers} mini /></span>
  <span class="grow"><span class="strong clamp2">{r.title}</span><span class="muted small">{t('bingoSquares', { n: r.done, total: r.total })}{r.finishedAt ? ` · ${shortTimeAgo(r.finishedAt)}` : ''}</span></span>
</a>

<style>
  a { padding: 0.4rem; margin: 0 -0.4rem; border-radius: 13px; }
  a:hover { background: var(--fill); }
  .b { width: 62px; flex-shrink: 0; }
</style>
