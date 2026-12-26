<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { listFriendships } from '@/services/friendshipService'
  import { searchUsers, type UserHit } from '@/services/userService'
  import Avatar from '@/ui/Avatar.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Search from '@/ui/Search.svelte'
  // Finding people: your friends until you type a name. `picked`: several, instead of one.
  let { me, picked, onpick, inside = [], busy = false }: { me: number; picked?: UserHit[]; onpick: (u: UserHit) => void; inside?: number[]; busy?: boolean } = $props()
  let query = $state('')
  let friends = $state.raw<UserHit[]>([])
  let hits = $state.raw<UserHit[] | null>(null)
  $effect(() => void listFriendships('friends', me).then((l) => (friends = l.map((f) => ({ id: f.userId, username: f.username, name: f.name, avatarUrl: f.avatarUrl })))))
  $effect(() => {
    const q = query.trim()
    if (!q) return void (hits = null)
    let gone = false
    const wait = setTimeout(() => void searchUsers(q, 20).then((r) => gone || (hits = r.filter((u) => u.id !== me))), 250)
    return () => ((gone = true), clearTimeout(wait))
  })
</script>

<div class="col">
  {#if picked?.length}<div class="row wrap">{#each picked as u (u.id)}<button type="button" class="chip" onclick={() => onpick(u)}><Avatar id={u.id} url={u.avatarUrl} name={u.name} size={20} />{u.name}<Icon name="close" size={13} /></button>{/each}</div>{/if}
  <Search bind:value={query} placeholder={t('chatSearchPeople')} autofocus />
  <div class="found">
    {#each hits ?? friends as u (u.id)}
      {@const there = inside.includes(u.id)}
      <button type="button" class="row" disabled={there || busy} onclick={() => onpick(u)}><Avatar id={u.id} url={u.avatarUrl} name={u.name} size={38} /><span class="grow"><span class="strong cut">{u.name}</span><span class="muted small cut">@{u.username}</span></span>{#if there}<span class="muted tiny">{t('chatAlreadyIn')}</span>{:else if picked?.some((p) => p.id === u.id)}<span class="accent"><Icon name="done" /></span>{/if}</button>
    {:else}{#if hits}<p class="muted small center">{t('chatNoPeople')}</p>{/if}{/each}
  </div>
</div>

<style>
  .found { min-height: 180px; }
  .found .row { width: 100%; padding: 0.45rem; border-radius: 13px; text-align: left; }
  .found .row:hover:not(:disabled) { background: var(--fill); }
  .found .grow > span { display: block; }
  p { padding: 2rem 0; }
</style>
