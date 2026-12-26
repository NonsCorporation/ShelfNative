<script lang="ts">
  import { i18n, setLanguage, t, type Language } from '@/state/i18n.svelte'
  import { ask, failed, toast } from '@/state/app.svelte'
  import { auth, logout } from '@/state/auth.svelte'
  import { prefs, setPref, THEMES, type Theme } from '@/state/prefs.svelte'
  import { navigate } from '@/state/router.svelte'
  import { MEDIA_LANG_OPTIONS } from '@/lib/mediaLangs'
  import { isMobile } from '@/lib/platform'
  import { canUpdate } from '@/lib/native'
  import UpdateSection from './UpdateSection.svelte'
  import DeleteAccount from './DeleteAccount.svelte'
  import { libraryService } from '@/services/libraryService'
  import Icon from '@/ui/Icon.svelte'
  import Switch from '@/ui/Switch.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import FeedSettings from '@/components/feed/FeedSettings.svelte'

  // The app itself: how it looks, its language, what the home page shows, and your library as a whole.
  const THEME: Record<Theme, [string, string, string]> = { system: ['themeSystem', '#fbfaf7', '#121214'], light: ['themeLight', '#fbfaf7', '#1d1d1b'], paper: ['themePaper', '#f4ecd8', '#3b2f20'], dark: ['themeDark', '#121214', '#e8e6e1'], night: ['themeNight', '#000', '#d6d5d2'] }
  const LANGS: { id: Language; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'ru', label: 'Русский' }, { id: 'ro', label: 'Română' }]
  let wiping = $state(false)
  async function wipe() {
    if (!(await ask({ title: t('deleteLibrary'), message: t('deleteLibraryConfirm1'), confirm: t('continue'), danger: true }))) return
    if (!(await ask({ title: t('deleteLibraryFinalTitle'), message: t('deleteLibraryConfirm2'), confirm: t('deleteLibraryConfirmAction'), danger: true }))) return
    wiping = true
    await libraryService.wipeLibrary().then(() => (toast(t('libraryDeleted')), navigate('/library')), failed)
    wiping = false
  }
</script>

<div class="col all">
  <section class="card col">
    <h2>{t('settingsTheme')}</h2>
    <div class="themes" role="radiogroup" aria-label={t('settingsTheme')}>
      {#each THEMES as id (id)}{@const [name, a, b] = THEME[id]}
        <button role="radio" aria-checked={prefs.theme === id} class:on={prefs.theme === id} onclick={() => setPref('theme', id)}><i style:background={id === 'system' ? `linear-gradient(135deg, ${a} 50%, ${b} 50%)` : a} style:color={b}>{#if id !== 'system'}Aa{/if}</i><span class="small">{t(name)}</span></button>
      {/each}
    </div>
    <Switch checked={prefs.animations} label={t('animations')} onchange={(v) => setPref('animations', v)} />
    {#if !isMobile}<Switch checked={prefs.notifications} label={t('notifyMe')} hint={t('notifyMeHint')} onchange={(v) => setPref('notifications', v)} />{/if}
  </section>
  <section class="card col">
    <div class="row between wrap"><h2>{t('language')}</h2><Tabs value={i18n.language} options={LANGS} onpick={setLanguage} /></div>
    <div class="row between wrap"><div class="say"><p class="strong">{t('mediaLang')}</p><p class="muted small">{t('mediaLangHint')}</p></div><select class="input lang" aria-label={t('mediaLang')} value={prefs.mediaLang} onchange={(e) => setPref('mediaLang', e.currentTarget.value)}><option value="">{t('mediaLangDefault')}</option>{#each MEDIA_LANG_OPTIONS as l (l.code)}<option value={l.code}>{l.label}</option>{/each}</select></div>
  </section>
  {#if auth.user}
    <section class="card col"><h2>{t('settingsFeedLayout')}</h2><FeedSettings /></section>
    <section class="card col things">
      <button onclick={() => navigate('/library?add=import')}><Icon name="upload" /><span class="grow"><span class="strong">{t('settingsImport')}</span><span class="muted small">{t('settingsImportHint')}</span></span></button>
      <button onclick={() => navigate('/library?add=export')}><Icon name="download" /><span class="grow"><span class="strong">{t('exportLibrary')}</span><span class="muted small">{t('exportHint')}</span></span></button>
      <button class="bad" disabled={wiping} onclick={wipe}><Icon name="trash" /><span class="grow"><span class="strong">{t(wiping ? 'deleting' : 'deleteLibrary')}</span><span class="muted small">{t('deleteLibraryHint')}</span></span></button>
      <DeleteAccount />
      <button onclick={logout}><Icon name="logout" /><span class="strong">{t('logout')}</span></button>
    </section>
  {/if}
  {#if canUpdate}<UpdateSection />{/if}
</div>

<style>
  .all { gap: 1rem; }
  section { gap: 1.1rem; }
  .themes { display: grid; grid-template-columns: repeat(5, 1fr); gap: 0.6rem; }
  .themes button { display: grid; gap: 0.35rem; justify-items: center; color: var(--muted); }
  .themes i { display: grid; place-items: center; width: 100%; height: 58px; border-radius: 14px; border: 1px solid var(--line); font-style: normal; font-weight: 640; font-size: 1.1rem; }
  .themes .on { color: var(--fg); font-weight: 600; }
  .themes .on i { box-shadow: 0 0 0 2px var(--accent); border-color: transparent; }
  .say { max-width: 26rem; }
  .lang { width: 190px; }
  .things { gap: 0; padding: 0.4rem; }
  .things :global(> button) { display: flex; align-items: center; gap: 0.9rem; padding: 0.75rem 0.8rem; border-radius: 13px; text-align: left; }
  .things :global(> button:hover) { background: var(--fill); }
  .things :global(.grow > span) { display: block; }
</style>
