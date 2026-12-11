<script lang="ts">
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { auth, type AuthResult } from '$lib/auth.svelte';
  import { t } from '$lib/i18n.svelte';
  import ShelfLogo from '$lib/ShelfLogo.svelte';

  // The same sign-in surface as the web client's LoginModal: email/username +
  // password, account creation with an emailed code, password reset, Google.
  type Mode = 'login' | 'signup' | 'confirm' | 'forgot' | 'reset';

  const SITE = 'https://someshelf.com';

  let mode = $state<Mode>('login');
  let busy = $state(false);
  let error = $state('');
  let notice = $state('');

  let identifier = $state('');
  let email = $state('');
  let password = $state('');
  let name = $state('');
  let surname = $state('');
  let code = $state('');

  // A Google sign-in that bounced back with an error is shown like any other.
  const shownError = $derived(error || auth.googleError);

  function go(next: Mode, msg = '') {
    mode = next;
    error = '';
    notice = msg;
    password = '';
    code = '';
    auth.googleError = '';
  }

  async function run(call: () => Promise<AuthResult>, next: () => void) {
    if (busy) return;
    busy = true;
    error = '';
    notice = '';
    const res = await call();
    if (res.ok) next();
    else error = res.error;
    busy = false;
  }

  function submit(e: SubmitEvent) {
    e.preventDefault();
    // Login and signup-confirm end with the session set; the page swaps to the
    // library by itself once `auth.user` is filled in.
    const done = () => {};
    switch (mode) {
      case 'login':
        return run(() => auth.login(identifier.trim(), password), done);
      case 'signup':
        return run(() => auth.signup(email.trim(), password, name.trim(), surname.trim()), () => go('confirm'));
      case 'confirm':
        return run(() => auth.confirmSignup(code.trim()), done);
      case 'forgot':
        return run(() => auth.forgotPassword(email.trim()), () => go('reset'));
      case 'reset':
        return run(() => auth.resetPassword(code.trim(), password), () => go('login', t('authResetDone')));
    }
  }

  const resend = () => run(() => auth.resendConfirmation(email.trim()), () => (notice = t('authResent')));

  const title = $derived(
    mode === 'login' ? t('loginModalTitle')
    : mode === 'signup' ? t('authSignUp')
    : mode === 'confirm' ? t('authConfirmTitle')
    : mode === 'forgot' ? t('authForgotTitle')
    : t('authResetTitle'),
  );
  const subtitle = $derived(
    mode === 'login' ? t('loginModalText')
    : mode === 'confirm' ? t('authConfirmText')
    : mode === 'forgot' ? t('authForgotText')
    : mode === 'reset' ? t('authResetText')
    : '',
  );
  const submitLabel = $derived(
    mode === 'login' ? t('authSignIn')
    : mode === 'signup' ? t('authSignUp')
    : mode === 'forgot' ? t('authSendCode')
    : t('authConfirm'),
  );
</script>

