<script lang="ts">
  import { authedFetch } from '@/lib/api'
  import Icon from '@/ui/Icon.svelte'
  import Switch from '@/ui/Switch.svelte'

  // The engine behind recommendations: sending it everything again.
  type Report = { schema_version: number; duration_ms: number } & Record<`${'users' | 'media' | 'interactions'}_${'accepted' | 'rejected'}`, number>
  let on = $state<boolean | null>(null)
  let busy = $state(false)
  let breaking = $state(false)
  let report = $state.raw<Report | null>(null)
  let error = $state('')
  $effect(() => void authedFetch('/api/admin/walrus/status').then((r) => (r.ok ? r.json() : {})).then((d: { enabled?: boolean }) => (on = !!d.enabled), () => (on = false)))
  async function sync() {
    busy = true
    error = ''
    report = null
    try {
      const r = await authedFetch(`/api/admin/walrus/sync${breaking ? '?confirm_breaking=true' : ''}`, { method: 'POST' })
      const d = await r.json().catch(() => ({}))
      if (r.ok) report = d
      else error = d.error || `Sync failed (${r.status})`
    } catch (e) { error = (e as Error).message }
    busy = false
  }
</script>

<section class="card col">
  <div class="row"><h2 class="grow">WALRUS recommendation engine</h2>{#if on !== null}<span class="tag">{on ? 'Configured' : 'Not configured'}</span>{/if}</div>
  <p class="muted small">Pushes the schema to WALRUS and sends it all users, catalogue entries with genres, shelf entries, ratings, favourites and list items.</p>
  <Switch bind:checked={breaking} label="Confirm breaking schema changes" />
  {#if on === false}<p class="muted small">Set WALRUS_URL and WALRUS_KEY on the server and restart it.</p>{/if}
  <div class="row end"><button class="btn primary" disabled={!on || busy} onclick={sync}><Icon name="refresh" size={16} />{busy ? 'Syncing…' : 'Sync now'}</button></div>
  {#if error}<p class="bad small" role="alert">{error}</p>{/if}
  {#if report}
    <p class="small strong">Done in {(report.duration_ms / 1000).toFixed(2)} s (schema v{report.schema_version})</p>
    {#each ['users', 'media', 'interactions'] as const as k (k)}<div class="row small"><span class="grow">{k}</span><span class="nums">{report[`${k}_accepted`]}{report[`${k}_rejected`] ? ` (${report[`${k}_rejected`]} rejected)` : ''}</span></div>{/each}
  {/if}
</section>
