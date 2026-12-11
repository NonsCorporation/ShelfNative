<script lang="ts">
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { fade, fly } from 'svelte/transition';
  import { auth, type AuthResult } from '$lib/auth.svelte';
  import { t } from '$lib/i18n.svelte';
  import ShelfLogo from '$lib/ShelfLogo.svelte';

  // The same sign-in as the web client's LoginModal — email/username + password,
  // account creation with an emailed code, password reset, Google — laid out as
  // a native screen: a hero with the mark on top, a bottom sheet with the form.
  type Mode = 'login' | 'signup' | 'confirm' | 'forgot' | 'reset';

  const SITE = 'https://someshelf.com';

  let mode = $state<Mode>('login');
  let busy = $state(false);
  let error = $state('');
  let notice = $state('');
  let showPassword = $state(false);

  let identifier = $state('');
  let email = $state('');
  let password = $state('');
  let name = $state('');
  let surname = $state('');
  let code = $state('');

  // A Google sign-in that bounced back with an error is shown like any other.
  const shownError = $derived(error || auth.googleError);
  const working = $derived(busy || auth.exchanging);

  function go(next: Mode, msg = '') {
    mode = next;
    error = '';
    notice = msg;
    password = '';
    code = '';
    showPassword = false;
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
  const social = $derived(mode === 'login' || mode === 'signup');
</script>

{#snippet eye()}
  <button
    type="button"
    class="eye"
    aria-label={showPassword ? 'Hide password' : 'Show password'}
    onclick={() => (showPassword = !showPassword)}
  >
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      {#if showPassword}
        <path d="M3 3l18 18M10.6 10.6a3 3 0 004.2 4.2M9.9 5.1A9.8 9.8 0 0112 5c5 0 8.5 4.5 9.5 7a13 13 0 01-3.2 4.4M6.1 6.1C3.9 7.7 2.5 10.2 2.5 12c1 2.5 4.5 7 9.5 7 1.5 0 2.9-.4 4.1-1" />
      {:else}
        <path d="M2.5 12C3.5 9.5 7 5 12 5s8.5 4.5 9.5 7c-1 2.5-4.5 7-9.5 7S3.5 14.5 2.5 12z" />
        <circle cx="12" cy="12" r="3" />
      {/if}
    </svg>
  </button>
{/snippet}

<main>
  <div class="glow" aria-hidden="true"></div>

  <header class="hero" class:compact={mode !== 'login'}>
    {#if mode !== 'login'}
      <button type="button" class="back" aria-label={t('authBack')} onclick={() => go('login')} in:fade={{ duration: 150 }}>
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </button>
    {/if}
    <span class="mark"><ShelfLogo /></span>
    {#key mode}
      <div class="heading" in:fly={{ y: 8, duration: 220 }}>
        <h1>{title}</h1>
        {#if subtitle}<p>{subtitle}</p>{/if}
      </div>
    {/key}
  </header>

  <section class="sheet">
    {#key mode}
      <form onsubmit={submit} in:fly={{ y: 12, duration: 220 }}>
        {#if mode === 'login'}
          <div class="group">
            <label class="field">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" /></svg>
              <input bind:value={identifier} placeholder={t('authEmailOrUsername')} autocomplete="username" autocapitalize="none" autocorrect="off" enterkeyhint="next" required />
            </label>
            <label class="field">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8.5 11V8a3.5 3.5 0 017 0v3" /></svg>
              <input bind:value={password} type={showPassword ? 'text' : 'password'} placeholder={t('authPassword')} autocomplete="current-password" enterkeyhint="go" required />
              {@render eye()}
            </label>
          </div>
        {/if}

        {#if mode === 'signup'}
          <div class="group">
            <div class="split">
              <label class="field">
                <input bind:value={name} placeholder={t('authFirstName')} autocomplete="given-name" enterkeyhint="next" />
              </label>
              <label class="field">
                <input bind:value={surname} placeholder={t('authLastName')} autocomplete="family-name" enterkeyhint="next" />
              </label>
            </div>
            <label class="field">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="3" /><path d="M4 7.5l8 6 8-6" /></svg>
              <input bind:value={email} type="email" placeholder={t('authEmail')} autocomplete="email" autocapitalize="none" autocorrect="off" enterkeyhint="next" required />
            </label>
            <label class="field">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8.5 11V8a3.5 3.5 0 017 0v3" /></svg>
              <input bind:value={password} type={showPassword ? 'text' : 'password'} placeholder={t('authPassword')} autocomplete="new-password" minlength="6" enterkeyhint="go" required />
              {@render eye()}
            </label>
          </div>
          <p class="hint">{t('authPasswordHint')}</p>
        {/if}

        {#if mode === 'confirm' || mode === 'reset'}
          <div class="group">
            <label class="field">
              <input class="code" bind:value={code} placeholder={t('authCode')} inputmode="numeric" autocomplete="one-time-code" enterkeyhint={mode === 'reset' ? 'next' : 'go'} required />
            </label>
            {#if mode === 'reset'}
              <label class="field">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5" /><path d="M8.5 11V8a3.5 3.5 0 017 0v3" /></svg>
                <input bind:value={password} type={showPassword ? 'text' : 'password'} placeholder={t('authNewPassword')} autocomplete="new-password" minlength="6" enterkeyhint="go" required />
                {@render eye()}
              </label>
            {/if}
          </div>
          {#if mode === 'reset'}<p class="hint">{t('authPasswordHint')}</p>{/if}
        {/if}

        {#if mode === 'forgot'}
          <div class="group">
            <label class="field">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="3" /><path d="M4 7.5l8 6 8-6" /></svg>
              <input bind:value={email} type="email" placeholder={t('authEmail')} autocomplete="email" autocapitalize="none" autocorrect="off" enterkeyhint="go" required />
            </label>
          </div>
        {/if}

        {#if shownError}<p class="msg error" role="alert" in:fade={{ duration: 150 }}>{shownError}</p>{/if}
        {#if notice}<p class="msg ok" in:fade={{ duration: 150 }}>{notice}</p>{/if}

        <button type="submit" class="btn primary" disabled={working}>
          {#if working}<span class="spinner" aria-hidden="true"></span>{/if}
          {working ? t('authWorking') : submitLabel}
        </button>

        {#if mode === 'login'}
          <button type="button" class="text" onclick={() => go('forgot')}>{t('authForgot')}</button>
        {:else if mode === 'confirm'}
          <button type="button" class="text" disabled={busy} onclick={resend}>{t('authResend')}</button>
        {/if}
      </form>
    {/key}

    {#if social}
      <div class="or"><span></span>{t('authOr')}<span></span></div>
      <button type="button" class="btn google" onclick={() => auth.google()} disabled={working}>
        <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.7-.4-3.9z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.7-.4-3.9z" />
        </svg>
        {t('authContinueGoogle')}
      </button>

      <p class="switch">
        {#if mode === 'login'}
          {t('authNoAccount')} <button type="button" onclick={() => go('signup')}>{t('authSignUp')}</button>
        {:else}
          {t('authHaveAccount')} <button type="button" onclick={() => go('login')}>{t('authSignIn')}</button>
        {/if}
      </p>

      <p class="legal">
        {t('authAgreePre')}
        <button type="button" onclick={() => openUrl(`${SITE}/legal/terms`)}>{t('authAgreeTerms')}</button>
        {t('authAgreeAnd')}
        <button type="button" onclick={() => openUrl(`${SITE}/legal/privacy`)}>{t('authAgreePrivacy')}</button>.
      </p>
    {/if}
  </section>
</main>

<style>
  /* Native-feel basics: no text selection or callouts on chrome, instant taps. */
  main {
    position: relative;
    height: 100dvh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
    touch-action: manipulation;
  }
  input {
    -webkit-user-select: text;
    user-select: text;
  }

  .glow {
    position: absolute;
    inset: 0 0 auto 0;
    height: 62%;
    pointer-events: none;
    background:
      radial-gradient(120% 70% at 50% -10%, rgba(103, 104, 171, 0.42), transparent 70%),
      radial-gradient(60% 40% at 85% 25%, rgba(103, 104, 171, 0.14), transparent 70%);
  }

  /* ── Hero ─────────────────────────────────────────────────────────────── */
  .hero {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    padding: calc(var(--safe-top) + 24px) 28px 20px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 20px;
    text-align: center;
    overflow: hidden;
  }
  .hero.compact {
    flex: 0 0 auto;
    justify-content: flex-end;
    gap: 14px;
    padding-top: calc(var(--safe-top) + 56px);
  }
  .mark {
    width: 84px;
    height: 84px;
    padding: 20px;
    flex: none;
    border-radius: 26px;
    background: linear-gradient(160deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.03));
    border: 1px solid var(--border);
    box-shadow: 0 12px 40px rgba(103, 104, 171, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.08);
    transition: width 0.25s, height 0.25s, padding 0.25s, border-radius 0.25s;
  }
  .compact .mark {
    width: 56px;
    height: 56px;
    padding: 13px;
    border-radius: 18px;
  }
  .heading h1 {
    margin: 0;
    font-size: 1.6rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.2;
  }
  .compact .heading h1 {
    font-size: 1.35rem;
  }
  .heading p {
    margin: 8px auto 0;
    max-width: 30ch;
    font-size: 0.9rem;
    line-height: 1.5;
    color: var(--text-muted);
  }
  .back {
    position: absolute;
    left: 8px;
    top: calc(var(--safe-top) + 8px);
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--text);
    transition: background 0.15s;
  }
  .back:active {
    background: var(--surface-active);
  }

  /* ── Bottom sheet ─────────────────────────────────────────────────────── */
  .sheet {
    position: relative;
    flex: none;
    max-height: 100%;
    overflow-y: auto;
    padding: 24px 20px calc(var(--safe-bottom) + 16px);
    border-radius: 28px 28px 0 0;
    border-top: 1px solid var(--border);
    background: var(--container);
    box-shadow: 0 -20px 60px rgba(0, 0, 0, 0.4);
  }
  form {
    display: grid;
    gap: 12px;
  }

  /* iOS-style inset group: one rounded block, hairlines between rows. */
  .group {
    overflow: hidden;
    border-radius: 16px;
    background: var(--input);
    border: 1px solid var(--border-subtle);
  }
  .group > :global(* + *) {
    border-top: 1px solid var(--border-subtle);
  }
  .split {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .split > .field + .field {
    border-left: 1px solid var(--border-subtle);
  }
  .field {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 54px;
    padding: 0 14px;
  }
  .field:focus-within {
    background: rgba(103, 104, 171, 0.1);
  }
  .field svg:not(.eye svg) {
    flex: none;
    width: 20px;
    height: 20px;
    fill: none;
    stroke: var(--text-muted);
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .field:focus-within svg:not(.eye svg) {
    stroke: var(--primary);
  }
  input {
    flex: 1;
    min-width: 0;
    height: 54px;
    padding: 0;
    border: 0;
    background: transparent;
    font-size: 1rem;
  }
  input::placeholder {
    color: var(--text-muted);
  }
  .code {
    text-align: center;
    font-family: ui-monospace, monospace;
    font-size: 1.25rem;
    letter-spacing: 0.35em;
  }
  .eye {
    flex: none;
    width: 36px;
    height: 36px;
    margin-right: -6px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--text-muted);
  }
  .eye:active {
    background: var(--surface-active);
  }

  .hint {
    margin: -4px 4px 0;
    font-size: 0.78rem;
    color: var(--text-muted);
  }
  .msg {
    margin: 0 4px;
    font-size: 0.88rem;
    line-height: 1.4;
  }
  .error {
    color: var(--danger);
  }
  .ok {
    color: var(--success);
  }

  /* ── Buttons ──────────────────────────────────────────────────────────── */
  .btn {
    width: 100%;
    height: 54px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    border: 0;
    border-radius: 16px;
    font-size: 1rem;
    font-weight: 600;
    transition: transform 0.12s, opacity 0.15s, filter 0.15s;
  }
  .btn:active:not(:disabled) {
    transform: scale(0.975);
    filter: brightness(1.12);
  }
  .btn:disabled {
    opacity: 0.55;
  }
  .primary {
    background: linear-gradient(180deg, #7576bd, var(--primary));
    color: #fff;
    box-shadow: 0 8px 24px rgba(103, 104, 171, 0.4);
  }
  .google {
    margin-top: 0;
    border: 1px solid var(--border);
    background: var(--surface-active);
    font-weight: 500;
  }
  .text {
    justify-self: center;
    padding: 8px 12px;
    border: 0;
    background: none;
    color: var(--primary);
    font-size: 0.9rem;
    font-weight: 500;
  }
  .text:active {
    opacity: 0.6;
  }
  .text:disabled {
    opacity: 0.5;
  }
  .spinner {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 2.5px solid rgba(255, 255, 255, 0.35);
    border-top-color: #fff;
    animation: spin 0.7s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .or {
    margin: 14px 0;
    display: flex;
    align-items: center;
    gap: 14px;
    font-size: 0.78rem;
    color: var(--text-muted);
  }
  .or span {
    flex: 1;
    height: 1px;
    background: var(--border-subtle);
  }
  .switch {
    margin: 16px 0 0;
    text-align: center;
    font-size: 0.9rem;
    color: var(--text-muted);
  }
  .switch button,
  .legal button {
    padding: 0;
    border: 0;
    background: none;
    font-size: inherit;
    font-weight: 600;
    color: var(--primary);
  }
  .legal {
    margin: 14px 8px 0;
    text-align: center;
    font-size: 0.72rem;
    line-height: 1.6;
    color: var(--text-muted);
  }
  .legal button {
    font-weight: 500;
    color: var(--text-muted);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  /* Keyboard up / short screens: drop the hero's decoration so the form fits. */
  @media (max-height: 640px) {
    .hero {
      gap: 12px;
      padding-top: calc(var(--safe-top) + 12px);
    }
    .mark {
      width: 56px;
      height: 56px;
      padding: 13px;
      border-radius: 18px;
    }
    .heading p {
      display: none;
    }
    .compact {
      padding-top: calc(var(--safe-top) + 52px);
    }
  }
</style>
