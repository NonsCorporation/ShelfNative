import { libraryService } from '@/services/libraryService'
import type { MediaItem, ShelfStatus } from '@/types'
import { failed } from './app.svelte'
import { signedIn } from './auth.svelte'

// What is done with a book, film or series from anywhere in the app: each opens its dialog (see MediaDialogs.svelte)
// and calls `done` once something was saved.
type Kind = 'finish' | 'progress' | 'dnf' | 'details'
export const media = $state({ open: null as { kind: Kind; item: MediaItem; done?: (status?: ShelfStatus) => void } | null })

export const openMedia = (kind: Kind, item: MediaItem, done?: (status?: ShelfStatus) => void) => {
  if (signedIn('shelf')) media.open = { kind, item, done }
}

/** Put it on a shelf. Finishing and giving up ask about it first. */
export async function setStatus(item: MediaItem, status: ShelfStatus, done?: (s: ShelfStatus | undefined) => void) {
  if (!signedIn('shelf')) return
  if (status === 'done') return openMedia('finish', item, done)
  if (status === 'dnf') return openMedia('dnf', item, done)
  done?.(status)
  try {
    await libraryService.updateItem(item.id, { status })
  } catch (e) {
    done?.(item.status)
    failed(e)
  }
}
