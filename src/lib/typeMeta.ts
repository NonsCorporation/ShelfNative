import type { IconName } from '@/ui/Icon.svelte'
import type { MediaType } from '@/types'

// Per-type identity used across the cards: an icon, a label key and an accent
// colour. Gives books, films and series a distinct, recognisable look instead of
// leaning on one generic poster treatment.
export const TYPE_META: Record<MediaType, { icon: IconName; labelKey: string; color: string }> = {
  book: { icon: 'book', labelKey: 'book', color: '#e0a458' },
  movie: { icon: 'film', labelKey: 'film', color: '#7c8cff' },
  series: { icon: 'tv', labelKey: 'series', color: '#4fd1c5' },
}
