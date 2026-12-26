<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { auth, signedIn } from '@/state/auth.svelte'
  import { challengeTitle, conditionText, goalLabel, isGoalChallenge, typeWord } from '@/lib/challenge'
  import { navigate } from '@/state/router.svelte'
  import { challengeService } from '@/services/challengeService'
  import type { Challenge } from '@/types'
  import Icon from '@/ui/Icon.svelte'
  import Joined from './Joined.svelte'

  // A challenge, how you are doing in it, and joining it.
  let { challenge = $bindable(), friends }: { challenge: Challenge; friends?: Set<number> } = $props()
  const c = $derived(challenge)
  const goal = $derived(isGoalChallenge(c))
  const pct = $derived(c.joined && c.target ? Math.min(100, Math.round(((c.progress ?? 0) / c.target) * 100)) : null)
  let busy = $state(false)
  async function join() {
    if (!signedIn('challenge')) return
    if (goal) return navigate(`/challenge/${c.uuid}`)
    busy = true
    try {
      if (c.joined) {
        await challengeService.leaveChallenge(c.id)
        challenge = { ...c, joined: false, progress: undefined, target: undefined, completed_at: undefined, participants: Math.max(0, c.participants - 1), participant_preview: c.participant_preview.filter((p) => p.id !== auth.user?.id) }
      } else challenge = await challengeService.joinChallenge(c.id)
    } catch (e) { failed(e) }
    busy = false
  }
</script>

<div class="card">
  <a class="col grow" href="/challenge/{c.uuid}">
    <span class="row top"><span class="strong grow clamp2">{challengeTitle(t, c)}</span>
      {#if c.joined && c.completed_at}<span class="tag ok"><Icon name="check" size={13} />{t('challengeCompleted')}</span>
      {:else if c.official}<span class="tag"><Icon name="official" size={13} />{t('challengeOfficialBadge')}</span>
      {:else if c.private}<span class="tag"><Icon name="lock" size={12} />{t('challengePrivateBadge')}</span>{/if}</span>
    {#if c.creator_name && !c.official}<span class="muted tiny">{t('byCreator', { name: c.creator_name })}</span>{/if}
    {#if c.description}<span class="muted small clamp2">{c.description}</span>{/if}
    <span class="row wrap tags">
      {#if c.media_type}<span class="tag">{typeWord(t, c.media_type)}</span>{/if}
      {#if !goal}<span class="tag">{goalLabel(t, c)}</span>{/if}
      {#each c.conditions as x, i (i)}<span class="tag">{conditionText(t, x)}</span>{/each}
    </span>
  </a>
  {#if pct !== null}<div class="col bar"><span class="row between tiny nums"><span>{c.progress ?? 0} / {c.target}</span><span class="muted">{pct}%</span></span><i><b style:width="{pct}%"></b></i></div>{/if}
  <div class="row between"><span class="row"><Joined challenge={c} {friends} size={24} /><span class="muted tiny">{t('nParticipants', { n: c.participants })}</span></span>
    {#if goal || !c.private || auth.user?.id === c.created_by}<button class="btn small" class:soft={c.joined} class:primary={!c.joined} disabled={busy} onclick={join}>{goal ? t(c.target ? 'changeGoal' : 'setGoal') : t(c.joined ? 'leaveChallenge' : 'joinChallenge')}</button>{/if}</div>
</div>

<style>
  .card { display: flex; flex-direction: column; gap: 0.9rem; min-width: 0; }
  a.col { gap: 0.4rem; }
  .top { align-items: flex-start; }
  .tags { gap: 0.35rem; margin-top: 0.25rem; }
  .ok { color: var(--done); background: color-mix(in srgb, var(--done) 15%, transparent); }
  .bar { gap: 0.3rem; }
  i { height: 7px; border-radius: 9px; background: var(--fill); overflow: hidden; }
  b { display: block; height: 100%; border-radius: 9px; background: var(--accent); }
</style>
