<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { centerIndex, completedLines, doneCount, type Bingo, type BingoCell } from '@/lib/bingo.svelte'
  import { coverColor } from '@/lib/coverColor'
  import { box, brand, canvas, cover, FONT, loadPicture, wrap, write } from '@/lib/draw'
  import { hashHue } from '@/lib/hashHue'
  import { picture } from '@/lib/native'
  import ShareDialog from '@/components/social/ShareDialog.svelte'

  // A bingo board as a picture, glowing in the colours of its covers.
  let { board: b, mask, answers, link, onClose }: { board: Pick<Bingo, 'kind' | 'rows' | 'cols' | 'freeCenter' | 'cells' | 'title'>; mask: boolean[]; answers?: (BingoCell | null)[] | null; link: string; onClose: () => void } = $props()

  let pictures: Promise<Map<string, HTMLImageElement>> | undefined
  const art = (i: number) => (b.kind === 'prompt' ? answers?.[i] : b.cells[i])
  const load = () =>
    (pictures ??= (async () => {
      const urls = b.rows * b.cols > 400 ? [] : [...new Set(Array.from({ length: b.rows * b.cols }, (_, i) => art(i)?.coverUrl).filter((u): u is string => !!u))]
      const got = await Promise.all(urls.map(async (u) => [u, await loadPicture(u)] as const))
      return new Map(got.filter((g): g is readonly [string, HTMLImageElement] => !!g[1]))
    })())

  async function draw(on: Record<string, boolean>) {
    const pics = await load()
    const W = 540, P = 22, gap = Math.max(b.rows, b.cols) <= 10 ? 7 : Math.max(b.rows, b.cols) <= 50 ? 1.5 : 0
    const w = (W - 2 * P - (b.cols - 1) * gap) / b.cols
    const h = b.rows * b.cols > 400 ? w : w * 1.4
    const named = b.kind === 'prompt' && w > 56
    const cap = named ? 30 : 0
    const probe = canvas(1, 1)[1]
    probe.font = `720 25px ${FONT}`
    const name = wrap(probe, b.title, W - 2 * P, 2)
    const top = P + name.length * 31 + (on.progress ? 32 : 10)
    const H = top + b.rows * (h + cap) + (b.rows - 1) * gap + P + (on.brand ? 42 : 0)
    const [c, x] = canvas(W, H)
    x.fillStyle = '#0a0a0c'
    x.fillRect(0, 0, W, H)
    const glow = (await Promise.all([...pics.keys()].slice(0, 5).map((u) => coverColor(picture(u)!)))).filter((v): v is string => !!v)
    ;(glow.length ? glow : ['#6768ab']).forEach((col, i) => {
      const gx = W * [0.1, 0.9, 0.5, 0.15, 0.85][i], gy = H * [0.08, 0.35, 0.6, 0.9, 0.95][i]
      const g = x.createRadialGradient(gx, gy, 0, gx, gy, W * 0.75)
      g.addColorStop(0, `${col}77`)
      g.addColorStop(1, `${col}00`)
      x.fillStyle = g
      x.fillRect(0, 0, W, H)
    })
    const y0 = write(x, name, P, P - 3, 31, `720 25px ${FONT}`, '#fff')
    const total = b.rows * b.cols
    const won = completedLines(mask, b.rows, b.cols)
    if (on.progress) write(x, [t(b.kind === 'prompt' ? 'bingoFilledCount' : 'bingoProgress', { count: doneCount(mask), total }) + (won.length ? ` · ${t('bingoLines', { count: won.length })}` : '')], P, y0, 20, `450 14px ${FONT}`, '#b9b9c4')
    const win = new Set(won.flat())
    const centre = b.freeCenter ? centerIndex(b.rows, b.cols) : null
    const r = w > 40 ? 9 : w > 14 ? 3 : 0
    for (let i = 0; i < total; i++) {
      const left = P + (i % b.cols) * (w + gap), y = top + Math.floor(i / b.cols) * (h + cap + gap)
      const a = art(i), img = a?.coverUrl ? pics.get(a.coverUrl) : undefined
      const done = on.progress && mask[i]
      if (i === centre) {
        box(x, left, y, w, h, r, 'rgba(245,181,61,0.22)')
        write(x, ['★'], left + w / 2 - w * 0.17, y + h / 2 - w * 0.24, w * 0.45, `400 ${w * 0.4}px ${FONT}`, '#f5b53d')
      } else {
        if (img) cover(x, img, left, y, w, h, r)
        else box(x, left, y, w, h, r, a ? `hsl(${hashHue(a.title)} 45% 32%)` : 'rgba(255,255,255,0.09)')
        const words = img ? '' : (b.kind === 'prompt' ? (a?.title ?? b.cells[i]?.title) : b.cells[i]?.title) ?? ''
        if (words && w > 34) {
          const f = Math.max(7, Math.min(13, w * 0.14))
          x.font = `600 ${f}px ${FONT}`
          write(x, wrap(x, words, w - 10, Math.floor((h - 8) / (f * 1.2))), left + 5, y + 5, f * 1.2, `600 ${f}px ${FONT}`, '#fff')
        }
        if (done && b.kind === 'list') {
          box(x, left, y, w, h, r, 'rgba(34,150,100,0.6)')
          if (w > 14) write(x, ['✓'], left + w * 0.28, y + h / 2 - w * 0.33, w * 0.6, `700 ${w * 0.55}px ${FONT}`, '#fff')
        }
        if (named && b.cells[i]) {
          x.font = `450 9.5px ${FONT}`
          write(x, wrap(x, b.cells[i]!.title, w - 2, 2), left + 1, y + h + 4, 11.5, `450 9.5px ${FONT}`, '#c4c4cd')
        }
      }
      if (on.progress && win.has(i) && w > 14) {
        x.strokeStyle = '#f5b53d'
        x.lineWidth = 2
        x.beginPath()
        x.roundRect(left - 1, y - 1, w + 2, h + 2, r + 1)
        x.stroke()
      }
    }
    if (on.brand) brand(x, P, H - P - 24, 22, '#fff')
    return c
  }
</script>

<ShareDialog {draw} {onClose} name={b.title} {link} options={[{ id: 'progress', label: t('myProgress'), on: true }, { id: 'brand', label: t('showBranding'), on: true }]} />
