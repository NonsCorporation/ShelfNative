<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Logo from '@/ui/Logo.svelte'

  // What SomeShelf is, and what people ask about it.
  let open = $state(0)
</script>

<div class="page col">
  <div class="row head"><span class="accent"><Logo size={52} /></span><div><h1>{t('aboutTitle')}</h1><p class="muted">{t('aboutSubtitle')}</p></div></div>
  <p>{t('aboutIntro1')}</p>
  <p>{t('aboutIntro2')}</p>
  <h2>{t('aboutFaqTitle')}</h2>
  <div class="faq">
    {#each [1, 2, 3, 4, 5, 6, 7] as n (n)}
      <button class="row between" aria-expanded={open === n} onclick={() => (open = open === n ? 0 : n)}><span class="strong">{t(`aboutFaqQ${n}`)}</span><span class="v" class:up={open === n}><Icon name="chevron" size={16} /></span></button>
      {#if open === n}<p class="muted">{t(`aboutFaqA${n}`)}</p>{/if}
    {/each}
  </div>
  <p>{t('aboutSuggestPrompt')} <a href="/suggestions">{t('aboutSuggestLink')}</a></p>
  <p class="small"><a href="/legal/terms">{t('legalTerms')}</a> · <a href="/legal/privacy">{t('legalPrivacy')}</a></p>
</div>

<style>
  .page { max-width: 680px; margin: 0 auto; gap: 1rem; }
  .head { gap: 1rem; }
  h2 { margin-top: 0.6rem; }
  .faq button { width: 100%; min-height: 48px; text-align: left; border-top: 1px solid var(--line); }
  .faq p { padding: 0 1.5rem 1rem 0; }
  .v { display: grid; color: var(--muted); rotate: 90deg; transition: rotate 160ms ease; }
  .v.up { rotate: -90deg; }
</style>
