<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { app, type LoginReason } from '@/state/app.svelte'
  import { refreshUser } from '@/state/auth.svelte'
  import { navigate } from '@/state/router.svelte'
  import { canGoogle, googleSignIn, onGoogleSignIn } from '@/lib/native'
  import { confirmSignup, forgotPassword, login, resendConfirmation, resetPassword, signup, type AuthResult } from '@/services/authService'
  import Dialog from '@/ui/Dialog.svelte'
  import Logo from '@/ui/Logo.svelte'

  // Signing in, signing up, the code by mail, and a forgotten password.
  let { reason, error: said = '' }: { reason?: LoginReason; error?: string } = $props()

  type Mode = 'login' | 'signup' | 'confirm' | 'forgot' | 'reset'
  let mode = $state<Mode>('login')
  let busy = $state(false)
  // svelte-ignore state_referenced_locally
  let error = $state(said)
  let notice = $state('')
  let who = $state('')
  let email = $state('')
  let password = $state('')
  let name = $state('')
  let surname = $state('')
  let code = $state('')

  const close = () => (app.login = null)
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
  const title = $derived(
    { login: t(reason ? `loginModalTitle${cap(reason)}` : 'loginModalTitle'), signup: t('authSignUp'), confirm: t('authConfirmTitle'), forgot: t('authForgotTitle'), reset: t('authResetTitle') }[mode],
  )
  const text = $derived({ login: t(reason ? `loginModalText${cap(reason)}` : 'loginModalText'), signup: '', confirm: t('authConfirmText'), forgot: t('authForgotText'), reset: t('authResetText') }[mode])

  function go(m: Mode, msg = '') {
    mode = m
    error = ''
    notice = msg
    password = ''
    code = ''
  }
  async function run(call: () => Promise<AuthResult>, next: () => unknown) {
    if (busy) return
    busy = true
    error = notice = ''
    const res = await call()
    if (res.ok) await next()
    else error = res.error
    busy = false
  }
  const enter = async () => {
    await refreshUser()
    close()
  }
  function submit(e: Event) {
    e.preventDefault()
    if (mode === 'login') run(() => login(who.trim(), password), enter)
    else if (mode === 'signup') run(() => signup(email.trim(), password, name.trim(), surname.trim()), () => go('confirm'))
    else if (mode === 'confirm') run(() => confirmSignup(code.trim()), enter)
    else if (mode === 'forgot') run(() => forgotPassword(email.trim()), () => go('reset'))
    else run(() => resetPassword(code.trim(), password), () => go('login', t('authResetDone')))
  }
  $effect(() => {
    const off = onGoogleSignIn((r) => (r.ok ? void enter() : ((busy = false), (error = t('googleFailed')))))
    return () => void off.then((f) => f())
  })
  const google = () => googleSignIn(t('authContinueGoogle')).catch(() => (error = t('googleFailed')))
  const legal = (to: string) => (close(), navigate(to))
</script>

