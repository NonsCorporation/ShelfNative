<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, copy, toast } from '@/state/app.svelte'
  import { auth, signedIn } from '@/state/auth.svelte'
  import { navigate, page as ownPage } from '@/state/router.svelte'
  import { bingoPath, bingos, bingoShareUrl, boardAtRevision, completedLines, copyOfBingo, decodeShare, doneCount, markServerBoard, progressMask, type Bingo, type SharedRun } from '@/lib/bingo.svelte'
  import { bingoApi } from '@/services/bingoService'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Popover from '@/ui/Popover.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import AnswerDialog from '@/components/bingo/AnswerDialog.svelte'
  import BingoEditor from '@/components/bingo/BingoEditor.svelte'
  import Board from '@/components/bingo/Board.svelte'
  import ShareBingo from '@/components/bingo/ShareBingo.svelte'

  // A bingo to play, or how someone else did in it.
  let { id, user, run: runId }: { id: string; user?: string; run?: string } = $props()
  const at = ownPage()
  const me = $derived(auth.user?.uuid || auth.user?.username || 'guest')
  const myName = $derived(auth.user?.name || auth.user?.username || t('bingoYou'))
  const self = $derived(!user || user === me || user === auth.user?.username)
  // svelte-ignore state_referenced_locally
  const linked = at.get('d') ? decodeShare(at.get('d'), id) : null

  let far = $state.raw<{ board: Bingo; run: SharedRun | null; by: string } | null>(linked)
  const own = $derived(bingos.mine.find((b) => b.id === id))
  let ready = $state(!!linked)
  $effect(() => {
    if (linked) return
    void Promise.all([own ? null : bingoApi.board(id).catch(() => null), self ? null : bingoApi.playerRun(id, user!, runId).catch(() => null)]).then(([b, r]) => {
      if (b || r) markServerBoard(id)
      if (r) far = { board: r.board, run: { marks: r.board.kind === 'prompt' ? null : r.run.marks, answers: r.board.kind === 'prompt' ? r.run.answers : null }, by: r.by }
      else if (b) far = { board: b, run: null, by: '' }
      ready = true
    })
  })

  const latest = $derived(own ?? far?.board)
  const runs = $derived(latest ? (bingos.runs[latest.id] ?? []) : [])
  const mine = $derived(self && runId ? runs.find((r) => r.id === runId) : undefined)
  const theirs = $derived(!!far?.run && (!self || (!!runId && !mine)))
  const run = $derived(theirs ? undefined : (mine ?? (runId && self ? undefined : runs[runs.length - 1])))
  const b = $derived(theirs ? far!.board : latest && run ? boardAtRevision(latest, bingos.revisions[latest.id], run.revision) : latest)
  const answers = $derived(theirs ? (far!.run!.answers ?? null) : (run?.answers ?? null))
  const mask = $derived(b ? progressMask(b, (theirs ? far!.run!.marks : run?.marks) ?? undefined, answers ?? undefined) : [])
  const done = $derived(doneCount(mask))
  const total = $derived(b ? b.rows * b.cols : 0)
  const lines = $derived(b ? completedLines(mask, b.rows, b.cols).length : 0)
  const any = $derived(!!b && done > (b.freeCenter && b.rows % 2 && b.cols % 2 ? 1 : 0))
  const old = $derived(!!run && !!latest && run.revision < latest.revision)
  const locked = $derived(theirs || !!run?.finishedAt)

  let editing = $state(false)
  let sharing = $state(false)
  let answering = $state<number | null>(null)
  const boardLink = $derived(latest ? bingoShareUrl(latest).url : '')
  const resultLink = $derived(!b ? '' : theirs ? bingoShareUrl(b, { userId: user, runId, run: { marks: far!.run!.marks ?? undefined, answers: far!.run!.answers ?? undefined }, by: far!.by }).url : bingoShareUrl(b, { userId: me, runId: run?.id, run, by: myName }).url)
  const pick = (i: number) => (b!.kind === 'prompt' ? (answering = i) : void bingos.toggle($state.snapshot(b!) as Bingo, run?.id, i))
  const toRun = (r: string) => navigate(bingoPath(id, me, r), { replace: true })
  function keep() {
    if (!signedIn()) return
    const mine = copyOfBingo(latest!, myName)
    bingos.save(mine)
    toast(t('bingoCopySaved'))
    navigate(bingoPath(mine.id))
  }
  async function remove() {
    if (await ask({ title: t('bingoDeleteTitle'), message: t('bingoDeleteText2') })) { bingos.remove(id); navigate('/discover?tab=bingo', { replace: true }) }
  }
  async function removeRun() {
    if (await ask({ title: t('bingoDeleteRunTitle'), message: t('bingoDeleteRunText') })) { bingos.deleteRun(id, run!.id); navigate(bingoPath(id), { replace: true }) }
  }
  async function update() {
    if (await ask({ title: t('bingoUpdateRunTitle'), message: t('bingoUpdateRunText'), confirm: t('bingoUpdateRun'), danger: false })) bingos.updateRun(latest!, run!.id)
  }
</script>

