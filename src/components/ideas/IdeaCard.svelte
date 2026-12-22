<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { userPath } from '@/lib/paths'
  import { IDEA_STATUSES, ideaService, type Idea, type IdeaStatus } from '@/services/ideaService'
  import Avatar from '@/ui/Avatar.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import { STATUS } from './status'

  // One idea, its votes, and the team's answer. `moderate`: you are who answers.
  let { idea: i, moderate, onvote, ondelete, onchanged }: { idea: Idea; moderate: boolean; onvote: () => void; ondelete: () => void; onchanged: (i: Idea) => void } = $props()
  let answering = $state(false)
  let status = $state<IdeaStatus>('open')
  let reply = $state('')
  let busy = $state(false)
  const name = $derived(i.author.name || i.author.username)
  const st = $derived(STATUS[i.status])
  function answer() { status = i.status; reply = i.reply ?? ''; answering = !answering }
  async function save() {
    busy = true
    await ideaService.setStatus(i.id, status, reply).then((n) => { onchanged(n); answering = false }, failed)
    busy = false
  }
</script>

<article class="card row">
  <button class="vote col" class:on={i.voted} aria-pressed={i.voted} aria-label={t(i.voted ? 'ideaUnvote' : 'ideaVote')} title={t(i.voted ? 'ideaUnvote' : 'ideaVote')} onclick={onvote}><span class="up"><Icon name="chevron" size={18} /></span><span class="nums strong">{i.votes}</span></button>
  <div class="grow col">
    <div class="row wrap"><h3>{i.title}</h3>{#if i.status !== 'open'}<span class="tag" style:color={st.color}><Icon name={st.icon} size={13} />{t(st.label)}</span>{/if}</div>
    {#if i.body}<p class="small">{i.body}</p>{/if}
    {#if i.reply}<div class="reply"><span class="label">{t('ideaTeamReply')}</span><p class="small">{i.reply}</p></div>{/if}
    <div class="row wrap muted tiny foot">
      <a class="row by quiet" href={userPath(i.author.username ?? String(i.author.id))}><Avatar id={i.author.id} url={i.author.avatar_url} {name} size={18} /><span class="cut">{name}</span></a>
      <span class="date">{new Date(i.created_at * 1000).toLocaleDateString(i18n.language, { dateStyle: 'short' })}</span>
      {#if moderate}<button class="btn small ghost" aria-expanded={answering} onclick={answer}>{t('ideaRespond')}</button>{/if}
      {#if moderate || (i.mine && i.status === 'open')}<IconButton icon="trash" size={16} label={t('delete')} onclick={ondelete} />{/if}
    </div>
    {#if answering}
      <div class="row wrap">{#each IDEA_STATUSES as s (s)}<button class="chip" class:on={status === s} aria-pressed={status === s} onclick={() => (status = s)}><Icon name={STATUS[s].icon} size={14} />{t(STATUS[s].label)}</button>{/each}</div>
      <textarea class="input" bind:value={reply} maxlength="1000" placeholder={t('ideaReplyPlaceholder')} aria-label={t('ideaReplyPlaceholder')}></textarea>
      <div class="row end"><button class="btn ghost" onclick={() => (answering = false)}>{t('cancel')}</button><button class="btn primary" disabled={busy} onclick={save}>{t('save')}</button></div>
    {/if}
  </div>
</article>

<style>
  article { align-items: flex-start; gap: 0.9rem; }
  .vote { flex-shrink: 0; align-items: center; justify-content: center; gap: 0; width: 46px; min-height: 54px; border-radius: 14px; background: var(--fill); color: var(--muted); }
  .vote:hover { color: var(--fg); }
  .vote.on { background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); }
  .up { display: grid; rotate: -90deg; }
  p { white-space: pre-wrap; overflow-wrap: anywhere; }
  .reply { padding: 0.6rem 0.8rem; border-radius: 12px; background: var(--fill); }
  .foot { min-height: 30px; }
  .date { flex: 1 0 auto; }
  .by { gap: 0.4rem; min-width: 0; }
</style>
