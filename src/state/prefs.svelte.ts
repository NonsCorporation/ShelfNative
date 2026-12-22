import { getPrivacy, savePrivacy } from '@/services/privacyService'
import { save, saved } from './saved'

export const THEMES = ['system', 'light', 'paper', 'dark', 'night'] as const
export type Theme = (typeof THEMES)[number]

// The feed's own blocks and rails, each of which can be hidden.
export const FEED_BLOCKS = ['progress', 'challenge', 'stats', 'trending', 'discover'] as const
export type FeedBlock = (typeof FEED_BLOCKS)[number]
export type FeedTab = 'foryou' | 'friends'
export type FeedOrder = 'relevance' | 'chronological'

// Who may see a part of your profile.
export type Visibility = 'nobody' | 'friends' | 'everyone'
export const PRIVACY_FACETS = ['shelf', 'ratings', 'activity'] as const
export type PrivacyFacet = (typeof PRIVACY_FACETS)[number]
export type Privacy = Record<PrivacyFacet, Visibility>

const kept = {
  theme: 'system' as Theme,
  animations: true,
  notifications: true,
  sidebar: true,
  mediaLang: '',
  feedBlocks: { progress: true, challenge: true, stats: true, trending: true, discover: true } as Record<FeedBlock, boolean>,
  feedTab: 'foryou' as FeedTab,
  feedOrder: 'relevance' as FeedOrder,
  libraryView: 'grid' as 'grid' | 'list',
}
type Kept = typeof kept

/** Settings of this device, plus the ones the server keeps (privacy). */
export const prefs = $state({
  ...(Object.fromEntries(Object.entries(kept).map(([k, v]) => [k, saved(k, v)])) as Kept),
  privacy: { shelf: 'everyone', ratings: 'everyone', activity: 'friends' } as Privacy,
  showReactions: true,
})

export function setPref<K extends keyof Kept>(key: K, value: Kept[K]) {
  ;(prefs as Kept)[key] = value
  save(key, value)
  if (key === 'theme' || key === 'animations') apply()
}

function apply() {
  document.documentElement.dataset.theme = prefs.theme
  document.documentElement.classList.toggle('no-motion', !prefs.animations)
}
apply()

export async function loadPrivacy() {
  const p = await getPrivacy().catch(() => null)
  if (!p) return
  prefs.privacy = { shelf: p.shelf, ratings: p.ratings, activity: p.activity }
  prefs.showReactions = p.showActivityReactions
}
const keepPrivacy = () => void savePrivacy({ ...prefs.privacy, showActivityReactions: prefs.showReactions }).catch(() => {})
export function setVisibility(facet: PrivacyFacet, value: Visibility) {
  prefs.privacy[facet] = value
  keepPrivacy()
}
export function setShowReactions(value: boolean) {
  prefs.showReactions = value
  keepPrivacy()
}
