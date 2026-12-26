<script lang="ts">
  import type { Snippet } from 'svelte'
  import { t } from '@/state/i18n.svelte'
  import Icon, { type IconName } from '@/ui/Icon.svelte'
  // A titled part of a page.
  let { title, icon, hint, more, aside, children }: { title: string; icon?: IconName; hint?: string; more?: string; aside?: Snippet; children: Snippet } = $props()
</script>

<section>
  <div class="row between wrap">
    <div><h2 class="row">{#if icon}<Icon name={icon} size={18} />{/if}{title}</h2>{#if hint}<p class="muted small">{hint}</p>{/if}</div>
    <div class="row">{@render aside?.()}{#if more}<a class="small strong accent" href={more}>{t('seeAll')}</a>{/if}</div>
  </div>
  {@render children()}
</section>

<style>
  section { display: flex; flex-direction: column; gap: 0.8rem; min-width: 0; }
  h2 { gap: 0.5rem; }
  h2 :global(svg) { color: var(--accent); }
</style>
