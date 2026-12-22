<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  let { value = $bindable(), empty = t('language') }: { value: string; empty?: string } = $props()
  const CODES = ['en', 'ru', 'ro', 'uk', 'de', 'fr', 'es', 'it', 'pt', 'pl', 'nl', 'sv', 'cs', 'hu', 'tr', 'ja', 'zh', 'ko', 'ar', 'he', 'la']
  const names = $derived(new Intl.DisplayNames(i18n.language, { type: 'language' }))
</script>

<select class="input" aria-label={t('language')} bind:value><option value="">{empty}</option>{#each value && !CODES.includes(value) ? [value, ...CODES] : CODES as c (c)}<option value={c}>{names.of(c) ?? c}</option>{/each}</select>