{#if b && latest}
  <div class="page col" style:--w="{Math.min(760, Math.max(440, b.cols * 96))}px">
    <div class="row top">
      <div class="grow col head">
        <span class="muted small row"><Icon name="bingo" size={16} />{t(b.kind === 'prompt' ? 'bingoTagPrompt' : 'bingoTagList')} · {b.rows}×{b.cols}{#if latest.official}<span class="tag"><Icon name="official" size={13} />SomeShelf</span>{/if}</span>
        <h1>{latest.title}</h1>
        {#if latest.author && !latest.official && !own}<span class="muted small">{t('bingoBy', { name: latest.author })}</span>{/if}
      </div>
      <button class="btn soft" onclick={() => (sharing = true)}><Icon name="share" size={16} />{t('share')}</button>
      <Popover menu label={t('more')} icon="more" class="btn dots">{#snippet children(close)}
        <button onclick={() => (close(), copy(boardLink))}><Icon name="link" size={17} />{t('bingoShareBoardRow')}</button>
        {#if own}<button onclick={() => (close(), (editing = true))}><Icon name="pencil" size={17} />{t('bingoEdit')}</button>{:else}<button onclick={() => (close(), keep())}><Icon name="copy" size={17} />{t('bingoCopy')}</button>{/if}
        {#if run}
          <hr />
          {#if run.finishedAt}<button onclick={() => (close(), bingos.reopenRun(id, run!.id))}><Icon name="undo" size={17} />{t('bingoReopen')}</button>
          {:else if any}<button onclick={() => (close(), bingos.finishRun(id, run!.id))}><Icon name="checkAll" size={17} />{t('bingoFinishRun')}</button><button onclick={() => (close(), bingos.resetRun(id, run!.id))}><Icon name="refresh" size={17} />{t('bingoStartOver')}</button>{/if}
          <button onclick={() => (close(), removeRun())}><Icon name="close" size={17} />{t('bingoDeleteRun')}</button>
        {/if}
        {#if own}<hr /><button class="danger" onclick={() => (close(), remove())}><Icon name="trash" size={17} />{t('bingoDelete')}</button>{/if}
      {/snippet}</Popover>
    </div>
    {#if latest.description}<p>{latest.description}</p>{/if}
    {#if theirs}<div class="card row wrap"><Icon name="people" size={20} /><span class="grow"><span class="strong">{t('bingoTheirResult', { name: far?.by || b.author || '?' })}</span><br /><span class="muted small">{t('bingoTheirResultHint')}</span></span><button class="btn primary" onclick={() => navigate(bingoPath(id))}>{t('bingoPlayMine')}</button></div>
    {:else if user && !self && ready}<p class="muted small">{t('bingoResultUnavailable')}</p>{/if}
    {#if old}<div class="card row wrap small"><span class="grow">{t(run!.finishedAt ? 'bingoOutdatedFinished' : 'bingoOutdatedRun')}</span>{#if !run!.finishedAt}<button class="btn small" onclick={update}>{t('bingoUpdateRun')}</button>{/if}</div>{/if}
    {#if !theirs && runs.length}
      <div class="scroll-x">{#each runs as r, i (r.id)}<button class="chip" class:on={r.id === run?.id} onclick={() => toRun(r.id)}>{#if r.finishedAt}<Icon name="check" size={14} />{/if}{t('bingoRunN', { n: i + 1 })}</button>{/each}<button class="chip" title={t('bingoNewRun')} aria-label={t('bingoNewRun')} onclick={() => toRun(bingos.startRun(latest!))}><Icon name="plus" size={16} /></button></div>
    {/if}
    <div class="col progress"><div class="row between"><span><b class="nums">{done}</b>{" "}<span class="muted small">/ {total} {t(b.kind === 'prompt' ? 'bingoFilledLabel' : 'bingoTickedLabel')}</span></span>{#if lines}<span class="row small strong gold"><Icon name="trophy" size={16} />{done === total ? t('bingoAllDone') : lines === 1 ? t('bingoLineOne') : t('bingoLinesMany', { count: lines })}</span>{/if}</div><i><s style:width="{(done / total) * 100}%"></s></i></div>
    <Board rows={b.rows} cols={b.cols} cells={b.cells} free={b.freeCenter} kind={b.kind} {mask} {answers} onpick={locked ? undefined : pick} />
    {#if !theirs}<div class="row between wrap"><span class="muted small">{t(run?.finishedAt ? 'bingoRunLocked' : b.kind === 'prompt' ? 'bingoTapFillHint' : 'bingoTapHint')}</span>{#if run?.finishedAt}<button class="btn" onclick={() => toRun(bingos.startRun(latest!))}><Icon name="plus" size={16} />{t('bingoNewRun')}</button>{/if}</div>{/if}
  </div>
  {#if answering !== null && b.cells[answering]}<AnswerDialog prompt={b.cells[answering]!.title} type={b.mediaType} current={run?.answers[answering] ?? null} onClose={() => (answering = null)} onanswer={(c) => { bingos.setAnswer(b!, run?.id, answering!, c); answering = null }} />{/if}
  {#if sharing}<ShareBingo board={b} {mask} {answers} link={any && (theirs || run) ? resultLink : boardLink} onClose={() => (sharing = false)} />{/if}
  {#if editing}<BingoEditor board={latest} author={myName} runs={runs.length} onClose={() => (editing = false)} onsave={(n) => { bingos.save(n); editing = false }} />{/if}
{:else if ready}<Empty icon="bingo" title={t(at.get('d') ? 'bingoSharedInvalid' : 'bingoNotFound')} />{:else}<Skeleton count={4} />{/if}

<style>
  .page { max-width: var(--w); margin: 0 auto; gap: 1.1rem; }
  .top { align-items: flex-start; }
  .head { gap: 0.25rem; }
  .progress { gap: 0.4rem; }
  .progress b { font-size: 1.5rem; }
  i { display: block; height: 7px; border-radius: 9px; background: var(--fill); overflow: hidden; }
  s { display: block; height: 100%; border-radius: 9px; background: var(--accent); }
</style>
