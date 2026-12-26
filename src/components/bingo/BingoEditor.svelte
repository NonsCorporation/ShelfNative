<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { BINGO_CELL_MAX, BINGO_DEFAULT, BINGO_DESC_MAX, BINGO_MAX, BINGO_MIN, BINGO_TITLE_MAX, canFreeCenter, cellFromCatalog, centerIndex, clampSize, emptyCells, filledCount, newBingoId, resizeCells, type Bingo, type BingoCell, type BingoKind } from '@/lib/bingo.svelte'
  import type { MediaType } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Switch from '@/ui/Switch.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import Official from '@/components/catalog/Official.svelte'
  import MediaPicker from '@/components/media/MediaPicker.svelte'
  import Board from './Board.svelte'

  // Making a bingo board, or changing one. Its squares are filled one by one, or from a pasted list.
  let { board, author, runs = 0, onsave, onClose }: { board?: Bingo; author: string; runs?: number; onsave: (b: Bingo) => void; onClose: () => void } = $props()
  // svelte-ignore state_referenced_locally
  const old = board
  let kind = $state<BingoKind>(old?.kind ?? 'list')
  let title = $state(old?.title ?? '')
  let description = $state(old?.description ?? '')
  let official = $state(!!old?.official)
  let media = $state<MediaType | 'any'>(old?.mediaType ?? 'any')
  let rows = $state(old?.rows ?? BINGO_DEFAULT)
  let cols = $state(old?.cols ?? BINGO_DEFAULT)
  let free = $state(old?.freeCenter ?? true)
  let cells = $state.raw<(BingoCell | null)[]>(old?.cells ?? emptyCells(BINGO_DEFAULT, BINGO_DEFAULT))
  let how = $state<'catalog' | 'text' | 'paste'>(old?.kind === 'prompt' ? 'text' : 'catalog')
  let text = $state('')
  let bulk = $state('')
  const total = $derived(rows * cols)
  const freeOk = $derived(canFreeCenter(rows, cols))
  const centre = $derived(free && freeOk ? centerIndex(rows, cols) : null)
  const filled = $derived(filledCount({ cells, freeCenter: free && freeOk, rows, cols }))
  const nextEmpty = (from: number) => {
    for (let s = 1; s <= total; s++) if (!cells[(from + s) % total] && (from + s) % total !== centre) return (from + s) % total
    return null
  }
  let sel = $state<number | null>(null)
  sel = nextEmpty(-1)
  const lines = $derived(bulk.split('\n').map((l) => l.trim().slice(0, BINGO_CELL_MAX)).filter(Boolean))

  function setKind(k: BingoKind) {
    kind = k
    how = k === 'prompt' ? 'text' : 'catalog'
    if (k === 'prompt') cells = cells.map((c) => c && { kind: 'text', title: c.title })
  }
  function size(r: number, c: number) {
    r = clampSize(r); c = clampSize(c)
    if (r === rows && c === cols) return
    cells = resizeCells(cells, rows, cols, r, c)
    rows = r
    cols = c
    sel = nextEmpty(-1)
  }
  function step(by: number) {
    let i = sel ?? (by > 0 ? -1 : total)
    do i = (i + by + total) % total
    while (i === centre)
    sel = i
  }
  function place(cell: BingoCell | null) {
    if (sel === null) return
    const at = sel
    cells = cells.map((c, i) => (i === at ? cell : c))
    text = ''
    if (cell) sel = nextEmpty(at)
  }
  function shuffle() {
    const spots = cells.map((_, i) => i).filter((i) => i !== centre)
    const all = spots.map((i) => cells[i])
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[all[i], all[j]] = [all[j], all[i]]
    }
    const next = [...cells]
    spots.forEach((s, k) => (next[s] = all[k]))
    cells = next
  }
  function pour() {
    const next = [...cells]
    let k = 0
    for (let i = 0; i < total && k < lines.length; i++) if (i !== centre && !next[i]) next[i] = { kind: 'text', title: lines[k++] }
    cells = next
    bulk = ''
    sel = nextEmpty(-1)
  }
  const save = () =>
    onsave({
      id: old?.id ?? newBingoId(), kind, title: title.trim().slice(0, BINGO_TITLE_MAX), description: description.trim().slice(0, BINGO_DESC_MAX), author: official ? '' : author, official,
      freeCenter: free && freeOk, rows, cols, cells: cells.map((c, i) => (i === centre ? null : c)), ...(media === 'any' ? {} : { mediaType: media }), revision: old?.revision ?? 1, createdAt: old?.createdAt ?? Date.now(),
    })
</script>

