<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import type { CuratedListDiscoverEntry } from '@/types'
  import Avatar from '@/ui/Avatar.svelte'
  import Cover from '@/ui/Cover.svelte'
  import Icon from '@/ui/Icon.svelte'
  // Someone's list, with its first covers fanned out.
  let { list }: { list: CuratedListDiscoverEntry } = $props()
  const covers = $derived((list.cover_urls ?? []).slice(0, 3))
</script>

<a class="card list" href="/list/{list.uuid}">
  <span class="fan">{#each covers as c, i (i)}<span style:--i={i - (covers.length - 1) / 2}><Cover url={c} title={list.title} /></span>{/each}</span>
  <span class="strong clamp2">{list.title}</span>
  <span class="row muted tiny">
    {#if list.official}<Icon name="official" size={15} /><span class="grow cut">SomeShelf</span>{:else if list.owner_username}<Avatar id={list.user_id} url={list.owner_avatar_url} name={list.owner_name} size={18} /><span class="grow cut">{list.owner_name || list.owner_username}</span>{:else}<span class="grow"></span>{/if}
    <span class="nums">{t('itemsCount', { count: list.count })}</span>
  </span>
</a>

<style>
  .list { display: flex; flex-direction: column; gap: 0.5rem; padding: 0.9rem; }
  .fan { display: flex; justify-content: center; height: 124px; padding-top: 0.6rem; overflow: hidden; }
  .fan > span { width: 78px; flex-shrink: 0; margin: 0 -16px; transform: rotate(calc(var(--i) * 8deg)) translateY(calc(max(var(--i), -1 * var(--i)) * 9px)); transform-origin: 50% 130%; transition: transform 200ms ease; }
  .list:hover .fan > span { transform: rotate(calc(var(--i) * 13deg)) translateY(calc(max(var(--i), -1 * var(--i)) * 9px)); }
  .strong { min-height: 2.5em; line-height: 1.25; }
  .row { gap: 0.4rem; }
</style>
