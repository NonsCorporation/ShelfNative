import type { IdeaStatus } from '@/services/ideaService'
import type { IconName } from '@/ui/Icon.svelte'

/** What the team does with an idea: its word, colour and picture. */
export const STATUS: Record<IdeaStatus, { label: string; color: string; icon: IconName }> = {
  open: { label: 'ideaStatusOpen', color: 'var(--muted)', icon: 'chat' },
  taken: { label: 'ideaStatusTaken', color: 'var(--accent)', icon: 'bookmark' },
  in_work: { label: 'ideaStatusInWork', color: 'var(--gold)', icon: 'gear' },
  done: { label: 'ideaStatusDone', color: 'var(--done)', icon: 'done' },
  ignored: { label: 'ideaStatusIgnored', color: 'var(--muted)', icon: 'stop' },
}
