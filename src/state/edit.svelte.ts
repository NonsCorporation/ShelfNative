import { suggestionService, type ActionType } from '@/services/suggestionService'
import { isLibrarian } from '@/services/librarianService'
import { auth } from './auth.svelte'
import { failed } from './app.svelte'

// Changing the catalogue. A librarian's change is made at once; anyone else's is sent to the librarians, with a word
// about it if they like (SuggestNote.svelte asks).
export const edit = $state<{ note: ((note: string | null) => void) | null }>({ note: null })
export const librarian = () => isLibrarian(auth.user?.role)

/** 'done': the change is made. 'sent': it waits for a librarian. False: neither. */
export async function change(run: () => Promise<unknown>, action: ActionType, target: string, payload: unknown): Promise<'done' | 'sent' | false> {
  try {
    if (librarian()) {
      await run()
      return 'done'
    }
    const note = await new Promise<string | null>((done) => (edit.note = done))
    edit.note = null
    if (note === null) return false
    await suggestionService.submit(action, target, payload, note)
    return 'sent'
  } catch (e) {
    failed(e)
    return false
  }
}
