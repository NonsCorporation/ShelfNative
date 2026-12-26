<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { cropToBlob } from '@/lib/cropImage'
  import Dialog from '@/ui/Dialog.svelte'

  // The part of a photo people will see: drag it under the circle, pinch, scroll or slide to zoom.
  let { src, onpick, onClose }: { src: string; onpick: (b: Blob) => void; onClose: () => void } = $props()
  const SIZE = 280
  let img = $state<{ w: number; h: number } | null>(null)
  let zoom = $state(1)
  let at = $state({ x: 0, y: 0 })
  let busy = $state(false)
  let bad = $state(false)
  const fit = $derived(img ? SIZE / Math.min(img.w, img.h) : 1)
  const scale = $derived(fit * zoom)
  const clamp = (x: number, y: number, z = zoom) => {
    const mx = Math.max(0, (img!.w * fit * z - SIZE) / 2), my = Math.max(0, (img!.h * fit * z - SIZE) / 2)
    return { x: Math.min(mx, Math.max(-mx, x)), y: Math.min(my, Math.max(-my, y)) }
  }
  function setZoom(z: number) {
    if (!img) return
    const next = Math.min(4, Math.max(1, z))
    at = clamp((at.x * next) / zoom, (at.y * next) / zoom, next)
    zoom = next
  }
  const fingers = new Map<number, { x: number; y: number }>()
  const apart = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
  function down(e: PointerEvent) {
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  function move(e: PointerEvent) {
    const was = fingers.get(e.pointerId)
    if (!was || !img) return
    const before = fingers.size === 2 ? apart() : 0
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (before) setZoom((zoom * apart()) / before)
    else at = clamp(at.x + e.clientX - was.x, at.y + e.clientY - was.y)
  }
  const up = (e: PointerEvent) => fingers.delete(e.pointerId)
  function key(e: KeyboardEvent) {
    const d = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key]
    if (!d || !img) return
    e.preventDefault()
    at = clamp(at.x + d[0], at.y + d[1])
  }
  async function apply() {
    if (!img) return
    busy = true
    bad = false
    const side = SIZE / scale
    try {
      onpick(await cropToBlob(src, { x: img.w / 2 - at.x / scale - side / 2, y: img.h / 2 - at.y / scale - side / 2, width: side, height: side }, 256))
    } catch {
      bad = true
      busy = false
    }
  }
</script>

<Dialog title={t('cropTitle')} {onClose} width={400} action={{ label: t('cropApply'), run: apply, disabled: !img || busy }}>
  <div class="col">
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <div class="stage" role="application" aria-label={t('cropHint')} tabindex="0" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onkeydown={key} onwheel={(e) => (e.preventDefault(), setZoom(zoom * (e.deltaY < 0 ? 1.06 : 0.94)))}>
      <img {src} alt="" draggable="false" onload={(e) => { const i = e.currentTarget as HTMLImageElement; img = { w: i.naturalWidth, h: i.naturalHeight } }} onerror={() => (bad = true)} style:width={img ? `${img.w * scale}px` : undefined} style:height={img ? `${img.h * scale}px` : undefined} style:translate="calc(-50% + {at.x}px) calc(-50% + {at.y}px)" />
      <i></i>
    </div>
    <label class="field"><span>{t('cropZoom')}</span><input type="range" min="1" max="4" step="0.01" value={zoom} oninput={(e) => setZoom(Number(e.currentTarget.value))} /></label>
    <p class="small" class:muted={!bad} class:bad>{t(bad ? 'cropFailed' : 'cropHint')}</p>
  </div>
</Dialog>

<style>
  .col { gap: 1rem; }
  .stage { position: relative; height: 320px; border-radius: 18px; overflow: hidden; background: #111; touch-action: none; cursor: grab; }
  .stage:active { cursor: grabbing; }
  img { position: absolute; left: 50%; top: 50%; max-width: none; pointer-events: none; }
  i { position: absolute; left: 50%; top: 50%; width: 280px; height: 280px; translate: -50% -50%; border-radius: 50%; box-shadow: 0 0 0 999px rgb(0 0 0 / 0.55), 0 0 0 2px #fff inset; pointer-events: none; }
</style>
