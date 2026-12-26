<script lang="ts">
  import { ask, failed, toast } from '@/state/app.svelte'
  import { BUBBLE_ICONS, bubbleIcon } from '@/lib/bubbleIcons'
  import { deleteBubble, listAllBubbles, saveBubble, type Bubble, type BubbleAudience, type BubbleInput } from '@/services/bubbleService'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Switch from '@/ui/Switch.svelte'
  import Dialog from '@/ui/Dialog.svelte'
  import Pill from '@/components/feed/Pill.svelte'

  // The messages at the top of the feed: which there are, who sees them, and when.
  const COLORS = ['#8b7bd8', '#f5a623', '#e8a33a', '#4fd1c5', '#e0627f', '#5aa9e6', '#7bc96f', '#c9c9d1']
  const AUDIENCE: Record<BubbleAudience, string> = { all: 'Everyone', horizon: 'Horizon members only', no_horizon: 'Non-Horizon members only' }
  const BLANK: BubbleInput = { text: '', href: '/', icon: 'IoBulb', color: COLORS[0], background: '', preset: '', audience: 'all', enabled: true, starts_at: null, ends_at: null, delay_seconds: 0, duration_minutes: 60, dismissible: true, reshow_hours: 24, position: 0 }
  const PRESETS: [string, Partial<BubbleInput>][] = [
    ['Suggestions', { preset: 'suggest', text: 'Got a wish for the site? Tell us', href: '/suggestions' }],
    ['Join Horizon', { preset: 'horizon', text: 'Make your name shine — join Horizon', href: '/horizon', icon: 'Horizon', color: '#f5a623', audience: 'no_horizon' }],
    ['Wes Anderson films', { preset: 'wes-anderson', text: 'A Wes Anderson night? Start with the films', href: '/search?q=Wes%20Anderson', icon: 'IoFilm', color: '#e8a33a' }],
    ['Book bingo', { preset: 'bingo', text: 'Fill a bingo card with your reads', href: '/bingo', icon: 'IoTrophy', color: '#4fd1c5' }],
    ['Challenges', { preset: 'challenges', text: 'Join a reading challenge', href: '/discover?tab=challenges', icon: 'IoFlame', color: '#e0627f' }],
    ['Blank', {}],
  ]
  let all = $state.raw<Bubble[] | null>(null)
  let id = $state<number | null>(null)
  let f = $state<BubbleInput | null>(null)
  let busy = $state(false)
  async function load() {
    const r = await listAllBubbles()
    if (r.ok) all = r.bubbles
    else { failed(new Error(r.error)); all ??= [] }
  }
  $effect(() => void load())
  const make = (p: Partial<BubbleInput>) => { id = null; f = { ...BLANK, ...p, position: (all?.length ?? 0) * 10 } }
  const input = ({ id: _, ...rest }: Bubble): BubbleInput => rest
  async function save() {
    if (!f || busy) return
    busy = true
    const r = await saveBubble(id, $state.snapshot(f))
    busy = false
    if (!r.ok) return failed(new Error(r.error))
    f = null
    toast('Saved')
    await load()
  }
  async function toggle(b: Bubble) {
    const r = await saveBubble(b.id, { ...input(b), enabled: !b.enabled })
    if (r.ok) await load()
    else failed(new Error(r.error))
  }
  async function drop(b: Bubble) {
    if (!(await ask({ title: 'Delete bubble', message: `Delete “${b.text}”?`, confirm: 'Delete', danger: true }))) return
    const r = await deleteBubble(b.id)
    if (r.ok) await load()
    else failed(new Error(r.error))
  }
  const when = (s: number | null) => (s ? new Date(s * 1000).toLocaleString() : '')
  /** The clock field speaks in local time without a zone; the server in Unix seconds. */
  const local = (s: number | null) => (s ? new Date(s * 1000 - new Date(s * 1000).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '')
  const unix = (v: string) => (v ? Math.floor(new Date(v).getTime() / 1000) : null)
  const about = (b: Bubble) => [b.href, AUDIENCE[b.audience], `${b.duration_minutes} min`, `order ${b.position}`, b.delay_seconds && `after ${b.delay_seconds}s`, b.starts_at && `from ${when(b.starts_at)}`, b.ends_at && `until ${when(b.ends_at)}`, !b.dismissible && 'can’t be closed'].filter(Boolean).join(' · ')
</script>

<p class="muted small">Bubbles are the messages next to the feed’s greeting. Enabled ones take turns, each for its own number of minutes. Until you make the first one, the built-in one about suggestions shows.</p>
<div class="row wrap">{#each PRESETS as [label, p] (label)}<button class="chip" onclick={() => make(p)}><Icon name="plus" size={14} />{label}</button>{/each}</div>
{#if !all}<Skeleton count={2} />{/if}
{#each all ?? [] as b (b.id)}
  <div class="card col" class:off={!b.enabled}>
    <div class="row"><div class="grow"><Pill text={b.text} href={b.href} icon={bubbleIcon(b.icon)} color={b.color} background={b.background} /></div>
      <button class="btn small" onclick={() => toggle(b)}>{b.enabled ? 'Disable' : 'Enable'}</button><IconButton icon="pencil" label="Edit" onclick={() => { id = b.id; f = input(b) }} /><IconButton icon="trash" label="Delete" onclick={() => drop(b)} /></div>
    <p class="muted tiny">{about(b)}</p>
  </div>
{/each}

{#if f}
  <Dialog title={id === null ? 'New bubble' : 'Edit bubble'} width={560} onClose={() => (f = null)} action={{ label: 'Save', run: save, disabled: busy || !f.text.trim() || !f.href.trim() }}>
    <div class="col form">
      <Pill text={f.text || 'Your message'} href="/" icon={bubbleIcon(f.icon)} color={f.color} background={f.background} onclick={(e) => { e.preventDefault(); e.stopPropagation() }} />
      <label class="field"><span>Text ({f.text.length}/140)</span><input class="input" maxlength="140" bind:value={f.text} /></label>
      <label class="field"><span>Link: a path like /bingo, or a full https:// address</span><input class="input" bind:value={f.href} /></label>
      <div class="field"><span>Icon</span><div class="row wrap">{#each Object.entries(BUBBLE_ICONS) as [name, icon] (name)}<IconButton {icon} label={name} pressed={f.icon === name} onclick={() => (f!.icon = name)} />{/each}</div></div>
      <div class="field"><span>Colour</span><div class="row wrap">{#each COLORS as c (c)}<button class="dot" class:on={f.color === c} style:background={c} aria-label={c} aria-pressed={f.color === c} onclick={() => (f!.color = c)}></button>{/each}<input type="color" aria-label="Another colour" bind:value={f.color} /></div></div>
      <div class="grid">
        <label class="field"><span>Shown to</span><select class="input" bind:value={f.audience}>{#each Object.entries(AUDIENCE) as [k, label] (k)}<option value={k}>{label}</option>{/each}</select></label>
        <label class="field"><span>Order (low first)</span><input class="input nums" type="number" bind:value={f.position} /></label>
        <label class="field"><span>Stays for (minutes)</span><input class="input nums" type="number" min="1" max="1440" bind:value={f.duration_minutes} /></label>
        <label class="field"><span>Appears after (seconds)</span><input class="input nums" type="number" min="0" max="3600" bind:value={f.delay_seconds} /></label>
        <label class="field"><span>Starts (optional)</span><input class="input" type="datetime-local" value={local(f.starts_at)} onchange={(e) => (f!.starts_at = unix(e.currentTarget.value))} /></label>
        <label class="field"><span>Ends (optional)</span><input class="input" type="datetime-local" value={local(f.ends_at)} onchange={(e) => (f!.ends_at = unix(e.currentTarget.value))} /></label>
      </div>
      <Switch bind:checked={f.enabled} label="Enabled" />
      <Switch bind:checked={f.dismissible} label="Can be closed" />
      {#if f.dismissible}<label class="field"><span>Comes back after (hours, 0 = never)</span><input class="input nums" type="number" min="0" max="2160" bind:value={f.reshow_hours} /></label>{/if}
    </div>
  </Dialog>
{/if}

<style>
  .off { opacity: 0.6; }
  .form { gap: 1rem; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 0.8rem; }
  .dot { width: 30px; height: 30px; border-radius: 50%; border: 3px solid var(--bg); }
  .dot.on { outline: 2px solid var(--fg); }
</style>
