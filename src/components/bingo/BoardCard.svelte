<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { bingoPath, boardAtRevision, completedLines, doneCount, progressMask, type Bingo, type BingoRevision, type BingoRun } from '@/lib/bingo.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Board from './Board.svelte'
  // A bingo, as far as you got in it last.
  let { board: latest, runs, revisions, by = true }: { board: Bingo; runs?: BingoRun[]; revisions?: BingoRevision[]; by?: boolean } = $props()
  const run = $derived(runs?.[runs.length - 1])
  const b = $derived(run ? boardAtRevision(latest, revisions, run.revision) : latest)
  const mask = $derived(progressMask(b, run?.marks, run?.answers))
  const lines = $derived(completedLines(mask, b.rows, b.cols).length)
</script>

<a class="card" href={bingoPath(latest.id)}>
  <span class="b"><Board rows={b.rows} cols={b.cols} cells={b.cells} free={b.freeCenter} kind={b.kind} {mask} answers={run?.answers} mini /></span>
  <span class="grow col">
    <span class="strong clamp2">{latest.title}</span>
    <span class="row wrap tiny muted"><Icon name={b.kind === 'prompt' ? 'comment' : 'done'} size={13} />{t(b.kind === 'prompt' ? 'bingoTagPrompt' : 'bingoTagList')} · {b.rows}×{b.cols}{#if latest.official}<Icon name="official" size={14} />{:else if by && latest.author} · {latest.author}{/if}</span>
    <span class="small muted">{t(b.kind === 'prompt' ? 'bingoFilledCount' : 'bingoProgress', { count: doneCount(mask), total: b.rows * b.cols })}</span>
    {#if lines}<span class="small strong accent">{t('bingoLines', { count: lines })}</span>{/if}
    {#if runs && runs.length > 1}<span class="tiny muted">{t('bingoRunsCount', { n: runs.length })}</span>{/if}
  </span>
</a>

<style>
  .card { display: flex; gap: 1rem; min-width: 0; }
  .card:hover { background: var(--fill); }
  .b { width: 104px; flex-shrink: 0; }
  .col { gap: 0.3rem; }
  .wrap { gap: 0.3rem; }
</style>
