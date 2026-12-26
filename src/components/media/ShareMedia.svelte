<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { SITE_URL } from '@/lib/api'
  import { coverColor } from '@/lib/coverColor'
  import { box, brand, canvas, cover, FONT, loadPicture, stars, wrap, write } from '@/lib/draw'
  import { showDate } from '@/lib/dates'
  import { picture } from '@/lib/native'
  import { mediaPath } from '@/lib/paths'
  import { reviewToPlainText } from '@/lib/reviewText'
  import { libraryService } from '@/services/libraryService'
  import type { MediaItem } from '@/types'
  import ShareDialog from '@/components/social/ShareDialog.svelte'

  // `page`: how far, when it is someone else's: yours is looked up.
  let { item, page, onClose }: { item: MediaItem; page?: number; onClose: () => void } = $props()

  const SAYS = { wishlist: ['shareWantToRead', 'shareWantToWatch'], active: ['shareReading', 'shareWatching'], done: ['shareFinishedBook', 'shareFinishedFilm'], dnf: ['shareDnf', 'shareDnf'] } as const
  async function draw(on: Record<string, boolean>) {
    const book = item.type === 'book'
    const [img, color, at] = await Promise.all([
      loadPicture(item.coverUrl),
      item.coverUrl ? coverColor(picture(item.coverUrl)!) : null,
      page ?? (book && item.status === 'active' ? libraryService.getProgress(item.id).then((p) => p[0]?.page ?? 0, () => 0) : 0),
    ])
    const W = 480, P = 24, L = P + 128 + 20, w = W - L - P
    const plan = (x: CanvasRenderingContext2D) => {
      x.font = `700 23px ${FONT}`
      const title = wrap(x, item.title, w, 4)
      x.font = `italic 400 13px ${FONT}`
      return { title, said: item.review ? wrap(x, `“${reviewToPlainText(item.review)}”`, w, 5) : [] }
    }
    const { title, said } = plan(canvas(1, 1)[1])
    const pct = at && item.pages ? Math.min(100, Math.round((at / item.pages) * 100)) : 0
    const dates = on.dates && item.status === 'done' && item.finishedAt ? [item.type !== 'movie' && showDate(item.startedAt), showDate(item.finishedAt)].filter(Boolean).join(' → ') : ''
    const top = P + (on.brand ? 40 : 0)
    const body = title.length * 28 + 24 + (item.rating ? 40 : 0) + (item.status ? 40 : 0) + (pct ? 40 : 0) + said.length * 19 + (said.length ? 10 : 0) + (dates ? 28 : 0)
    const H = top + Math.max(192, body) + P
    const [c, x] = canvas(W, H)
    x.fillStyle = '#0b0b0c'
    x.fillRect(0, 0, W, H)
    const tint = (on.colour && color) || '#6768ab'
    if (on.colour && color) {
      const g = x.createLinearGradient(W, 0, W * 0.3, H)
      g.addColorStop(0, `${color}88`)
      g.addColorStop(1, `${color}00`)
      x.fillStyle = g
      x.fillRect(0, 0, W, H)
    }
    if (on.brand) brand(x, P, P - 2, 22, '#fff')
    if (img) cover(x, img, P, top, 128, 192, 9)
    else box(x, P, top, 128, 192, 9, '#27272a')
    let y = write(x, title, L, top - 2, 28, `700 23px ${FONT}`, '#fff')
    y = write(x, [[item.author || item.director, item.year].filter(Boolean).join(' · ')], L, y + 2, 22, `400 14px ${FONT}`, '#b4b4bb')
    if (item.rating) {
      stars(x, item.rating, L - 2, y + 9, 25, '#f5b53d', '#3f3f46')
      y += 40
    }
    if (item.status) {
      const word = t(SAYS[item.status][book ? 0 : 1])
      x.font = `600 12px ${FONT}`
      box(x, L, y + 11, x.measureText(word).width + 24, 25, 13, 'rgba(255,255,255,0.14)')
      write(x, [word], L + 12, y + 14, 18, `600 12px ${FONT}`, '#fff')
      y += 40
    }
    if (pct) {
      write(x, [t('pageShort', { n: at, total: item.pages! }) + ` · ${pct}%`], L, y + 8, 18, `400 12px ${FONT}`, '#b4b4bb')
      box(x, L, y + 30, w, 6, 3, '#2a2a2e')
      box(x, L, y + 30, Math.max(6, (w * pct) / 100), 6, 3, tint)
      y += 40
    }
    if (said.length) y = write(x, said, L, y + 10, 19, `italic 400 13px ${FONT}`, '#d0d0d6')
    if (dates) write(x, [dates], L, y + 9, 18, `400 12px ${FONT}`, '#8f8f98')
    return c
  }
</script>

<ShareDialog {draw} {onClose} name={item.title} link="{SITE_URL}{mediaPath(item)}" options={[
  { id: 'brand', label: t('showBranding'), on: true },
  { id: 'colour', label: t('showColour'), on: true },
  ...(item.status === 'done' && item.finishedAt ? [{ id: 'dates', label: t('showDates'), on: true }] : []),
]} />
