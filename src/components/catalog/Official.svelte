<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { auth } from '@/state/auth.svelte'
  import Switch from '@/ui/Switch.svelte'
  // Admins can publish a list, a challenge or a bingo as SomeShelf's own.
  let { checked = $bindable(false), onchange }: { checked?: boolean; onchange?: (on: boolean) => void } = $props()
</script>

{#if auth.user?.role === 'admin'}<Switch bind:checked icon="official" label={t('officialToggle')} hint={t('officialToggleHint')} {onchange} />{/if}
