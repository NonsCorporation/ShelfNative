<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { toast } from '@/state/app.svelte'
  import { auth, refreshUser } from '@/state/auth.svelte'
  import { navigate } from '@/state/router.svelte'
  import { bannerStored, hslToHex, textOn } from '@/lib/bannerColor'
  import { COUNTRIES } from '@/lib/countries'
  import { HORIZON_ON, isHorizon } from '@/lib/horizon'
  import { BIO_MAX, buildProfilePatch, formFromAccount, NAME_MAX, type ProfileForm, type Visibility } from '@/lib/profile'
  import { isAutoUsername, sanitizeUsername, usernameError, USERNAME_MAX_LENGTH, type UsernameError } from '@/lib/username'
  import { removeAvatar, removeBanner, renewSession, suggestUsername, updateMyProfile, uploadAvatar, uploadBanner } from '@/services/profileService'
  import Avatar from '@/ui/Avatar.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Popover from '@/ui/Popover.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import Banner from './Banner.svelte'
  import CropDialog from './CropDialog.svelte'

  // Your name, picture and banner. `welcome`: the step after signing up.
  let { welcome = false, ondone }: { welcome?: boolean; ondone: (username: string) => void } = $props()
  const user = auth.user!
  const ERR: Record<UsernameError, string> = { required: 'usernameErrRequired', short: 'usernameErrShort', long: 'usernameErrLong', start: 'usernameErrStart', chars: 'usernameErrChars', reserved: 'usernameErrReserved', idLike: 'usernameErrIdLike' }
  const SWATCHES = [0, 28, 140, 190, 225, 285].map((h) => bannerStored(hslToHex(`hsl(${h} 55% 40%)`)))
  const PICTURES = ['image/gif', 'image/jpeg', 'image/png', 'image/webp']

  // svelte-ignore state_referenced_locally
  let form = $state<ProfileForm>({ ...formFromAccount(user), ...(welcome ? { username: '' } : {}) })
  const keep = isAutoUsername(user.username) ? '' : user.username
  const username = $derived(form.username || keep)
  let nameBad = $state('')
  let userBad = $state('')
  let bad = $state('')
  let busy = $state(false)
  let rolling = $state(false)

  // A picture chosen, or `null` for none: undefined leaves what is there.
  type Pick = { blob: Blob; url: string } | null | undefined
  let photo = $state.raw<Pick>()
  let banner = $state.raw<Pick>()
  let cropping = $state('')
  let auto = $state('')
  const shown = $derived(photo === undefined ? user.avatar_url : photo?.url)
  const shownBanner = $derived(banner === undefined ? user.banner_url : banner?.url)
  const picked = (blob: Blob) => ({ blob, url: URL.createObjectURL(blob) })
  $effect(() => () => [photo?.url, banner?.url, cropping].forEach((u) => u && URL.revokeObjectURL(u)))
  const file = (e: Event) => {
    const el = e.currentTarget as HTMLInputElement
    const f = el.files?.[0]
    el.value = ''
    return f
  }
  function onPhoto(e: Event) {
    const f = file(e)
    if (f?.type.startsWith('image/')) cropping = URL.createObjectURL(f)
  }
  function onBanner(e: Event) {
    const f = file(e)
    if (!f) return
    if (!PICTURES.includes(f.type)) return toast(t('bannerImageType'))
    if (f.size > 8 * 1024 * 1024) return toast(t('bannerImageTooLarge'))
    banner = picked(f)
  }
  async function roll() {
    rolling = true
    const n = await suggestUsername().catch(() => null)
    rolling = false
    if (n) form.username = n
    userBad = n ? '' : t('editProfileDiceFailed')
  }
  async function send() {
    if (photo || (photo === null && user.avatar_url)) {
      if (!(await (photo ? uploadAvatar(photo.blob) : removeAvatar())).ok) return (bad = t('editProfilePhotoFailed'))
    }
    if (banner || (banner === null && user.banner_url)) {
      const r = await (banner ? uploadBanner(banner.blob) : removeBanner())
      if (!r.ok) return (bad = r.error || t('editProfileBannerFailed'))
    }
    const r = await updateMyProfile(buildProfilePatch({ ...form, username }, user))
    if (!r.ok) {
      if (r.field === 'username') userBad = r.status === 409 ? t('usernameErrTaken') : r.error
      else if (r.field === 'first_name' || r.field === 'last_name') nameBad = r.error
      else bad = r.error || t('editProfileSaveFailed')
      return
    }
    if (username !== user.username) await renewSession()
    await refreshUser()
    ondone(username)
  }
  async function save(e: Event) {
    e.preventDefault()
    bad = nameBad = ''
    const u = usernameError(username)
    if (u) return void (userBad = t(ERR[u]))
    if (!form.firstName.trim()) return void (nameBad = t('editProfileFirstNameRequired'))
    busy = true
    await send().catch(() => (bad = t('editProfileSaveFailed')))
    busy = false
  }
  const seen = $derived([{ id: 'public', label: t('visibilityEveryone'), icon: 'globe' }, { id: 'friends', label: t('visibilityFriends'), icon: 'people' }, { id: 'private', label: t('visibilityNobody'), icon: 'lock' }] as const)
