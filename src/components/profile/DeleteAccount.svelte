<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { auth, logout } from '@/state/auth.svelte'
  import { navigate } from '@/state/router.svelte'
  import { toast } from '@/state/app.svelte'
  import { SITE_URL } from '@/lib/api'
  import { openUrl } from '@/lib/native'
  import { deleteAccount, DeleteAccountError } from '@/services/authService'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'

  // The settings row and the dialog behind it. Deleting asks for the username to be typed, and for the password where
  // the account has one.
  const ERRORS: Record<string, string> = { wrong_password: 'deleteAccountWrongPassword', subscription_active: 'deleteAccountSubscription' }

  let open = $state(false)
  let username = $state('')
  let password = $state('')
  let error = $state('')
  let busy = $state(false)
  const ready = $derived(!!auth.user && username.trim().toLowerCase() === auth.user.username.toLowerCase() && (!auth.user.has_password || password !== ''))

  function close() {
    if (busy) return
    open = false
    username = password = error = ''
  }

  async function submit(e?: Event) {
    e?.preventDefault()
    if (!ready || busy) return
    busy = true
    error = ''
    try {
      await deleteAccount(username.trim(), password)
    } catch (err) {
      error = t((err instanceof DeleteAccountError && ERRORS[err.code]) || 'deleteAccountFailed')
      busy = false
      return
    }
    // The server has ended the session; signing out also forgets what the app kept for offline use.
    await logout()
    navigate('/')
    toast(t('deleteAccountDone'))
  }
</script>

<button class="bad" onclick={() => (open = true)}><Icon name="trash" /><span class="grow"><span class="strong">{t('deleteAccount')}</span><span class="muted small">{t('deleteAccountHint')}</span></span></button>

{#if open && auth.user}
  <Dialog title={t('deleteAccount')} compact onClose={close} action={{ label: t(busy ? 'deleting' : 'deleteAccountConfirm'), run: () => submit(), disabled: busy || !ready }}>
    <form class="col" onsubmit={submit}>
      <p>{t('deleteAccountWarning')} <button type="button" class="more" onclick={() => openUrl(`${SITE_URL}/legal/delete-account`)}>{t('deleteAccountDetails')}</button></p>
      <label class="col">
        <span class="field-label">{t('deleteAccountTypeUsername', { username: auth.user.username })}</span>
        <input class="filled" bind:value={username} autocomplete="off" autocapitalize="none" spellcheck="false" />
      </label>
      {#if auth.user.has_password}
        <label class="col">
          <span class="field-label">{t('deleteAccountPassword')}</span>
          <input class="filled" type="password" bind:value={password} autocomplete="current-password" />
        </label>
      {/if}
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <button type="submit" hidden aria-label={t('deleteAccountConfirm')}></button>
    </form>
  </Dialog>
{/if}

<style>
  form { gap: 1.1rem; }
  label { gap: 0.4rem; }
  .more { display: inline; min-height: 0; padding: 0; color: var(--accent); }
  .error { color: var(--danger, #e5484d); }
</style>
