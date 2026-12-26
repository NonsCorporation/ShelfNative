<script lang="ts">
  import { auth } from '@/state/auth.svelte'
  import type { Challenge } from '@/types'
  import Avatar from '@/ui/Avatar.svelte'
  // Who takes part: you first, then friends, then others.
  let { challenge: c, friends = new Set(), size = 26 }: { challenge: Challenge; friends?: Set<number>; size?: number } = $props()
  const who = $derived.by(() => {
    const me = auth.user
    const others = c.participant_preview.filter((p) => p.id !== me?.id).sort((a, b) => Number(friends.has(b.id)) - Number(friends.has(a.id)))
    const mine = me && (c.joined || c.participant_preview.some((p) => p.id === me.id)) ? [{ id: me.id, name: me.name || me.username, avatar_url: me.avatar_url }] : []
    return [...mine, ...others].slice(0, 4)
  })
</script>

{#if who.length}<span class="who">{#each who as p (p.id)}<span title={p.name}><Avatar id={p.id} url={p.avatar_url} name={p.name} {size} /></span>{/each}{#if c.participants > who.length}<span class="tiny muted strong">+{c.participants - who.length}</span>{/if}</span>{/if}

<style>
  .who { display: flex; align-items: center; }
  .who > span:has(:global(img, svg)) { border-radius: 50%; border: 2px solid var(--bg); margin-right: -8px; }
  .who > span:last-child:not(:has(:global(img, svg))) { margin-left: 14px; }
</style>
