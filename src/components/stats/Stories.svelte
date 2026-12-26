<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import { failed, toast } from '@/state/app.svelte'
  import { auth } from '@/state/auth.svelte'
  import { box, brand, canvas, cover, FONT, loadPicture, stars, toBlob, wrap, write, type Ctx } from '@/lib/draw'
  import { hashHue } from '@/lib/hashHue'
  import { saveFile } from '@/lib/native'
  import { fmtDuration, fmtInt, type Recap } from '@/lib/recap'
  import { TYPE_META } from '@/lib/typeMeta'
  import type { MediaItem } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'

  // The recap as cards to share, each the shape of a phone's screen.
  let { recap: r, label, photo, onClose }: { recap: Recap; label: string; photo?: string; onClose: () => void } = $props()
  const W = 360, H = 640, P = 26, INK = '#fff', MUTED = '#9aa0ad', V = '#8f90dc'
  type Card = { name: string; c: HTMLCanvasElement }
  let cards = $state.raw<Card[] | null>(null)
  let busy = $state(false)

  function blank(tint: string): [HTMLCanvasElement, Ctx] {
    const [c, x] = canvas(W, H, 3)
    x.fillStyle = '#0b0b12'
    x.fillRect(0, 0, W, H)
    const g = x.createRadialGradient(W / 2, -60, 0, W / 2, -60, 480)
    g.addColorStop(0, `${tint}66`)
    g.addColorStop(1, `${tint}00`)
    x.fillStyle = g
    x.fillRect(0, 0, W, H)
    brand(x, P, H - 46, 18, INK)
    x.font = `500 11px ${FONT}`
    x.textAlign = 'right'
    write(x, wrap(x, label, 170, 1), W - P, H - 42, 14, `500 11px ${FONT}`, MUTED)
    x.textAlign = 'left'
    return [c, x]
  }
  const head = (x: Ctx, s: string) => write(x, [s], P, P + 2, 28, `720 21px ${FONT}`, INK)
  const one = (x: Ctx, s: string | undefined, left: number, top: number, w: number, font: string, fill: string) => {
    x.font = font
    write(x, wrap(x, s ?? '', w, 1), left, top, 20, font, fill)
  }
  function art(x: Ctx, i: MediaItem, img: HTMLImageElement | null | undefined, left: number, top: number, w: number, h: number) {
    if (img) return cover(x, img, left, top, w, h, 6)
    box(x, left, top, w, h, 6, `hsl(${hashHue(`${i.title}${i.author ?? ''}`)} 30% 26%)`)
    const size = Math.max(7, w * 0.15), font = `700 ${size}px ${FONT}`
    x.font = font
    write(x, wrap(x, i.title, w - 8, 4), left + 4, top + 6, size * 1.2, font, INK)
  }
  const round = (x: Ctx, img: HTMLImageElement | null, name: string, left: number, top: number, size: number) => {
    if (img) return cover(x, img, left, top, size, size, size / 2)
    box(x, left, top, size, size, size / 2, '#34343f')
    x.textAlign = 'center'
    write(x, [name.trim()[0]?.toUpperCase() ?? '?'], left + size / 2, top + size * 0.24, size * 0.5, `700 ${size * 0.42}px ${FONT}`, INK)
    x.textAlign = 'left'
  }

  async function make(): Promise<Card[]> {
    const me = auth.user
    const urls = [...new Set(r.items.map((i) => i.coverUrl).filter((u): u is string => !!u))]
    const [mine, them, ...covers] = await Promise.all([loadPicture(me?.avatar_url), loadPicture(photo), ...urls.map((u) => loadPicture(u))])
    const pic = new Map(urls.map((u, i) => [u, covers[i]]))
    const out: Card[] = []
    {
      const [c, x] = blank('#7c8cff')
      write(x, [label.toUpperCase()], P, 84, 18, `600 12px ${FONT}`, MUTED)
      const name = me?.name || me?.username || ''
      round(x, mine, name, P, 112, 40)
      one(x, t('recapForName', { name }), P + 52, 111, W - 2 * P - 52, `720 19px ${FONT}`, INK)
      one(x, `@${me?.username}`, P + 52, 134, 200, `450 13px ${FONT}`, MUTED)
      write(x, [String(r.counts.total)], P - 3, 176, 80, `800 76px ${FONT}`, INK)
      write(x, [t('recapFinishedTotal')], P, 258, 20, `450 16px ${FONT}`, MUTED)
      const rows = [[r.counts.books, t('books'), TYPE_META.book.color], [r.counts.movies, t('movies'), TYPE_META.movie.color], [r.counts.series, t('seriesPlural'), TYPE_META.series.color], [r.pages && fmtInt(r.pages, i18n.language), t('statsPages'), '#e07fa5'], [r.minutes && fmtDuration(r.minutes), t('recapTimeSpent'), '#4fd1c5']] as const
      let y = 312
      for (const [n, what, color] of rows.filter((q) => q[0])) {
        box(x, P, y + 4, 5, 30, 3, color)
        const font = `760 28px ${FONT}`
        write(x, [String(n)], P + 18, y, 36, font, INK)
        x.font = font
        write(x, [what], P + 28 + x.measureText(String(n)).width, y + 12, 18, `450 14px ${FONT}`, MUTED)
        y += 50
      }
      out.push({ name: 'recap', c })
    }
    if (r.authors.length) {
      const [c, x] = blank('#e0a458')
      head(x, t('recapMostReadAuthor'))
      const top = r.authors[0]
      round(x, them, top.name, W / 2 - 62, 92, 124)
      x.textAlign = 'center'
      x.font = `760 27px ${FONT}`
      const lines = wrap(x, top.name, W - 2 * P, 2)
      const y = write(x, lines, W / 2, 236, 33, `760 27px ${FONT}`, INK)
      write(x, [t('recapAuthorCount', { n: top.count })], W / 2, y + 4, 20, `450 15px ${FONT}`, MUTED)
      x.textAlign = 'left'
      r.authors.slice(1, 6).forEach((a, k) => {
        const top = y + 62 + k * 38
        one(x, a.name, P, top, W - 2 * P - 40, `560 15px ${FONT}`, INK)
        x.textAlign = 'right'
        write(x, [String(a.count)], W - P, top, 20, `450 15px ${FONT}`, MUTED)
        x.textAlign = 'left'
        box(x, P, top + 28, W - 2 * P, 1, 0, '#24242e')
      })
      out.push({ name: 'author', c })
    }
    if (r.topRated.length) {
      const [c, x] = blank('#f5a623')
      head(x, t('recapTopRated'))
      r.topRated.forEach((i, k) => {
        const y = 80 + k * 98
        art(x, i, pic.get(i.coverUrl ?? ''), P, y, 56, 84)
        x.font = `680 16px ${FONT}`
        const end = write(x, wrap(x, i.title, W - 2 * P - 72, 2), P + 72, y + 4, 20, `680 16px ${FONT}`, INK)
        one(x, i.author, P + 72, end + 2, W - 2 * P - 72, `450 13px ${FONT}`, MUTED)
        stars(x, i.rating ?? 0, P + 72, end + 25, 16, '#f5b53d', '#3a3a45')
      })
      out.push({ name: 'top', c })
    }
    if (r.ratedCount) {
      const [c, x] = blank('#c2557a')
      head(x, t('statsRatings'))
      write(x, [r.avgRating.toFixed(2)], P, 80, 60, `800 54px ${FONT}`, INK)
      stars(x, r.avgRating * 2, P, 150, 24, '#f5b53d', '#3a3a45')
      const max = Math.max(...r.ratingCounts), w = (W - 2 * P) / 10, low = 440, high = 210
      for (let n = 1; n <= 10; n++) {
        const v = r.ratingCounts[n], h = Math.max(4, (v / max) * high), left = P + (n - 1) * w
        box(x, left + 3, low - h, w - 6, h, 6, v ? (v === max ? '#e07fa5' : '#8a4a63') : '#26262f')
        x.textAlign = 'center'
        if (v) write(x, [String(v)], left + w / 2, low - h - 20, 16, `650 12px ${FONT}`, INK)
        if (n % 2 === 0) write(x, [String(n / 2)], left + w / 2, low + 8, 16, `500 12px ${FONT}`, MUTED)
        x.textAlign = 'left'
      }
      if (r.reviewCount) write(x, [`${t('recapReviewsWritten')} ${r.reviewCount}`], P, 500, 20, `500 15px ${FONT}`, INK)
      out.push({ name: 'ratings', c })
    }
    const pages = Math.ceil(r.items.length / 12)
    for (let p = 0; p < pages; p++) {
      const [c, x] = blank('#4fd1c5')
      head(x, t('recapEverything') + (pages > 1 ? `  ${p + 1}/${pages}` : ''))
      r.items.slice(p * 12, p * 12 + 12).forEach((i, k) => {
        const w = 68, left = P + (k % 4) * (w + 12), y = 76 + Math.floor(k / 4) * 156
        art(x, i, pic.get(i.coverUrl ?? ''), left, y, w, 102)
        x.textAlign = 'center'
        write(x, [i.rating ? `★ ${(i.rating / 2).toFixed(1)}` : '—'], left + w / 2, y + 108, 14, `650 11px ${FONT}`, i.rating ? V : MUTED)
        write(x, [new Date(i.finishedAt!).toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' })], left + w / 2, y + 122, 13, `450 9px ${FONT}`, MUTED)
        x.textAlign = 'left'
      })
      out.push({ name: `all-${p + 1}`, c })
    }
    return out
  }
  $effect(() => void make().then((c) => (cards = c), (e) => (failed(e), onClose())))
  const show = (c: HTMLCanvasElement) => (node: HTMLElement) => node.replaceChildren(c)
  const slug = $derived(label.replace(/[^\p{L}\p{N} -]/gu, '').trim().replace(/\s+/g, '-').toLowerCase() || 'recap')
  async function save(list: Card[]) {
    busy = true
    try {
      let any = false
      for (const x of list) {
        if (!(await saveFile(`${slug}-${x.name}.png`, await toBlob(x.c)))) break
        any = true
      }
      if (any) toast(t('saved'))
    } catch (e) {
      failed(e)
    }
    busy = false
  }
</script>

{#snippet tools()}{#if cards}<button class="btn primary" disabled={busy} onclick={() => save(cards!)}><Icon name="download" size={16} />{t(busy ? 'recapSaving' : 'recapSaveAll')}</button>{/if}{/snippet}
<Dialog title="{t('recapTitle')} · {label}" {onClose} {tools} width={1160}>
  {#if !cards}<Skeleton count={3} />
  {:else}<div class="cards">{#each cards as c (c.name)}<div class="one"><div {@attach show(c.c)}></div><span><IconButton icon="download" label={t('recapSaveCard')} onclick={() => busy || save([c])} /></span></div>{/each}</div>{/if}
</Dialog>

<style>
  .cards { display: flex; gap: 1rem; overflow-x: auto; scroll-snap-type: x mandatory; padding-bottom: 0.6rem; }
  .one { position: relative; flex-shrink: 0; width: min(290px, 78vw); scroll-snap-align: center; }
  .one :global(canvas) { display: block; width: 100%; height: auto; border-radius: 20px; }
  .one span { position: absolute; right: 0.5rem; top: 0.5rem; border-radius: 50%; color: #fff; background: rgb(255 255 255 / 0.16); }
</style>
