<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, copy, failed } from '@/state/app.svelte'
  import { auth, signedIn } from '@/state/auth.svelte'
  import { back } from '@/state/router.svelte'
  import { SITE_URL } from '@/lib/api'
  import { challengeTitle, conditionText, goalLabel, isGoalChallenge, typeWord } from '@/lib/challenge'
  import { showDate } from '@/lib/dates'
  import { getFriendUsers } from '@/services/activityService'
  import { challengeService } from '@/services/challengeService'
  import type { Challenge } from '@/types'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import ChallengeDialog from '@/components/challenges/ChallengeDialog.svelte'
  import Joined from '@/components/challenges/Joined.svelte'

  // One challenge: what it asks, who is in, how far you are.
  let { id }: { id: string } = $props()
  let c = $state.raw<Challenge | null>(null)
  let ready = $state(false)
  let editing = $state(false)
  let setting = $state(false)
  let goal = $state('')
  let busy = $state(false)
  let friends = $state.raw(new Set<number>())
  $effect(() => void challengeService.getChallenge(id).then((r) => ((c = r), (ready = true)), () => (ready = true)))
  $effect(() => {
    const u = auth.user
    if (u) void getFriendUsers({ id: u.id, name: u.name || u.username, handle: u.username, uuid: u.uuid, avatar: u.avatar_url, role: u.role, horizon: false }).then((m) => (friends = new Set(m.keys())), () => {})
  })
  const own = $derived(!!c && !!auth.user && (auth.user.id === c.created_by || (c.official && auth.user.role === 'admin')))
  const yearly = $derived(!!c && isGoalChallenge(c))
  const pct = $derived(c?.joined && c.target ? Math.min(100, Math.round(((c.progress ?? 0) / c.target) * 100)) : null)
  const unix = (n: number) => (n ? showDate(new Date(n * 1000).toISOString().slice(0, 10)) : '…')
  async function run(f: () => Promise<Challenge>) {
    if (!signedIn('challenge')) return
    busy = true
    await f().then((r) => ((c = r), (setting = false)), failed)
    busy = false
  }
  const join = () => run(async () => (c!.joined ? (await challengeService.leaveChallenge(c!.id), { ...c!, joined: false, progress: undefined, target: undefined, completed_at: undefined }) : challengeService.joinChallenge(c!.id)))
  async function remove() {
    if (await ask({ title: `${t('delete')} “${c!.title}”?`, message: t('challengeDeleteText') })) await challengeService.deleteChallenge(c!.id).then(back, failed)
  }
</script>

{#if c}
  <div class="page col">
    <div class="row top">
      <div class="grow col head">
        <span class="muted small row"><Icon name="trophy" size={16} />{t('challenges')}</span>
        <h1>{challengeTitle(t, c)}</h1>
        {#if c.creator_name && !c.official}<span class="muted small">{t('byCreator', { name: c.creator_name })}</span>{/if}
      </div>
      <IconButton icon="link" label={t('copyLink')} onclick={() => copy(`${SITE_URL}/challenge/${c!.uuid}`)} />
      {#if own}<IconButton icon="pencil" label={t('editChallenge')} onclick={() => (editing = true)} /><IconButton icon="trash" label={t('delete')} danger onclick={remove} />{/if}
    </div>
    {#if c.description}<p>{c.description}</p>{/if}
    <div class="row wrap tags">
      {#if c.official}<span class="tag"><Icon name="official" size={13} />{t('challengeOfficialBadge')}</span>{/if}
      {#if c.private}<span class="tag"><Icon name="lock" size={12} />{t('challengePrivateBadge')}</span>{/if}
      {#if c.media_type}<span class="tag">{typeWord(t, c.media_type)}</span>{/if}
      {#if !yearly}<span class="tag">{t('goal')}: {goalLabel(t, c)}</span>{/if}
      {#if c.start_date || c.end_date}<span class="tag">{unix(c.start_date)} – {unix(c.end_date)}</span>{/if}
      {#each c.conditions as x, i (i)}{#if x.href}<a class="tag accent" href={x.href}>{conditionText(t, x)}</a>{:else}<span class="tag">{conditionText(t, x)}</span>{/if}{/each}
    </div>
    <div class="card col mine">
      {#if yearly && (setting || !pct && !c.target)}
        <span class="strong">{t('yourGoal')}</span>
        <form class="row" onsubmit={(e) => { e.preventDefault(); void run(() => challengeService.setChallengeGoal(c!.id, Number(goal))) }}><input class="input n" type="number" min="1" placeholder="30" aria-label={t('yourGoal')} bind:value={goal} /><span class="muted grow">{t('books')}</span><button class="btn primary" disabled={busy || !(Number(goal) > 0)}>{t('setGoal')}</button></form>
      {:else}
        {#if pct !== null}
          <div class="row between"><span class="big nums">{c.progress ?? 0}<span class="muted"> / {c.target}</span></span><span class="muted nums">{pct}%</span></div>
          <i><b style:width="{pct}%" class:done={!!c.completed_at}></b></i>
          {#if c.completed_at}<span class="small ok row"><Icon name="trophy" size={16} />{t('challengeCompleted')}</span>{/if}
        {/if}
        <div class="row wrap">
          {#if yearly}<button class="btn soft" onclick={() => ((goal = String(c!.target ?? '')), (setting = true))}>{t('changeGoal')}</button>{/if}
          {#if c.joined || (!yearly && (!c.private || own))}<button class="btn" class:primary={!c.joined} disabled={busy} onclick={join}>{t(c.joined ? 'leaveChallenge' : 'joinChallenge')}</button>{/if}
        </div>
      {/if}
    </div>
    <div class="row"><Joined challenge={c} {friends} size={34} /><span class="muted small">{t('nParticipants', { n: c.participants })}</span></div>
  </div>
  {#if editing}<ChallengeDialog challenge={c} onsaved={(r) => (c = r)} onClose={() => (editing = false)} />{/if}
{:else if ready}<Empty icon="trophy" title={t('itemNotFound')} />{:else}<Skeleton count={4} />{/if}

<style>
  .page { max-width: 640px; margin: 0 auto; gap: 1.2rem; }
  .top { align-items: flex-start; }
  .head { gap: 0.3rem; }
  .tags { gap: 0.4rem; }
  .mine { gap: 0.8rem; padding: 1.2rem; }
  .n { width: 110px; }
  .big { font-size: 1.8rem; font-weight: 680; }
  .big span { font-size: 1.1rem; font-weight: 450; }
  i { height: 10px; border-radius: 9px; background: var(--fill); overflow: hidden; }
  b { display: block; height: 100%; border-radius: 9px; background: var(--accent); }
  .done { background: var(--done); }
  .ok { color: var(--done); }
</style>
