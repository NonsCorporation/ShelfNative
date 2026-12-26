<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { loadLinkPreview, type LinkPreview, type LinkRef } from '@/lib/linkPreview'
  import { picture } from '@/lib/native'
  import { TYPE_META } from '@/lib/typeMeta'
  import Icon from '@/ui/Icon.svelte'
  // A SomeShelf link someone sent, as a card.
  let { link }: { link: LinkRef } = $props()
  let p = $state.raw<LinkPreview | null>(null)
  let broken = $state(false)
  $effect(() => void loadLinkPreview(link).then((r) => (p = r), () => {}))
  const what = $derived(!p ? null : p.kind === 'list' ? { icon: 'list' as const, label: t('lists') } : p.kind === 'user' ? { icon: 'person' as const, label: t('profile') } : { icon: TYPE_META[p.mediaType ?? 'book'].icon, label: t(TYPE_META[p.mediaType ?? 'book'].labelKey) })
</script>

{#if p && what}
  <a class="row" href={p.href}>
    <span class="pic" class:round={p.round}>{#if p.image && !broken}<img src={picture(p.image)} alt="" onerror={() => (broken = true)} />{:else}<Icon name={what.icon} size={20} />{/if}</span>
    <span class="grow"><span class="tiny row"><Icon name={what.icon} size={12} />{what.label}</span><span class="strong clamp2">{p.title}</span>{#if p.subtitle}<span class="tiny cut">{p.subtitle}</span>{/if}{#if p.description}<span class="tiny clamp2">{p.description}</span>{/if}</span>
  </a>
{/if}

<style>
  a { width: 270px; max-width: 100%; margin-top: 0.4rem; padding: 0.5rem; border-radius: 13px; color: var(--fg); background: var(--bg); gap: 0.7rem; }
  .pic { display: grid; place-items: center; width: 50px; height: 74px; flex-shrink: 0; overflow: hidden; border-radius: 7px; background: var(--fill); }
  .pic.round { height: 50px; border-radius: 50%; }
  img { width: 100%; height: 100%; object-fit: cover; }
  .grow > span { display: block; }
  .grow > .row { display: flex; gap: 0.25rem; }
  .grow > .clamp2 { display: -webkit-box; }
  .tiny { opacity: 0.7; }
</style>
