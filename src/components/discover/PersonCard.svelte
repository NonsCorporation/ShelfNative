<script lang="ts">
  import Avatar from '@/ui/Avatar.svelte'
  // A writer, director or actor.
  let { uuid, name, photo, about }: { uuid?: string; name: string; photo?: string; about?: string } = $props()
</script>

<svelte:element this={uuid ? 'a' : 'div'} class="person" href={uuid ? `/p/${uuid}` : undefined}>
  <Avatar id={uuid || name} url={photo} {name} size={92} />
  <span class="strong small clamp2">{name}</span>
  {#if about}<span class="muted tiny">{about}</span>{/if}
</svelte:element>

<style>
  .person { display: flex; flex-direction: column; align-items: center; gap: 0.15rem; padding: 0.7rem 0.3rem; border-radius: 16px; text-align: center; }
  .person > :global(:first-child) { margin-bottom: 0.45rem; }
  a.person:hover { background: var(--card); }
</style>