{#snippet stepper(label: string, n: number, set: (n: number) => void)}
  <div class="field"><span>{label}</span><div class="row stepper"><IconButton icon="minus" label={t('bingoFewer')} size={16} onclick={() => set(n - 1)} /><input class="nums" type="number" min={BINGO_MIN} max={BINGO_MAX} value={n} aria-label={label} onchange={(e) => { set(Number(e.currentTarget.value)); e.currentTarget.value = String(label === t('bingoRows') ? rows : cols) }} /><IconButton icon="plus" label={t('bingoMore')} size={16} onclick={() => set(n + 1)} /></div></div>
{/snippet}

<Dialog title={t(old ? 'bingoEdit' : 'bingoNew')} {onClose} width={920} action={{ label: t('save'), run: save, disabled: !title.trim() || filled < total }}>
  {#if old && runs}<p class="card small muted warn">{t('bingoEditWarn', { n: runs })}</p>{/if}
  <div class="two">
    <div class="col">
      <input class="input" bind:value={title} maxlength={BINGO_TITLE_MAX} placeholder={t('bingoTitlePlaceholder')} aria-label={t('title')} />
      <textarea class="input" rows="2" bind:value={description} maxlength={BINGO_DESC_MAX} placeholder={t('bingoDescPlaceholder')} aria-label={t('description')}></textarea>
      {#if !old}<Tabs value={kind} options={[{ id: 'list', label: t('bingoKindList'), icon: 'done' }, { id: 'prompt', label: t('bingoKindPrompt'), icon: 'comment' }]} onpick={setKind} />{/if}
      <p class="muted tiny">{t(kind === 'list' ? 'bingoKindListHint' : 'bingoKindPromptHint')}</p>
      <div class="row wrap">{@render stepper(t('bingoRows'), rows, (n) => size(n, cols))}{@render stepper(t('bingoCols'), cols, (n) => size(rows, n))}</div>
      <div class="row wrap">{#each [3, 4, 5, 7, 10] as n (n)}<button class="chip nums" class:on={rows === n && cols === n} onclick={() => size(n, n)}>{n}×{n}</button>{/each}</div>
      <Switch bind:checked={() => free && freeOk, (v) => { free = v; if (sel === centerIndex(rows, cols)) sel = null }} disabled={!freeOk} icon="star" label={t('bingoFreeCenter')} hint={t(freeOk ? 'bingoFreeCenterHint' : 'bingoFreeCenterOdd')} />
      <Official bind:checked={official} />
      <div class="field"><span>{t('bingoSectionMedia')}</span><Tabs value={media} options={[{ id: 'any', label: t('all') }, { id: 'book', label: t('books') }, { id: 'movie', label: t('movies') }, { id: 'series', label: t('seriesPlural') }]} onpick={(m) => (media = m)} /></div>
    </div>
    <div class="col">
      <div class="row between"><span class="small muted nums">{t('bingoFilled', { count: filled, total })}</span><span class="row"><button class="btn small ghost" onclick={shuffle}><Icon name="swap" size={15} />{t('bingoShuffle')}</button><button class="btn small ghost" onclick={() => { cells = emptyCells(rows, cols); sel = nextEmpty(-1) }}>{t('bingoClearAll')}</button></span></div>
      <Board {rows} {cols} {cells} free={free && freeOk} {kind} editing selected={sel} onpick={(i) => i !== centre && (sel = i)} />
    </div>
  </div>
  <div class="fill card col">
    <div class="row">
      <span class="strong grow">{sel === null ? t(filled === total ? 'bingoAllFilled' : 'bingoPickSquareShort') : t('bingoSquareRC', { r: Math.floor(sel / cols) + 1, c: (sel % cols) + 1 })}</span>
      <IconButton icon="back" label={t('bingoPrevSquare')} size={18} onclick={() => step(-1)} /><IconButton icon="chevron" label={t('bingoNextSquare')} size={18} onclick={() => step(1)} />
    </div>
    {#if sel !== null && cells[sel]}<div class="row"><span class="grow small">{cells[sel]!.title}</span><button class="btn small soft" onclick={() => place(null)}>{t('bingoClearSquare')}</button></div>{/if}
    <Tabs value={how} options={kind === 'prompt' ? [{ id: 'text', label: t('bingoTabPrompt') }, { id: 'paste', label: t('bingoTabPastePrompts') }] : [{ id: 'catalog', label: t('bingoTabSearch') }, { id: 'text', label: t('bingoTabType') }, { id: 'paste', label: t('bingoTabPaste') }]} onpick={(h) => (how = h)} />
    {#if how === 'catalog' && kind === 'list'}<MediaPicker type={media === 'any' ? undefined : media} types library focus={false} onpick={(m) => place(cellFromCatalog(m as never))} />
    {:else if how === 'text'}
      <form class="row" onsubmit={(e) => { e.preventDefault(); if (text.trim()) place({ kind: 'text', title: text.trim() }) }}><input class="input" bind:value={text} maxlength={BINGO_CELL_MAX} placeholder={t(kind === 'prompt' ? 'bingoPromptPlaceholder' : 'bingoTextPlaceholder')} aria-label={t('bingoCustomText')} /><button class="btn primary" disabled={!text.trim() || sel === null}>{t('add')}</button></form>
    {:else}
      <p class="muted small">{t('bingoBulkHint')}</p><textarea class="input" rows="6" bind:value={bulk} placeholder={t('bingoBulkPlaceholder')} aria-label={t('bingoTabPaste')}></textarea>
      <button class="btn primary" disabled={!lines.length || filled === total} onclick={pour}>{t('bingoBulkAdd', { count: Math.min(lines.length, total - filled) })}</button>
    {/if}
  </div>
</Dialog>

<style>
  .two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 1.6rem; }
  .two > .col { gap: 0.9rem; }
  .warn { margin-bottom: 1rem; }
  .fill { margin-top: 1.4rem; gap: 0.8rem; }
  .stepper { gap: 0; border-radius: 999px; background: var(--fill); }
  .stepper input { width: 3.2rem; border: 0; outline: 0; background: none; color: inherit; font: inherit; font-weight: 600; text-align: center; appearance: textfield; }
  .stepper input::-webkit-inner-spin-button { display: none; }
  @media (max-width: 720px) { .two { grid-template-columns: minmax(0, 1fr); } }
</style>
