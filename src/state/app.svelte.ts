import { t } from './i18n.svelte'

// Things any screen can ask for: a word at the bottom of the window, a question, the sign-in window.
export type LoginReason = 'shelf' | 'challenge' | 'profile' | 'library' | 'notifications' | 'statistics' | 'messages'
export type Question = { title: string; message: string; confirm?: string; danger?: boolean }

export const app = $state({
  toast: null as { id: number; text: string; bad: boolean } | null,
  question: null as (Question & { answer: (yes: boolean) => void }) | null,
  login: null as { reason?: LoginReason; error?: string } | null,
  online: true,
  waiting: 0,
  /** Goes up when the shelf changed elsewhere than where it is shown. */
  shelfVersion: 0,
})

let toastId = 0
export function toast(text: string, bad = false) {
  const id = ++toastId
  app.toast = { id, text, bad }
  setTimeout(() => app.toast?.id === id && (app.toast = null), bad ? 5000 : 2600)
}
export const failed = (e?: unknown) => toast(e instanceof Error && !(e instanceof TypeError) && e.message ? e.message : t('somethingWrong'), true)

/** Ask, and wait for the answer. */
export const ask = (q: Question): Promise<boolean> =>
  new Promise((done) => {
    app.question = { ...q, answer: (yes) => ((app.question = null), done(yes)) }
  })

export async function copy(text: string, said = t('linkCopied')) {
  await navigator.clipboard.writeText(text).then(() => toast(said), () => failed())
}
