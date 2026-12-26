<script lang="ts">
  import QRCode from 'qrcode'
  import { t } from '@/state/i18n.svelte'
  import { SITE_URL } from '@/lib/api'
  import { photoColor } from '@/lib/avatarColor'
  import { box, brand, canvas, cover, FONT, loadPicture, stars, write } from '@/lib/draw'
  import { userPath } from '@/lib/paths'
  import ShareDialog from '@/components/social/ShareDialog.svelte'

  // A profile as a picture, with a code that leads to it.
  let { name, handle, photo, color, counts, average, reviews, onClose }: { name: string; handle: string; photo?: string; color: string; counts: { book: number; movie: number; series: number }; average: number; reviews: number; onClose: () => void } = $props()
  const link = $derived(`${SITE_URL}${userPath(handle)}`)

  async function draw(on: Record<string, boolean>) {
    const [img, own] = await Promise.all([loadPicture(photo), photoColor(photo).catch(() => null)])
    const qr = document.createElement('canvas')
    await QRCode.toCanvas(qr, link, { margin: 1, width: 480, color: { dark: '#000000', light: '#ffffff' } })
    const tint = own ?? color
    const W = 400, H = on.code ? 640 : 400
    const [c, x] = canvas(W, H, 3)
    x.fillStyle = '#0b0b0c'
    x.fillRect(0, 0, W, H)
    const g = x.createLinearGradient(0, 0, 0, 260)
    g.addColorStop(0, tint)
    g.addColorStop(1, 'rgba(11,11,12,0)')
    x.globalAlpha = 0.75
    x.fillStyle = g
    x.fillRect(0, 0, W, 260)
    x.globalAlpha = 1
    x.textAlign = 'center'
    if (img) cover(x, img, W / 2 - 46, 44, 92, 92, 46)
    else {
      box(x, W / 2 - 46, 44, 92, 92, 46, 'rgba(255,255,255,0.16)')
      write(x, [name.trim()[0]?.toUpperCase() ?? '?'], W / 2, 64, 48, `700 42px ${FONT}`, '#fff')
    }
    const size = name.length > 22 ? 22 : 28
    write(x, [name], W / 2, 152, 36, `720 ${size}px ${FONT}`, '#fff')
    write(x, [`@${handle}`], W / 2, 190, 20, `450 15px ${FONT}`, 'rgba(255,255,255,0.65)')
    const nums = ([['books', counts.book], ['movies', counts.movie], ['seriesPlural', counts.series], ['reviewsTitle', reviews]] as const).filter(([, n]) => n > 0)
    nums.forEach(([k, n], i) => {
      const at = (W / (nums.length + 1)) * (i + 1)
      write(x, [String(n)], at, 232, 30, `720 25px ${FONT}`, '#fff')
      write(x, [t(k)], at, 264, 16, `450 12px ${FONT}`, 'rgba(255,255,255,0.6)')
    })
    if (average) stars(x, average * 2, W / 2 - 62, 294, 25, '#f5b53d', '#3f3f46')
    if (on.code) {
      box(x, W / 2 - 98, 344, 196, 196, 20, '#fff')
      x.imageSmoothingEnabled = false
      x.drawImage(qr, W / 2 - 88, 354, 176, 176)
    }
    x.textAlign = 'left'
    brand(x, W / 2 - 62, H - 56, 22, '#fff')
    return c
  }
</script>

<ShareDialog {draw} {link} name="{handle}-shelf" options={[{ id: 'code', label: t('qrCode'), on: true }]} {onClose} />
