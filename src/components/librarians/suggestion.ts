import type { MediaType } from '@/types'
import { mediaPath } from '@/lib/paths'
import type { Suggestion } from '@/services/suggestionService'

export type Told = { title?: string; cover?: string; lines: string[]; text?: string; links: { label: string; to: string }[]; removes?: string }

/** What someone proposes, in a form every kind of change fits. */
export function tell(s: Suggestion): Told {
  const p = (s.payload ?? {}) as Record<string, any>
  const [work = '', child = ''] = (s.target_id ?? '').split('/')
  const lines = (...x: unknown[]) => x.filter(Boolean).map(String)
  const out: Told = { lines: [], links: work && work !== 'new' ? [{ label: '', to: s.action_type === 'update_person' ? `/p/${work}` : `/librarian/edit/${work}` }] : [] }
  const works = (['from', 'to'] as const).filter((k) => p[`${k}_uuid`] && p[`${k}_type`])
    .map((k) => ({ label: p[`${k}_title`] || p[`${k}_uuid`], to: mediaPath({ id: p[`${k}_uuid`], uuid: p[`${k}_uuid`], type: p[`${k}_type`] as MediaType }) }))
  switch (s.action_type) {
    case 'add_edition': case 'update_edition':
      return { ...out, title: p.title, cover: p.cover_url, text: p.description, lines: lines([p.publisher, p.published_year, p.language?.toUpperCase(), p.pages && `${p.pages} pp`].filter(Boolean).join(' · '), (p.isbn13 || p.isbn10) && `ISBN ${p.isbn13 || p.isbn10}`) }
    case 'update_media':
      return { ...out, title: p.title, cover: p.cover_url, text: p.description, lines: lines(p.original_title !== p.title && p.original_title, [p.author || p.director, p.year, p.genre_names?.join(', ')].filter(Boolean).join(' · ')) }
    case 'add_credit': case 'set_maker':
      return { ...out, title: p.role, lines: lines(p.character), links: [...out.links, ...(p.person_uuid ? [{ label: p.person_name || p.person_uuid, to: `/p/${p.person_uuid}` }] : [])] }
    case 'add_person': case 'update_person':
      return { ...out, title: p.name, cover: p.photo_url, text: p.bio, lines: lines(p.birth_date, p.aliases?.map((a: { name: string }) => a.name).join(' · ')) }
    case 'add_episode': case 'update_episode':
      return { ...out, title: p.title, text: p.overview, lines: lines([p.season != null && p.number != null && `S${p.season} E${p.number}`, p.air_date, p.runtime_min && `${p.runtime_min} min`].filter(Boolean).join(' · ')) }
    case 'add_relation':
      return { ...out, title: `${p.from_title ?? '—'} → ${p.direction_label ?? p.kind ?? ''} → ${p.to_title ?? '—'}`, lines: lines(p.part > 0 && `#${p.part}`, p.note), links: works }
    case 'add_series_item':
      return { ...out, title: p.series_name, lines: lines(p.position != null && `#${p.position}`, p.label) }
    case 'add_franchise_member':
      return { ...out, title: p.franchise_name, lines: lines(p.order != null && `#${p.order}`) }
    case 'delete_relation': return { ...out, removes: [p.kind, p.other_title].filter(Boolean).join(' ') }
    case 'remove_series_item': return { ...out, removes: p.series_name }
    case 'remove_franchise_member': return { ...out, removes: p.franchise_name }
    default: return { ...out, removes: child && `#${child}` }
  }
}
