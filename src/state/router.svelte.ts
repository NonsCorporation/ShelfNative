import { tick } from 'svelte'

// Where in the app we are. The addresses are the web version's (/b/<uuid>, /u/<name>…), so a link means the same in
// both. The way back is kept here, each stop with how far down it was scrolled.
type Stop = { id: number; path: string; search: string; scroll: number }

let next = 1
const at = (to: string): Stop => {
  // The web version sends a bare /bingo there as well.
  if (/^\/bingo\/?$/.test(to)) to = '/discover?tab=bingo'
  const [path, search = ''] = to.split('#')[0].split('?')
  return { id: next++, path: path.replace(/(.)\/+$/, '$1') || '/', search, scroll: 0 }
}

let stops = $state<Stop[]>([at('/')])
let index = $state(0)

/** What scrolls: the screen's own element. */
export const scroller = () => document.getElementById('screen')

const query = $derived(new URLSearchParams(stops[index].search))

export const router = {
  get id() { return stops[index].id },
  get path() { return stops[index].path },
  get params(): URLSearchParams { return query },
  get canGoBack() { return index > 0 },
}

const leave = () => (stops[index].scroll = scroller()?.scrollTop ?? 0)

/** `replace`: this stop turns into the new one, instead of the new one coming after it. */
export function navigate(to: string, { replace = false } = {}) {
  const stop = at(to)
  if (!replace && stop.path === router.path && stop.search === stops[index].search) return void scroller()?.scrollTo({ top: 0, behavior: 'smooth' })
  leave()
  if (replace) stops[index] = stop
  else {
    stops = [...stops.slice(0, index + 1), stop].slice(-60)
    index = stops.length - 1
  }
  void tick().then(() => scroller()?.scrollTo(0, 0))
}

/** Change what the address asks for (?tab=, ?sort=…) and stay on the page. An empty value takes it out. */
export function setParams(changes: Record<string, string | number | null | undefined>) {
  const p = new URLSearchParams(stops[index].search)
  for (const [k, v] of Object.entries(changes)) v === null || v === undefined || v === '' ? p.delete(k) : p.set(k, String(v))
  stops[index].search = p.toString()
}

async function go(by: number) {
  if (!stops[index + by]) return
  leave()
  index += by
  // The page loads its things first: keep at it until it is tall enough to be scrolled back to where it was.
  const { id, scroll } = stops[index]
  await tick()
  scroller()?.scrollTo(0, 0)
  for (let i = 0; scroll && i < 40 && router.id === id; i++) {
    const el = scroller()
    el?.scrollTo(0, scroll)
    if (el && el.scrollTop >= scroll - 2) break
    await new Promise((r) => setTimeout(r, 50))
  }
}
export const back = () => (index > 0 ? void go(-1) : navigate('/', { replace: true }))
export const forward = () => void go(1)

/** The parts of the path that `pattern` names (`/b/:id`), or null when it is another page's. */
export function match(pattern: string, path = router.path): Record<string, string> | null {
  const want = pattern.split('/')
  const have = path.split('/')
  if (want.length !== have.length) return null
  const found: Record<string, string> = {}
  for (const [i, w] of want.entries()) {
    if (w.startsWith(':')) found[w.slice(1)] = decodeURIComponent(have[i])
    else if (w !== have[i]) return null
  }
  return found
}

/** What this page's own address asks for. A screen reads it through this, so that it does not follow the address of the page that comes after it. Call it while the screen is being made. */
export function page() {
  const { id } = stops[index]
  const search = $derived(stops.find((s) => s.id === id)?.search ?? '')
  const params = $derived(new URLSearchParams(search))
  return {
    /** What `key` is set to, or ''. */
    get: (key: string) => params.get(key) ?? '',
    set: (changes: Record<string, string | number | null | undefined>) => {
      if (stops[index].id === id) setParams(changes)
    },
  }
}