<Dialog title="" onClose={close} width={400}>
  <div class="login">
    <span class="logo"><Logo size={62} /></span>
    <h1>{title}</h1>
    {#if text}<p class="muted small">{text}</p>{/if}
    <form onsubmit={submit}>
      {#if mode === 'login'}
        <!-- svelte-ignore a11y_autofocus -->
        <input class="input" bind:value={who} placeholder={t('authEmailOrUsername')} autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus />
      {/if}
      {#if mode === 'signup'}
        <div class="row">
          <input class="input" bind:value={name} placeholder={t('authFirstName')} autocomplete="given-name" />
          <input class="input" bind:value={surname} placeholder={t('authLastName')} autocomplete="family-name" />
        </div>
      {/if}
      {#if mode === 'signup' || mode === 'forgot'}<input class="input" type="email" bind:value={email} placeholder={t('authEmail')} autocomplete="email" required />{/if}
      {#if mode === 'confirm' || mode === 'reset'}<input class="input code" bind:value={code} placeholder={t('authCode')} autocomplete="one-time-code" inputmode="numeric" required />{/if}
      {#if mode === 'login' || mode === 'signup' || mode === 'reset'}
        <input class="input" type="password" bind:value={password} placeholder={t(mode === 'reset' ? 'authNewPassword' : 'authPassword')} autocomplete={mode === 'login' ? 'current-password' : 'new-password'} minlength={mode === 'login' ? undefined : 6} required />
        {#if mode !== 'login'}<span class="muted tiny">{t('authPasswordHint')}</span>{/if}
      {/if}
      {#if error}<span class="bad small" role="alert">{error}</span>{/if}
      {#if notice}<span class="accent small">{notice}</span>{/if}
      <button class="btn primary" disabled={busy}>{busy ? t('authWorking') : { login: t('authSignIn'), signup: t('authSignUp'), confirm: t('authConfirm'), forgot: t('authSendCode'), reset: t('authConfirm') }[mode]}</button>
    </form>
    {#if mode === 'login' || mode === 'signup'}
      {#if canGoogle}
        <div class="or muted tiny"><hr />{t('authOr')}<hr /></div>
        <button class="btn" onclick={google}>
          <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.600 20.100H42V20H24v8h11.300c-1.600 4.700-6.100 8-11.300 8-6.600 0-12-5.400-12-12s5.400-12 12-12c3.100 0 5.800 1.200 8 3l5.700-5.700C34 6.100 29.300 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.300-.100-2.700-.400-3.900z" /><path fill="#FF3D00" d="M6.300 14.700l6.600 4.800C14.700 15.100 19 12 24 12c3.100 0 5.800 1.200 8 3l5.700-5.700C34 6.100 29.300 4 24 4 16.300 4 9.700 8.300 6.300 14.700z" /><path fill="#4CAF50" d="M24 44c5.200 0 9.900-2 13.400-5.200l-6.200-5.200A12 12 0 0 1 12.700 28l-6.500 5C9.500 39.600 16.200 44 24 44z" /><path fill="#1976D2" d="M43.600 20.100H42V20H24v8h11.300a12 12 0 0 1-4.100 5.600l6.200 5.200C37 39.200 44 34 44 24c0-1.300-.1-2.700-.4-3.900z" /></svg>
          {t('authContinueGoogle')}
        </button>
      {/if}
      <span class="muted tiny">
        {t('authAgreePre')} <button class="link" onclick={() => legal('/legal/terms')}>{t('authAgreeTerms')}</button> {t('authAgreeAnd')} <button class="link" onclick={() => legal('/legal/privacy')}>{t('authAgreePrivacy')}</button>.
      </span>
    {/if}
    <div class="small muted foot">
      {#if mode === 'login'}
        <button class="link" onclick={() => go('forgot')}>{t('authForgot')}</button>
        <span>{t('authNoAccount')} <button class="link" onclick={() => go('signup')}>{t('authSignUp')}</button></span>
      {:else if mode === 'signup'}
        <span>{t('authHaveAccount')} <button class="link" onclick={() => go('login')}>{t('authSignIn')}</button></span>
      {:else}
        {#if mode === 'confirm'}<button class="link" disabled={busy} onclick={() => run(() => resendConfirmation(email.trim()), () => (notice = t('authResent')))}>{t('authResend')}</button>{/if}
        <button class="link" onclick={() => go('login')}>{t('authBack')}</button>
      {/if}
    </div>
  </div>
</Dialog>

<style>
  .login { display: flex; flex-direction: column; gap: 0.7rem; text-align: center; padding: 0 0.6rem 1rem; max-width: 400px; margin: 0 auto; }
  .logo { display: grid; place-items: center; color: var(--accent); }
  form { display: flex; flex-direction: column; gap: 0.6rem; margin-top: 0.5rem; }
  .btn { width: 100%; min-height: 40px; }
  .code { text-align: center; letter-spacing: 0.3em; }
  .or { display: flex; align-items: center; gap: 0.7rem; }
  .link { color: var(--accent); font-weight: 560; }
  .link:hover { text-decoration: underline; }
  .foot { display: flex; flex-direction: column; gap: 0.35rem; align-items: center; margin-top: 0.3rem; }
</style>
