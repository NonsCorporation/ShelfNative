<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { challengeTitle, isGoalChallenge } from '@/lib/challenge'
  import type { Challenge } from '@/types'
  import Icon from '@/ui/Icon.svelte'
  // A challenge as a shield: violet for the site's own, silver for the others; its dashed edge closes once it is done.
  let { challenge: c }: { challenge: Challenge } = $props()
</script>

<a href="/challenge/{c.uuid}" title={challengeTitle(t, c)} class:official={c.official}>
  {#if c.official}<Icon name="official" size={14} />{/if}
  <span class="clamp3">{challengeTitle(t, c)}</span>
  {#if c.target}<b class="nums">{c.progress ?? 0}/{c.target}{#if c.completed_at}{' '}✓{/if}</b>{:else if isGoalChallenge(c)}<b>{t('setGoal')}</b>{/if}
</a>

<style>
  a { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.2rem; width: 92px; height: 108px; padding: 0.4rem 0.5rem 1.6rem; flex-shrink: 0; text-align: center; color: #fff; font-size: 0.7rem; font-weight: 650; line-height: 1.2; background: linear-gradient(135deg, #9aa0ad, #3a3d44); clip-path: polygon(0 0, 100% 0, 100% 68%, 50% 100%, 0 68%); border-radius: 12px 12px 0 0; transition: translate 140ms ease; }
  a:hover { translate: 0 -3px; }
  .official { background: linear-gradient(135deg, #7c4dff, #2b1a66); }
  b { font-size: 0.68rem; opacity: 0.88; }
</style>