<main>
  <div class="card">
    <span class="mark"><ShelfLogo /></span>
    <h1>{title}</h1>
    {#if subtitle}<p class="subtitle">{subtitle}</p>{/if}

    <form onsubmit={submit}>
      {#if mode === 'login'}
        <input bind:value={identifier} placeholder={t('authEmailOrUsername')} autocomplete="username" autocapitalize="none" required />
        <input bind:value={password} type="password" placeholder={t('authPassword')} autocomplete="current-password" required />
      {/if}

      {#if mode === 'signup'}
        <div class="two">
          <input bind:value={name} placeholder={t('authFirstName')} autocomplete="given-name" />
          <input bind:value={surname} placeholder={t('authLastName')} autocomplete="family-name" />
        </div>
        <input bind:value={email} type="email" placeholder={t('authEmail')} autocomplete="email" autocapitalize="none" required />
        <input bind:value={password} type="password" placeholder={t('authPassword')} autocomplete="new-password" minlength="6" required />
        <p class="hint">{t('authPasswordHint')}</p>
      {/if}

      {#if mode === 'confirm' || mode === 'reset'}
        <input class="code" bind:value={code} placeholder={t('authCode')} autocomplete="one-time-code" required />
      {/if}

      {#if mode === 'reset'}
        <input bind:value={password} type="password" placeholder={t('authNewPassword')} autocomplete="new-password" minlength="6" required />
        <p class="hint">{t('authPasswordHint')}</p>
      {/if}

      {#if mode === 'forgot'}
        <input bind:value={email} type="email" placeholder={t('authEmail')} autocomplete="email" autocapitalize="none" required />
      {/if}

      {#if shownError}<p class="error" role="alert">{shownError}</p>{/if}
      {#if notice}<p class="notice">{notice}</p>{/if}

      <button type="submit" class="primary" disabled={busy || auth.exchanging}>
        {busy || auth.exchanging ? t('authWorking') : submitLabel}
      </button>
    </form>

    {#if mode === 'login' || mode === 'signup'}
      <div class="or"><span></span>{t('authOr')}<span></span></div>
      <button type="button" class="google" onclick={() => auth.google()} disabled={auth.exchanging}>
        <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.7-.4-3.9z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.7-.4-3.9z" />
        </svg>
        {t('authContinueGoogle')}
      </button>

      <p class="legal">
        {t('authAgreePre')}
        <button type="button" onclick={() => openUrl(`${SITE}/legal/terms`)}>{t('authAgreeTerms')}</button>
        {t('authAgreeAnd')}
        <button type="button" onclick={() => openUrl(`${SITE}/legal/privacy`)}>{t('authAgreePrivacy')}</button>.
      </p>
    {/if}

    <div class="links">
      {#if mode === 'login'}
        <button type="button" onclick={() => go('forgot')}>{t('authForgot')}</button>
        <p>{t('authNoAccount')} <button type="button" onclick={() => go('signup')}>{t('authSignUp')}</button></p>
      {:else if mode === 'signup'}
        <p>{t('authHaveAccount')} <button type="button" onclick={() => go('login')}>{t('authSignIn')}</button></p>
      {:else}
        {#if mode === 'confirm'}
          <button type="button" disabled={busy} onclick={resend}>{t('authResend')}</button>
        {/if}
        <button type="button" onclick={() => go('login')}>{t('authBack')}</button>
      {/if}
    </div>
  </div>
</main>

<style>
  main {
    min-height: 100dvh;
    padding: calc(var(--safe-top) + 24px) 20px calc(var(--safe-bottom) + 24px);
    display: grid;
    place-items: center;
  }
  .card {
    width: 100%;
    max-width: 384px;
    padding: 28px;
    border-radius: 16px;
    border: 1px solid var(--border);
    background: var(--container);
  }
  .mark {
    width: 44px;
    height: 44px;
    margin: 0 auto 16px;
    padding: 10px;
    display: block;
    border-radius: 12px;
    background: var(--surface);
  }
  h1 {
    margin: 0;
    text-align: center;
    font-size: 1.125rem;
    font-weight: 600;
    line-height: 1.35;
  }
  .subtitle {
    margin: 8px 0 0;
    text-align: center;
    font-size: 0.875rem;
    line-height: 1.5;
    color: var(--text-muted);
  }
  form {
    margin-top: 20px;
    display: grid;
    gap: 12px;
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  input {
    width: 100%;
    padding: 10px 14px;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--surface);
    font-size: 0.875rem;
  }
  input::placeholder {
    color: var(--text-muted);
  }
  input:focus {
    border-color: var(--primary);
  }
  .code {
    text-align: center;
    font-family: ui-monospace, monospace;
    letter-spacing: 0.3em;
  }
  .hint {
    margin: 0;
    font-size: 0.75rem;
    color: var(--text-muted);
  }
  .error {
    margin: 0;
    font-size: 0.875rem;
    color: var(--danger);
  }
  .notice {
    margin: 0;
    font-size: 0.875rem;
    color: var(--success);
  }
  .primary,
  .google {
    width: 100%;
    padding: 10px 24px;
    border-radius: 12px;
    border: 0;
    font-size: 0.875rem;
    font-weight: 600;
  }
  .primary {
    background: var(--primary);
    color: #fff;
  }
  .primary:disabled,
  .google:disabled {
    opacity: 0.5;
  }
  .or {
    margin: 16px 0;
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 0.75rem;
    color: var(--text-muted);
  }
  .or span {
    flex: 1;
    height: 1px;
    background: var(--border-subtle);
  }
  .google {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    border: 1px solid var(--border);
    background: var(--surface);
    font-weight: 500;
  }
  .legal {
    margin: 16px 0 0;
    text-align: center;
    font-size: 0.6875rem;
    line-height: 1.6;
    color: var(--text-muted);
  }
  .legal button {
    padding: 0;
    border: 0;
    background: none;
    font-size: inherit;
    font-weight: 500;
    color: var(--text-muted);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .links {
    margin-top: 16px;
    display: grid;
    gap: 6px;
    text-align: center;
    font-size: 0.75rem;
    color: var(--text-muted);
  }
  .links p {
    margin: 0;
  }
  .links button {
    padding: 0;
    border: 0;
    background: none;
    font-size: inherit;
    font-weight: 500;
    color: var(--primary);
  }
  .links button:disabled {
    opacity: 0.5;
  }
</style>
