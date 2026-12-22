import { LOGO_BOX, LOGO_SMALL } from '@/lib/logo'
import { picture } from '@/lib/native'

// Drawing the pictures that are shared: cards with a cover, some words, the name of the site.
export type Ctx = CanvasRenderingContext2D
export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

/** A picture that can be drawn, or null. */
export async function loadPicture(url?: string | null): Promise<HTMLImageElement | null> {
  const src = picture(url)
  if (!src) return null
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = src
  return img.decode().then(() => img, () => null)
}

export function canvas(w: number, h: number, scale = 2): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas')
  c.width = w * scale
  c.height = h * scale
  const x = c.getContext('2d')!
  x.scale(scale, scale)
  x.textBaseline = 'alphabetic'
  return [c, x]
}

export function box(x: Ctx, left: number, top: number, w: number, h: number, r: number, fill?: string | CanvasGradient) {
  x.beginPath()
  x.roundRect(left, top, w, h, r)
  if (fill) {
    x.fillStyle = fill
    x.fill()
  }
}

/** A picture filling a rounded box, cut to its shape. */
export function cover(x: Ctx, img: HTMLImageElement, left: number, top: number, w: number, h: number, r: number) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight)
  const [iw, ih] = [img.naturalWidth * s, img.naturalHeight * s]
  x.save()
  box(x, left, top, w, h, r)
  x.clip()
  x.drawImage(img, left + (w - iw) / 2, top + (h - ih) / 2, iw, ih)
  x.restore()
}

/** The lines `text` takes in `width`, at most `max` of them, the last ending in "…" when there is more. */
export function wrap(x: Ctx, text: string, width: number, max: number): string[] {
  const out: string[] = []
  let line = ''
  const words = text.trim().split(/\s+/)
  while (words.length) {
    const next = line ? `${line} ${words[0]}` : words[0]
    if (x.measureText(next).width <= width || !line) {
      line = next
      words.shift()
      // A single word wider than the line.
      while (x.measureText(line).width > width && line.length > 1) line = `${line.slice(0, -2)}…`
      continue
    }
    if (out.length === max - 1) break
    out.push(line)
    line = ''
  }
  if (words.length) {
    while (line && x.measureText(`${line}…`).width > width) line = line.slice(0, -1)
    line = `${line.trimEnd()}…`
  }
  return line ? [...out, line] : out
}

/** Writes lines and returns where the next would start. */
export function write(x: Ctx, lines: string[], left: number, top: number, lineHeight: number, font: string, fill: string) {
  x.font = font
  x.fillStyle = fill
  lines.forEach((l, i) => x.fillText(l, left, top + lineHeight * (i + 0.78)))
  return top + lines.length * lineHeight
}

const STAR = new Path2D('M12 3.2l2.7 5.5 6 .9-4.4 4.2 1 6-5.300-2.800-5.300 2.800 1-6-4.400-4.200 6-.9z')
/** Five stars for a score out of 10. */
export function stars(x: Ctx, value: number, left: number, top: number, size: number, on: string, off: string) {
  for (let i = 0; i < 5; i++) {
    x.save()
    x.translate(left + i * size * 1.08, top)
    x.scale(size / 24, size / 24)
    x.fillStyle = off
    x.fill(STAR)
    const part = Math.min(2, Math.max(0, value - i * 2)) / 2
    if (part) {
      x.beginPath()
      x.rect(0, 0, 24 * part, 24)
      x.clip()
      x.fillStyle = on
      x.fill(STAR)
    }
    x.restore()
  }
}

const MARK = new Path2D(LOGO_SMALL)
/** The logo and the site's name. */
export function brand(x: Ctx, left: number, top: number, size: number, fill: string, name = true) {
  x.save()
  x.translate(left, top)
  x.scale(size / LOGO_BOX[2], size / LOGO_BOX[2])
  x.translate(-LOGO_BOX[0], -LOGO_BOX[1])
  x.fillStyle = fill
  x.fill(MARK)
  x.restore()
  if (name) write(x, ['someshelf.com'], left + size * 1.35, top + size * 0.5 - size * 0.42, size * 0.84, `500 ${size * 0.62}px ${FONT}`, fill)
}

export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('No picture'))), 'image/png'))
