<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import type { CuratedListDiscoverEntry } from '@/types'
  import Avatar from '@/ui/Avatar.svelte'
  import Fan from '@/ui/Fan.svelte'
  import Icon from '@/ui/Icon.svelte'
  // Someone's list, with its first covers fanned out.
  let { list }: { list: CuratedListDiscoverEntry } = $props()
  const covers = $derived((list.cover_urls ?? []).slice(0, 3))
</script>

<a class="card list" href="/list/{list.uuid}">
  <Fan covers={covers.length ? covers : [undefined]} title={list.title} />
  <span class="strong clamp2">{list.title}</span>
  <span class="row muted tiny">
    {#if list.official}<Icon name="official" size={15} /><span class="grow cut">SomeShelf</span>{:else if list.owner_username}<Avatar id={list.user_id} url={list.owner_avatar_url} name={list.owner_name} size={18} /><span class="grow cut">{list.owner_name || list.owner_username}</span>{:else}<span class="grow"></span>{/if}
    <span class="nums">{t('itemsCount', { n: list.count })}</span>
  </span>
</a>

<style>
  .list { display: flex; flex-direction: column; gap: 0.5rem; padding: 0.9rem; }
  .strong { min-height: 2.5em; line-height: 1.25; }
  .row { gap: 0.4rem; }
</style>
