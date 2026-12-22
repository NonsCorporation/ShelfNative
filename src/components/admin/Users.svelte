<script lang="ts">
  import { failed, toast } from '@/state/app.svelte'
  import { auth } from '@/state/auth.svelte'
  import { page as ownPage } from '@/state/router.svelte'
  import { userPath } from '@/lib/paths'
  import { searchPanelUsers, setPanelUserRoles, type AdminPanelUser } from '@/services/horizonAdminService'
  import Avatar from '@/ui/Avatar.svelte'
  import Badges from '@/ui/Badges.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Search from '@/ui/Search.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'

  // Who may do what. Admins only, and in English, as on the web.
  const at = ownPage()
  let q = $state(at.get('q'))
  let users = $state.raw<AdminPanelUser[] | null>(null)
  let busy = $state(0)
  let turn = 0
  $effect(() => {
    const s = q
    const timer = setTimeout(async () => {
      const mine = ++turn
      at.set({ q: s.trim() || null })
      const r = await searchPanelUsers(s)
      if (mine !== turn) return
      if (r.ok) users = r.users
      else { failed(new Error(r.error)); users ??= [] }
    }, users ? 300 : 0)
    return () => clearTimeout(timer)
  })
  async function role(u: AdminPanelUser, name: string) {
    busy = u.id
    const r = await setPanelUserRoles(u.id, u.roles.includes(name) ? u.roles.filter((x) => x !== name) : [...u.roles, name])
    busy = 0
    if (!r.ok) return failed(new Error(r.error))
    users = users?.map((x) => (x.id === u.id ? r.user : x)) ?? null
    toast(`${u.username}: ${r.user.roles.join(', ') || 'no extra roles'}`)
  }
</script>

<Search bind:value={q} placeholder="Username, email, name or id" />
<h2>{q.trim() ? 'Results' : 'Newest accounts'}</h2>
{#if !users}<Skeleton count={4} />{:else if !users.length}<Empty icon="people" title="No users found" />
{:else}
  <div class="col">
    {#each users as u (u.id)}
      <div class="card row wrap">
        <Avatar id={u.id} name={u.name} size={40} />
        <div class="grow info">
          <div class="row wrap tight"><a class="strong quiet" href={userPath(u.username)}>{u.name}</a><Badges horizon={u.horizon} /><span class="muted small">@{u.username} · #{u.id}</span>{#each u.roles as r (r)}<span class="tag">{r}</span>{/each}{#if u.banned}<span class="tag bad">banned</span>{/if}{#if u.deleted}<span class="tag">deleted</span>{/if}</div>
          <p class="muted small cut">{u.email}</p>
        </div>
        {#if u.id === auth.user?.id}<span class="muted small">you</span>
        {:else if !u.deleted}<div class="row">{#each ['librarian', 'admin'] as r (r)}<button class="btn small" class:danger={u.roles.includes(r)} disabled={busy === u.id} onclick={() => role(u, r)}>{u.roles.includes(r) ? 'Remove' : 'Make'} {r}</button>{/each}</div>{/if}
      </div>
    {/each}
  </div>
{/if}
<p class="muted small">Anyone can be made a librarian by an admin. Giving or taking away the admin role needs a super admin, and nobody can change their own roles.</p>

<style>
  .info { min-width: 200px; }
  .tight { gap: 0.4rem; }
</style>
