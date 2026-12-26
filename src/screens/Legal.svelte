<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import { LEGAL_UPDATED } from '@/lib/legal'
  import privacy from '@/lib/legal/privacy.json'
  import terms from '@/lib/legal/terms.json'
  import Icon from '@/ui/Icon.svelte'

  // The terms and the privacy policy: the web version's words, in English there too.
  let { doc }: { doc?: 'terms' | 'privacy' } = $props()
  const text = $derived(doc === 'terms' ? terms : doc === 'privacy' ? privacy : null)
  const updated = $derived(new Date(LEGAL_UPDATED).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' }))
  const jump = (id: string) => document.getElementById(`legal-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
</script>

<div class="page col">
  {#if text}
    <h1>{text.title}</h1>
    <p class="muted small">{t('legalUpdated', { date: updated })}</p>
    <div class="card"><ul>{#each text.summary as s, i (i)}<li>{s}</li>{/each}</ul></div>
    <nav class="row wrap">{#each text.sections as s (s.id)}<button class="chip" onclick={() => jump(s.id)}>{s.title.replace(/^\d+\.\s*/, '')}</button>{/each}</nav>
    <!-- The app's own words, from the files above: nothing anyone else wrote. -->
    {#each text.sections as s (s.id)}<section class="rich" id="legal-{s.id}"><h2>{s.title}</h2>{#each s.body as b, i (i)}<p>{@html b}</p>{/each}</section>{/each}
  {:else}
    <h1>{t('legal')}</h1>
    {#each [['/legal/terms', 'legalTerms', 'legalTermsHint'], ['/legal/privacy', 'legalPrivacy', 'legalPrivacyHint']] as [to, title, hint] (to)}
      <a class="card row" href={to}><Icon name="notes" /><span class="grow"><span class="strong">{t(title)}</span><br /><span class="muted small">{t(hint)}</span></span><span class="go"><Icon name="chevron" size={16} /></span></a>
    {/each}
  {/if}
</div>

<style>
  .page { max-width: 720px; margin: 0 auto; gap: 1rem; }
  ul { margin: 0; padding-left: 1.2rem; display: grid; gap: 0.35rem; font-size: 0.92rem; }
  nav { gap: 0.4rem; }
  section { margin-top: 0.8rem; scroll-margin-top: 1rem; }
  .go { display: grid; color: var(--muted); }
</style>
