import { libraryService } from '@/services/libraryService'
import type { MediaItem, ShelfStatus } from '@/types'
import { app } from './app.svelte'
import { auth } from './auth.svelte'

// Your own library, for the screens that show other things and say which of them you have.
export const mine = $state({ items: [] as MediaItem[], ready: false })
let got = ''
const byId = $derived(new Map(mine.items.flatMap((i) => [[i.id, i], [i.uuid ?? i.id, i]])))
export const own = (id: string | number): MediaItem | undefined => byId.get(String(id))

/** Asks for it, unless what is here is still right. */
export async function loadMine() {
  const now = `${auth.user?.id ?? 0}:${app.shelfVersion}`
  if (now === got) return
  got = now
  try {
    mine.items = auth.user ? await libraryService.getItems() : []
    mine.ready = true
  } catch {
    got = ''
  }
}

/** Something was put on a shelf, moved, or taken off. */
export function noteStatus(item: MediaItem, status?: ShelfStatus) {
  const had = own(item.id)
  if (!status) mine.items = mine.items.filter((i) => i.id !== item.id)
  else if (had) had.status = status
  else mine.items.push({ ...item, status, dateAdded: new Date().toISOString() })
}
