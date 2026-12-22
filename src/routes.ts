import type { Component } from 'svelte'
import { match } from '@/state/router.svelte'
import type { LoginReason } from '@/state/app.svelte'

// Which screen shows at which address. The addresses are the web version's.
type Route = { at: string; load: () => Promise<{ default: Component<any> }>; /** Needs an account; without one, this is why it asks. */ needs?: LoginReason; props?: Record<string, unknown> }

export const routes: Route[] = [
  { at: '/', load: () => import('@/screens/Feed.svelte') },
  { at: '/post/:id', load: () => import('@/screens/Post.svelte') },
  { at: '/library', needs: 'library', load: () => import('@/screens/Library.svelte') },
  ...['/b/:id', '/m/:id', '/shelf/:id'].map((at) => ({ at, load: () => import('@/screens/Media.svelte') })),
  { at: '/u/:id/library', needs: 'profile', load: () => import('@/screens/Library.svelte') },
]

const loaded = new Map<string, Component<any>>()
export type Shown = { key: string; needs?: LoginReason; Screen: Component<any>; props: Record<string, unknown> }

export async function find(path: string): Promise<Shown | null> {
  for (const r of routes) {
    const params = match(r.at, path)
    if (!params) continue
    if (!loaded.has(r.at)) loaded.set(r.at, (await r.load()).default)
    return { key: r.at, needs: r.needs, Screen: loaded.get(r.at)!, props: { ...r.props, ...params } }
  }
  return null
}
