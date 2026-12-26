<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { centerIndex, type BingoCell, type BingoKind } from '@/lib/bingo.svelte'
  import { hashHue } from '@/lib/hashHue'
  import { picture } from '@/lib/native'
  import Icon from '@/ui/Icon.svelte'

  // A bingo board: books and films to tick, or prompts to answer. `mini` for a card: covers and ticks only.
  let { rows, cols, cells, free, kind = 'list', mask, answers, mini = false, editing = false, selected, onpick }: {
    rows: number; cols: number; cells: (BingoCell | null)[]; free: boolean; kind?: BingoKind
    /** Squares that are done, the free centre among them. */
    mask?: boolean[]
    answers?: (BingoCell | null)[] | null
    mini?: boolean; editing?: boolean; selected?: number | null; onpick?: (i: number) => void
  } = $props()
  const prompt = $derived(kind === 'prompt' && !editing)
  const dense = $derived(mini || cols > 12 || rows > 12)
  const centre = $derived(free ? centerIndex(rows, cols) : null)
  // A board too large to look at square by square: a picture of it.
  const huge = $derived(rows * cols > (mini ? 144 : 2500))
  const tile = (c: BingoCell) => `linear-gradient(135deg, hsl(${hashHue(c.title ?? '')} 52% 40%), hsl(${(hashHue(c.title ?? '') + 32) % 360} 55% 27%))`
  const mosaic = (el: HTMLCanvasElement) => {
    const s = Math.max(2, Math.floor(480 / Math.max(rows, cols)))
    el.width = cols * s
    el.height = rows * s
    const x = el.getContext('2d')
    if (!x) return
    const css = getComputedStyle(el)
    for (let i = 0; i < rows * cols; i++) {
      const c = prompt ? answers?.[i] : cells[i]
      x.globalAlpha = mask?.[i] ? 1 : c ? 0.35 : 0.1
      x.fillStyle = mask?.[i] ? css.getPropertyValue('--accent') : c ? `hsl(${hashHue(c.title ?? '')} 50% 45%)` : css.getPropertyValue('--muted')
      x.fillRect((i % cols) * s, Math.floor(i / cols) * s, s - 1, s - 1)
    }
  }
  const pick = (e: MouseEvent) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-i]')
    if (el) onpick?.(Number(el.dataset.i))
  }
</script>

{#if huge}<canvas {@attach mosaic} style:aspect-ratio="{cols} / {rows}"></canvas>
{:else}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="board" class:dense class:mini style:grid-template-columns="repeat({cols}, minmax(0, 1fr))" style:--gap={dense ? (cols > 40 ? '0px' : '2px') : '0.45rem'} onclick={onpick && pick}>
    {#each { length: rows * cols } as _, i (i)}
      {@const cell = cells[i]}
      {@const art = prompt ? answers?.[i] : cell?.kind === 'media' ? cell : null}
      {@const words = i === centre ? t('bingoFree') : (cell?.title ?? '')}
      <svelte:element this={onpick && !dense ? 'button' : 'div'} data-i={i} class="sq" class:done={mask?.[i]} class:free={i === centre} class:sel={selected === i} title={dense ? words : undefined} aria-label={words || t('bingoEmptySquare')} role={onpick && !dense ? undefined : 'img'}>
        {#if i === centre}<Icon name="star" size={dense ? 9 : 22} filled />
        {:else}
          {#if art?.coverUrl}<img src={picture(art.coverUrl)} alt="" loading="lazy" />{:else if art}<i class="tile" style:background={tile(art)}></i>{/if}
          {#if !dense}
            {#if art && (prompt || !art.coverUrl)}<span class="shade"></span>{/if}
            {#if prompt || !art?.coverUrl}<span class="words" class:over={!!art}>{words}{#if art && prompt}<b class="clamp2">{art.title}</b>{/if}</span>{/if}
            {#if (prompt && !art && onpick) || (editing && !cell)}<span class="plus"><Icon name="plus" size={15} /></span>{/if}
          {/if}
          {#if mask?.[i] && !prompt}<span class="tick">{#if !dense || mini}<Icon name="check" size={dense ? 9 : 24} />{/if}</span>{/if}
        {/if}
      </svelte:element>
    {/each}
  </div>
{/if}

<style>
  canvas { display: block; width: 100%; border-radius: 6px; image-rendering: pixelated; }
  .board { display: grid; gap: var(--gap); width: 100%; container-type: inline-size; }
  .sq { position: relative; display: grid; place-items: center; aspect-ratio: 2 / 3; padding: 0; overflow: hidden; border-radius: 9px; background: var(--fill); color: var(--muted); text-align: center; }
  .dense .sq { border-radius: 3px; }
  .sq > img, .tile, .shade, .tick { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .shade { background: rgb(0 0 0 / 0.5); }
  .words { position: relative; padding: 0.3rem; max-height: 100%; overflow: hidden; font-size: clamp(0.56rem, 2cqw, 0.82rem); line-height: 1.2; font-weight: 600; color: var(--fg); overflow-wrap: anywhere; }
  .words b { display: -webkit-box; margin-top: 0.35rem; font-weight: 450; opacity: 0.85; }
  .over { color: #fff; }
  .plus { position: absolute; bottom: 5px; }
  .tick { display: grid; place-items: center; color: #fff; background: color-mix(in srgb, var(--done) 62%, transparent); }
  .free { color: var(--gold); background: color-mix(in srgb, var(--gold) 18%, transparent); }
  .sel { outline: 3px solid var(--accent); outline-offset: 1px; }
  button.sq:hover { filter: brightness(1.08); }
</style>
