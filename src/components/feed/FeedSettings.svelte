<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { FEED_BLOCKS, prefs, setPref } from '@/state/prefs.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  // What the home page shows: here and in the settings.
  const NAME = { progress: 'settingsFeedBlockProgress', challenge: 'settingsFeedBlockChallenge', stats: 'settingsFeedBlockStats', trending: 'settingsFeedBlockTrending', discover: 'settingsFeedBlockDiscover' } as const
</script>

<div class="col">
  <div class="row between wrap"><div><p class="strong">{t('settingsFeedDefaultTab')}</p><p class="muted small">{t('settingsFeedDefaultTabHint')}</p></div><Tabs value={prefs.feedTab} options={[{ id: 'foryou', label: t('feedTabForYou') }, { id: 'friends', label: t('feedTabFriends') }]} onpick={(v) => setPref('feedTab', v)} /></div>
  <div class="row between wrap"><div><p class="strong">{t('settingsFeedOrder')}</p><p class="muted small">{t(prefs.feedOrder === 'relevance' ? 'settingsFeedOrderRelevanceHint' : 'settingsFeedOrderChronologicalHint')}</p></div><Tabs value={prefs.feedOrder} options={[{ id: 'relevance', label: t('feedOrderRelevance') }, { id: 'chronological', label: t('feedOrderChronological') }]} onpick={(v) => setPref('feedOrder', v)} /></div>
  <hr />
  {#each FEED_BLOCKS as b (b)}<label class="row between"><span>{t(NAME[b])}</span><input type="checkbox" role="switch" checked={prefs.feedBlocks[b]} onchange={(e) => setPref('feedBlocks', { ...prefs.feedBlocks, [b]: e.currentTarget.checked })} /></label>{/each}
</div>

<style>.col { gap: 1.1rem; } .row > div { max-width: 30rem; }</style>
