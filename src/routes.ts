import type { Component } from 'svelte'
import { match } from '@/state/router.svelte'
import type { LoginReason } from '@/state/app.svelte'

// Which screen shows at which address. The addresses are the web version's.
type Route = { at: string; load: () => Promise<{ default: Component<any> }>; /** Needs an account; without one, this is why it asks. */ needs?: LoginReason; /** It fills the window and scrolls inside. */ fill?: boolean; props?: Record<string, unknown> }

export const routes: Route[] = [
  { at: '/', load: () => import('@/screens/Feed.svelte') },
  { at: '/post/:id', load: () => import('@/screens/Post.svelte') },
  { at: '/discover', load: () => import('@/screens/Discover.svelte') },
  { at: '/search', load: () => import('@/screens/Search.svelte') },
  { at: '/lists', load: () => import('@/screens/Lists.svelte') },
  { at: '/list/:id', load: () => import('@/screens/List.svelte') },
  { at: '/series/:id', load: () => import('@/screens/Series.svelte') },
  { at: '/franchise/:id', load: () => import('@/screens/Series.svelte'), props: { universe: true } },
  { at: '/p/:id', load: () => import('@/screens/Person.svelte') },
  { at: '/challenge/:id', load: () => import('@/screens/Challenge.svelte') },
  ...['/bingo/:id', '/bingo/:id/:user', '/bingo/:id/:user/:run'].map((at) => ({ at, load: () => import('@/screens/Bingo.svelte') })),
  { at: '/library', needs: 'library', load: () => import('@/screens/Library.svelte') },
  ...['/b/:id', '/m/:id', '/shelf/:id'].map((at) => ({ at, load: () => import('@/screens/Media.svelte') })),
  { at: '/u/:id/library', needs: 'profile', load: () => import('@/screens/Library.svelte') },
  { at: '/u/:id', load: () => import('@/screens/Profile.svelte') },
  { at: '/u/:id/edit', needs: 'profile', load: () => import('@/screens/Settings.svelte'), props: { start: 'profile' } },
  { at: '/statistics', needs: 'statistics', load: () => import('@/screens/Statistics.svelte') },
  { at: '/settings', load: () => import('@/screens/Settings.svelte') },
  { at: '/messages', needs: 'messages', fill: true, load: () => import('@/screens/Messages.svelte') },
  { at: '/messages/invite/:token', load: () => import('@/screens/Invite.svelte') },
  { at: '/notifications', needs: 'notifications', load: () => import('@/screens/Notifications.svelte') },
  ...['/librarians', '/librarians/:tab'].map((at) => ({ at, needs: 'profile' as const, load: () => import('@/screens/Librarians.svelte') })),
  { at: '/librarian/edit/:id', needs: 'profile', load: () => import('@/screens/Media.svelte'), props: { editing: true } },
  { at: '/suggestions', load: () => import('@/screens/Suggestions.svelte') },
  { at: '/official', load: () => import('@/screens/Official.svelte') },
  { at: '/horizon', load: () => import('@/screens/Horizon.svelte') },
  { at: '/admin', needs: 'profile', load: () => import('@/screens/Admin.svelte') },
  { at: '/about', load: () => import('@/screens/About.svelte') },
  { at: '/legal', load: () => import('@/screens/Legal.svelte') },
  ...(['terms', 'privacy'] as const).map((doc) => ({ at: `/legal/${doc}`, load: () => import('@/screens/Legal.svelte'), props: { doc } })),
  { at: '/welcome', needs: 'profile', load: () => import('@/screens/WelcomeProfile.svelte') },
  { at: '/friends', needs: 'profile', load: () => import('@/screens/Friends.svelte') },
]

const loaded = new Map<string, Component<any>>()
export type Shown = { key: string; fill?: boolean; needs?: LoginReason; Screen: Component<any>; props: Record<string, unknown> }

export async function find(path: string): Promise<Shown | null> {
  for (const r of routes) {
    const params = match(r.at, path)
    if (!params) continue
    if (!loaded.has(r.at)) loaded.set(r.at, (await r.load()).default)
    return { key: r.at, needs: r.needs, fill: r.fill, Screen: loaded.get(r.at)!, props: { ...r.props, ...params } }
  }
  return null
}