</script>

{#snippet visibility(value: Visibility, set: (v: Visibility) => void)}<Tabs {value} options={seen} onpick={set} />{/snippet}

<form class="col" onsubmit={save}>
  {#if !welcome}
    <Banner id={user.id} color={form.bannerColor} photo={shown} image={shownBanner} bind:auto>
      <div class="paint">
        <Popover label={t('bannerEdit')} icon="palette" class="btn glass" width={290}>
          <div class="col colours">
            <div class="row wrap">
              <button type="button" class="auto" class:on={!form.bannerColor} title={t('bannerColorAutoHint')} style:background={auto} style:color={textOn(auto)} onclick={() => (form.bannerColor = '')}>{t('bannerColorAuto')}</button>
              {#each SWATCHES as c (c)}<button type="button" class="dot" class:on={form.bannerColor === c} aria-label="#{c}" style:background="#{c}" onclick={() => (form.bannerColor = c)}></button>{/each}
              <label class="dot any" class:on={!!form.bannerColor && !SWATCHES.includes(form.bannerColor)} title={t('bannerCustomColor')}><input type="color" aria-label={t('bannerCustomColor')} value="#{form.bannerColor || '6768AB'}" oninput={(e) => (form.bannerColor = bannerStored(e.currentTarget.value))} /></label>
            </div>
            {#if HORIZON_ON}
              {#if isHorizon(user.horizon)}<label class="btn soft"><Icon name="image" size={16} />{t('bannerUploadImage')}<input type="file" accept={PICTURES.join(',')} hidden onchange={onBanner} /></label>
                {#if shownBanner}<button type="button" class="btn danger" onclick={() => (banner = null)}><Icon name="trash" size={16} />{t('bannerRemoveImage')}</button>{/if}
              {:else}<button type="button" class="btn soft" onclick={() => navigate('/horizon')}><Icon name="horizon" size={16} />{t('bannerHorizonOnly')}</button>{/if}
            {/if}
          </div>
        </Popover>
      </div>
    </Banner>
  {/if}
  <div class="row photo" class:over={!welcome}>
    <span class="pic">
      <Avatar id={user.id} url={shown} name={user.name} size={92} />
      <label class="cam" title={t('editProfileChangePhoto')}><Icon name="camera" size={17} /><input type="file" accept="image/*" aria-label={t('editProfileChangePhoto')} hidden onchange={onPhoto} /></label>
    </span>
    <div class="grow"><p class="strong">{t('editProfilePhoto')}</p><p class="muted small">{t('editProfilePhotoHint')}</p></div>
    {#if shown}<button type="button" class="btn small" onclick={() => (photo = null)}>{t('editProfileResetPhoto')}</button>{/if}
  </div>
  <div class="two">
    <label class="field"><span>{t('authFirstName')}</span><input class="input" maxlength={NAME_MAX} autocomplete="given-name" bind:value={form.firstName} oninput={() => (nameBad = '')} /></label>
    <label class="field"><span>{t('authLastName')}</span><input class="input" maxlength={NAME_MAX} autocomplete="family-name" bind:value={form.lastName} /></label>
  </div>
  {#if nameBad}<p class="bad small">{nameBad}</p>{/if}
  <div class="field">
    <label class="label" for="ep-user">{t('editProfileUsername')}</label>
    <div class="row"><div class="input at grow"><span class="muted">@</span><input id="ep-user" value={form.username} placeholder={keep || 'username'} maxlength={USERNAME_MAX_LENGTH} autocapitalize="none" autocomplete="off" spellcheck="false" oninput={(e) => {
      const v = sanitizeUsername(e.currentTarget.value)
      form.username = e.currentTarget.value = v
      const bad = v && !v.endsWith('_') ? usernameError(v) : null
      userBad = bad ? t(ERR[bad]) : ''
    }} /></div><button type="button" class="btn soft dice" disabled={rolling || busy} title={t('editProfileDice')} aria-label={t('editProfileDice')} onclick={roll}><Icon name="dice" size={19} /></button></div>
    <p class="small" class:bad={!!userBad} class:muted={!userBad}>{userBad || (!form.username && keep ? t('editProfileUsernameKeep', { username: keep }) : t('editProfileUsernameHint'))}</p>
  </div>
  <div class="field">
    <div class="row between wrap"><label class="label" for="ep-bio">{t('bio')} · <span class="nums">{form.bio.length}/{BIO_MAX}</span></label>{@render visibility(form.bioVisibility, (v) => (form.bioVisibility = v))}</div>
    <textarea id="ep-bio" class="input" rows="3" maxlength={BIO_MAX} placeholder={t('editProfileBioPlaceholder')} bind:value={form.bio}></textarea>
  </div>
  <div class="field">
    <div class="row between wrap"><label class="label" for="ep-country">{t('editProfileLocation')}</label>{@render visibility(form.locationVisibility, (v) => (form.locationVisibility = v))}</div>
    <div class="two">
      <select id="ep-country" class="input" bind:value={form.country}><option value="">{t('editProfileCountry')}</option>{#each COUNTRIES as c (c)}<option>{c}</option>{/each}</select>
      <input class="input" maxlength="80" placeholder={t('editProfileCity')} aria-label={t('editProfileCity')} bind:value={form.city} />
    </div>
  </div>
  {#if bad}<p class="bad" role="alert">{bad}</p>{/if}
  <div class="row end"><button class="btn primary" disabled={busy || !!userBad}>{t(busy ? 'saving' : welcome ? 'welcomeContinue' : 'save')}</button></div>
</form>
{#if cropping}<CropDialog src={cropping} onpick={(b) => ((photo = picked(b)), (cropping = ''))} onClose={() => (cropping = '')} />{/if}

<style>
  form { gap: 1.15rem; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 0.8rem; }
  .photo { gap: 1rem; }
  .over { margin-top: -3.6rem; padding: 0 1.2rem; z-index: 1; align-items: flex-end; }
  .pic { position: relative; display: block; flex-shrink: 0; border-radius: 50%; box-shadow: 0 0 0 5px var(--bg); background: var(--bg); }
  .cam { position: absolute; right: -4px; bottom: -4px; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; color: var(--bg); background: var(--accent); box-shadow: 0 0 0 3px var(--bg); }
  .paint { position: absolute; right: 0.8rem; top: 0.8rem; }
  .paint :global(.glass) { color: #fff; background: rgb(0 0 0 / 0.42); border-color: transparent; }
  .colours { gap: 0.8rem; padding: 0.4rem; }
  .auto { height: 30px; padding: 0 0.8rem; border-radius: 99px; font-size: 0.8rem; font-weight: 600; }
  .dot { width: 30px; height: 30px; border-radius: 50%; }
  .on { box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--accent); }
  .any { position: relative; overflow: hidden; background: conic-gradient(#f43f5e, #f59e0b, #84cc16, #06b6d4, #6366f1, #d946ef, #f43f5e); }
  .any input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; }
  .at { display: flex; align-items: center; gap: 0.2rem; }
  .at input { flex: 1; min-width: 0; border: 0; padding: 0; outline: none; background: none; font: inherit; color: inherit; }
  .dice { width: 38px; min-height: 38px; padding: 0; }
  @container screen (max-width: 520px) { .two { grid-template-columns: 1fr; } .over { padding: 0 0.4rem; } .over > .grow { display: none; } .over { justify-content: space-between; } }
</style>
