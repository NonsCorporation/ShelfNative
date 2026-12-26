<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { auth } from '@/state/auth.svelte'
  import { HORIZON_ON } from '@/lib/horizon'
  import { userPath } from '@/lib/paths'
  import Avatar from '@/ui/Avatar.svelte'
  import Badges from '@/ui/Badges.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Subscription from '@/components/horizon/Subscription.svelte'
  import Banner from '@/components/profile/Banner.svelte'

  // Horizon: what it adds to a profile, and joining it.
  const me = $derived(auth.user)
</script>

{#snippet named(id: number, url: string | undefined, name: string, on: boolean, note: string)}
  <div class="card"><p class="label">{note}</p><div class="row who">{#if url?.startsWith('/horizon')}<img src={url} alt="" />{:else}<Avatar {id} {url} {name} size={38} />{/if}<span class="strong">{name}</span><Badges horizon={on} /></div></div>
{/snippet}
{#snippet framed(on: boolean, note: string)}
  <figure><div class="card frame"><Banner id={1812} color="7A2B1D">{#if on}<img class="b" src="/horizon/fireplace.jpg" alt="" />{/if}</Banner><div class="who row"><img src="/horizon/dickens.jpg" alt="" /><span class="strong">Charles Dickens</span><Badges horizon={on} /></div></div><figcaption class="muted small">{note}</figcaption></figure>
{/snippet}

{#if !HORIZON_ON}<Empty icon="compass" title={t('pageGone')} />
{:else}
  <div class="page col">
    <h1 class="row"><span class="gold g"><Icon name="horizon" size={30} /></span>Horizon</h1>
    <p class="muted">{t('horizonDesc')}</p>
    <Subscription />
    <h2>{t('horizonNameTitle')}</h2>
    <p class="muted">{t('horizonNameDesc')}</p>
    <div class="grid">
      {@render named(1889, '/horizon/chaplin.jpg', 'Charlie Chaplin', false, t('horizonNameWithout'))}
      {@render named(1889, '/horizon/chaplin.jpg', 'Charlie Chaplin', true, t('horizonNameWith'))}
      {#if me}{@render named(me.id, me.avatar_url, me.name || me.username, true, t('horizonNameYours'))}{/if}
    </div>
    <h2>{t('horizonBannerTitle')}</h2>
    <p class="muted">{t('horizonBannerDesc')}</p>
    <div class="grid">{@render framed(false, t('horizonBannerEveryone'))}{@render framed(true, t('horizonBannerHorizon'))}</div>
    {#if me}<a class="btn" href="{userPath(me.username)}/edit"><Icon name="palette" size={16} />{t('horizonEditBanner')}</a>{/if}
    <p class="center last">{t('horizonFinallyPre')} <span class="strong">{t('horizonFinallyYou')}</span> {t('horizonFinallyMid')} <em>{t('horizonFinallyGrow')}</em>.</p>
  </div>
{/if}

<style>
  .page { max-width: 760px; margin: 0 auto; gap: 0.9rem; }
  h2 { margin-top: 1.2rem; }
  .g { display: grid; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 0.9rem; }
  .who { gap: 0.55rem; margin-top: 0.5rem; }
  .who img { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; }
  figure { margin: 0; }
  figcaption { margin-top: 0.4rem; text-align: center; }
  .frame { padding: 0.5rem 0.5rem 0.9rem; }
  .frame .who { padding: 0.2rem 0.5rem 0; }
  .b { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
  .btn { align-self: flex-start; }
  .last { margin: 2rem 0 1rem; font-size: 1.1rem; }
</style>
