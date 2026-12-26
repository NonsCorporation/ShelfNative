<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import { auth, refreshUser, signedIn } from '@/state/auth.svelte'
  import { openUrl } from '@/lib/native'
  import { getMyBilling, openPortal, startCheckout, type BillingPayment, type MyBilling } from '@/services/billingService'
  import Icon from '@/ui/Icon.svelte'

  // Joining, how long you have it, and what you paid. Paying happens in the browser, on Polar's page: the app looks
  // again while it waits, and whenever it is come back to.
  let billing = $state.raw<MyBilling | null | undefined>()
  let busy = $state(false)
  let error = $state('')
  let paying = $state<'no' | 'waiting' | 'done' | 'slow'>('no')
  const active = $derived(!!billing?.horizon.active)
  async function look() {
    const got = await getMyBilling()
    if (got || !billing) billing = got
    if (got?.horizon.active && (paying === 'waiting' || paying === 'slow')) { paying = 'done'; void refreshUser() }
  }
  $effect(() => { if (auth.user?.id) void look() })
  $effect(() => {
    if (paying !== 'waiting') return
    const every = setInterval(look, 5000)
    const enough = setTimeout(() => (paying = 'slow'), 10 * 60_000)
    return () => { clearInterval(every); clearTimeout(enough) }
  })
  async function go(where: 'join' | 'manage') {
    if (!signedIn()) return
    busy = true
    error = ''
    const r = await (where === 'join' ? startCheckout('monthly') : openPortal())
    busy = false
    if (!r.ok) return void (error = t(where === 'manage' ? 'horizonPortalFailed' : r.status === 409 ? 'horizonAlreadySubscribed' : 'horizonCheckoutFailed'))
    openUrl(r.url)
    if (where === 'join') paying = 'waiting'
  }
  const date = (s?: number) => (s ? new Date(s * 1000).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }) : '')
  const lasts = $derived.by(() => {
    const h = billing?.horizon
    if (!h?.active) return ''
    if (h.lifetime) return t('horizonLifetime')
    if (h.renews && h.renews_at) return t('horizonRenewsOn', { date: date(h.renews_at) })
    return t(h.cancel_at_period_end ? 'horizonCanceledNote' : 'horizonActiveUntil', { date: date(h.until) })
  })
  function money(p: BillingPayment) {
    try { return new Intl.NumberFormat(i18n.language, { style: 'currency', currency: p.currency.toUpperCase() }).format(p.amount / 100) } catch { return `${(p.amount / 100).toFixed(2)} ${p.currency.toUpperCase()}` }
  }
  const PAID: Record<string, string> = { refunded: 'horizonPaymentRefunded', partially_refunded: 'horizonPaymentPartlyRefunded' }
  const note = $derived(t('horizonCheckoutNote').split('Polar'))
</script>

<svelte:window onfocus={() => auth.user && look()} />

<div class="card col">
  {#if paying === 'done'}<p class="row strong"><Icon name="check" size={18} />{t('horizonActivated')}</p>
  {:else if paying === 'slow' && !active}<p class="muted">{t('horizonActivationSlow')}</p>
  {:else if paying === 'waiting' && !active}<p class="muted">{t('horizonWaiting')}</p>{/if}
  {#if !auth.user}<button class="btn primary" onclick={() => signedIn()}>{t('horizonSignInToJoin')}</button>
  {:else if billing === undefined}<div class="wait"></div>
  {:else if active}
    <h2 class="row"><span class="gold g"><Icon name="horizon" /></span>{t('horizonYou')}</h2>
    <p class="muted">{lasts}{billing!.horizon.source && billing!.horizon.source !== 'subscription' ? ` · ${t('horizonGranted')}` : ''}</p>
  {:else if billing?.billing_enabled && billing.plans.includes('monthly')}
    <button class="btn primary" disabled={busy} onclick={() => go('join')}><Icon name="horizon" size={17} />{t('horizonJoinPrice')}</button>
    <p class="muted small">{#each note as part, i (i)}{part}{#if i < note.length - 1}<a href="https://polar.sh">Polar</a>{/if}{/each}</p>
    <p class="muted small">{t('horizonTermsPre')} <a href="/legal/terms">{t('horizonTermsLink')}</a>.</p>
  {:else}<p class="muted">{t('horizonSoon')}</p>{/if}
  {#if billing?.subscriptions.length}<button class="btn" disabled={busy} onclick={() => go('manage')}><Icon name="external" size={16} />{t('horizonManage')}</button>{/if}
  {#if error}<p class="bad small" role="alert">{error}</p>{/if}
  {#if billing?.payments.length}
    <hr />
    <h3>{t('horizonPaymentHistory')}</h3>
    {#each billing.payments as p (p.id)}<div class="row small"><span class="grow">{date(p.paid_at)}</span><span class="muted">{t(PAID[p.status] ?? 'horizonPaymentPaid')}</span><span class="nums strong">{money(p)}</span></div>{/each}
  {/if}
</div>

<style>
  .card { gap: 0.8rem; align-items: stretch; }
  .btn { align-self: flex-start; }
  .g { display: grid; }
  .wait { height: 60px; }
</style>
