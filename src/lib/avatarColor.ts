import { coverColor, dominantFromRGBA } from './coverColor'
import { hashHue } from './hashHue'
import { picture } from './native'
import { bannerCss, defaultBannerColor } from './bannerColor'

const COLORS = [[103, 104, 171], [8, 8, 8], [74, 144, 164], [255, 123, 0], [57, 255, 156], [232, 240, 243]]

/** The colour of someone's drawn picture (ui/Avatar's background). */
function drawn(seed: string): string | null {
  let h = 0
  for (const c of seed) h = ((h << 5) - h + c.charCodeAt(0)) | 0
  const n = Math.abs(h)
  return [0, 1, 2, 3].map((i) => dominantFromRGBA([...COLORS[(n + i) % COLORS.length], 255])).find((c) => c) ?? null
}

/** A banner's colour until the photo is read, and when it cannot be. */
export const bannerColor = (chosen: string | null | undefined, photo: string | null | undefined, id: number) =>
  bannerCss(chosen) ?? (photo ? null : drawn(`user-${id}`)) ?? defaultBannerColor(hashHue(`user-${id}`))
export const photoColor = (photo?: string | null) => (photo ? coverColor(picture(photo)!) : Promise.resolve(null))
