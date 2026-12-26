<script lang="ts">
  import { ask, failed, toast } from '@/state/app.svelte'
  import { getBillingTimeline, grantHorizon, revokeEntitlement, type AdminEntitlement, type BillingTimeline } from '@/services/horizonAdminService'
  import Icon from '@/ui/Icon.svelte'
  import Search from '@/ui/Search.svelte'
  import Switch from '@/ui/Switch.svelte'

  // One person's Horizon: what they have, giving it, taking it back, and what they paid.
  let q = $state('')
  let who = $state('')
  let line = $state.raw<BillingTimeline | null>(null)
  let busy = $state(false)
  let days = $state(30)
  let lifetime = $state(false)
  let source = $state<'gift' | 'staff' | 'promo'>('gift')
  let note = $state('')
  const h = $derived(line?.horizon)
  const when = (s?: number | null) => (s ? new Date(s * 1000).toLocaleString() : '—')
  function money(minor: number, currency: string) {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency.toUpperCase() }).format(minor / 100) } catch { return `${(minor / 100).toFixed(2)} ${currency.toUpperCase()}` }
  }
  async function load(ref = q.trim()) {
    if (!ref) return
    busy = true
    const r = await getBillingTimeline(ref)
    busy = false
    line = r.ok ? r : null
    if (r.ok) who = ref
    else failed(new Error(r.status === 404 ? 'No such user.' : r.error))
  }
  async function done(run: ReturnType<typeof grantHorizon>, said: string) {
    busy = true
    const r = await run
    busy = false
    if (!r.ok) return failed(new Error(r.error))
    toast(said)
    note = ''
    await load(who)
  }
  function give(e: SubmitEvent) {
    e.preventDefault()
    if (!lifetime && !(Number.isInteger(days) && days > 0)) return failed(new Error('Enter a number of days.'))
    void done(grantHorizon({ user: who, source, days, lifetime, note }), lifetime ? 'Gave Horizon for life.' : `Gave Horizon for ${days} days.`)
  }
  async function end(e: AdminEntitlement) {
    if (await ask({ title: 'End Horizon', message: `End entitlement #${e.id} (${e.source}) now?`, confirm: 'End now', danger: true })) void done(revokeEntitlement(e.id), `Ended entitlement #${e.id}.`)
  }
  const over = (e: AdminEntitlement) => !!e.revoked_at || (e.ends_at !== null && e.ends_at * 1000 <= Date.now())
</script>

<div class="row"><div class="grow"><Search bind:value={q} placeholder="Username or user id" onsubmit={() => load()} /></div><button class="btn primary" disabled={busy || !q.trim()} onclick={() => load()}>Look up</button></div>
{#if line && h}
  <section class="card col">
    <h2>{who}</h2>
    <p class="row wrap">{#if h.active}<span class="gold g"><Icon name="horizon" size={18} /></span><span class="strong">Active</span><span class="muted small">{[h.lifetime ? 'for life' : `until ${when(h.until)}`, h.source, h.plan, h.cancel_at_period_end ? 'canceled, runs out' : h.renews ? `renews ${when(h.renews_at)}` : ''].filter(Boolean).join(' · ')}</span>{:else}<span class="muted">Not active</span>{/if}</p>
  </section>
  <form class="card col" onsubmit={give}>
    <h2>Give Horizon</h2>
    <Switch bind:checked={lifetime} label="For life" />
    <div class="grid">
      <label class="field"><span>Days</span><input class="input nums" type="number" min="1" max="36500" bind:value={days} disabled={lifetime} /></label>
      <label class="field"><span>Type</span><select class="input" bind:value={source}>{#each ['gift', 'staff', 'promo'] as s (s)}<option>{s}</option>{/each}</select></label>
      <label class="field"><span>Note (optional)</span><input class="input" maxlength="300" bind:value={note} /></label>
    </div>
    <div class="row end"><button class="btn primary" disabled={busy}>Give</button></div>
  </form>
  <section class="card col">
    <h2>Entitlements</h2>
    {#each line.entitlements as e (e.id)}<div class="row small"><p class="grow"><span class="strong">#{e.id} · {e.source}</span><br /><span class="muted">{when(e.starts_at)} → {e.ends_at === null ? 'for life' : when(e.ends_at)}{e.revoked_at ? ` · revoked ${when(e.revoked_at)}` : ''}{e.note ? ` · ${e.note}` : ''}</span></p>{#if over(e)}<span class="muted">ended</span>{:else}<button class="btn small danger" disabled={busy} onclick={() => end(e)}>End now</button>{/if}</div>{:else}<p class="muted small">None.</p>{/each}
  </section>
  <section class="card col">
    <h2>Subscriptions</h2>
    {#each line.subscriptions as s (s.id)}<p class="small"><span class="strong">{s.plan || '—'} · {s.status} · {money(s.amount, s.currency)}</span><br /><span class="muted">period ends {when(s.current_period_end)}{s.cancel_at_period_end ? ' · cancels at period end' : ''}{s.ended_at ? ` · ended ${when(s.ended_at)}` : ''}</span></p>{:else}<p class="muted small">None.</p>{/each}
  </section>
  <section class="card col">
    <h2>Payments</h2>
    {#each line.payments as p (p.id)}<div class="row small"><span class="grow">{when(p.paid_at)} <span class="muted">{p.reason}</span></span><span class="muted">{p.status}</span><span class="nums strong">{money(p.amount, p.currency)}</span></div>{:else}<p class="muted small">None.</p>{/each}
  </section>
  <section class="card col">
    <h2>Webhook events</h2>
    {#each line.events as e (e.id)}<div class="row small"><span class="grow cut">{e.type}</span><span class={e.error ? 'bad' : 'muted'}>{e.error || when(e.received_at)}</span></div>{:else}<p class="muted small">None.</p>{/each}
  </section>
{/if}

<style>
  .g { display: grid; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 0.8rem; }
</style>
