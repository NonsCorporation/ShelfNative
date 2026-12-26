<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, failed } from '@/state/app.svelte'
  import { signedIn } from '@/state/auth.svelte'
  import { IDEA_STATUSES, ideaService, type Idea, type IdeaSort, type IdeaStatus } from '@/services/ideaService'
  import Empty from '@/ui/Empty.svelte'
  import Search from '@/ui/Search.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import IdeaCard from '@/components/ideas/IdeaCard.svelte'
  import { STATUS } from '@/components/ideas/status'

  // What people wish SomeShelf had: voted on, and answered by the team.
  let q = $state('')
  let sort = $state<IdeaSort>('top')
  let status = $state<IdeaStatus | ''>('')
  let ideas = $state.raw<Idea[] | null>(null)
  let total = $state(0)
  let moderate = $state(false)
  let page = 1
  let turn = 0
  let more = $state(false)
  async function load(next = 1) {
    const mine = next === 1 ? ++turn : turn
    try {
      const r = await ideaService.listIdeas({ q, status, sort, page: next })
      if (mine !== turn) return
      const had = next === 1 ? [] : (ideas ?? [])
      ideas = [...had, ...r.ideas.filter((n) => !had.some((h) => h.id === n.id))]
      total = r.total
      moderate = r.can_moderate
      page = next
    } catch (e) {
      if (mine !== turn) return
      failed(e)
      ideas ??= []
    }
  }
  $effect(() => {
    void [q, sort, status]
    const timer = setTimeout(() => load(), ideas ? 250 : 0)
    return () => clearTimeout(timer)
  })
  const swap = (i: Idea) => (ideas = ideas?.map((x) => (x.id === i.id ? i : x)) ?? null)

  let title = $state('')
  let body = $state('')
  let typing = $state(false)
  let busy = $state(false)
  async function post() {
    if (!title.trim() || busy || !signedIn()) return
    busy = true
    try {
      const made = await ideaService.createIdea(title.trim(), body.trim())
      title = body = ''
      typing = false
      if ((!status || status === 'open') && !q.trim()) { ideas = [made, ...(ideas ?? [])]; total++ }
    } catch (e) { failed(e) }
    busy = false
  }
  async function vote(i: Idea) {
    if (!signedIn()) return
    swap({ ...i, voted: !i.voted, votes: i.votes + (i.voted ? -1 : 1) })
    await ideaService.setVote(i.id, !i.voted).then(swap, (e) => (swap(i), failed(e)))
  }
  async function drop(i: Idea) {
    if (!(await ask({ title: t('ideaDeleteTitle'), message: t('ideaDeleteText'), confirm: t('delete'), danger: true }))) return
    await ideaService.deleteIdea(i.id).then(() => { ideas = ideas?.filter((x) => x.id !== i.id) ?? null; total-- }, failed)
  }
</script>

<div class="page col">
  <h1>{t('siteSuggestionsTitle')}</h1>
  <form class="card col" onsubmit={(e) => { e.preventDefault(); void post() }}>
    <input class="input" bind:value={title} maxlength="120" placeholder={t('ideaTitlePlaceholder')} aria-label={t('ideaTitlePlaceholder')} onfocus={() => (typing = true)} />
    {#if typing || title || body}
      <textarea class="input" bind:value={body} maxlength="2000" placeholder={t('ideaBodyPlaceholder')} aria-label={t('ideaBodyPlaceholder')}></textarea>
      <div class="row end"><button class="btn primary" disabled={!title.trim() || busy}>{t('ideaPost')}</button></div>
    {/if}
  </form>
  <div class="row wrap"><div class="grow find"><Search bind:value={q} placeholder={t('ideaSearch')} /></div><Tabs value={sort} options={[{ id: 'top', label: t('ideaSortTop') }, { id: 'new', label: t('ideaSortNew') }]} onpick={(s) => (sort = s)} /></div>
  <div class="scroll-x"><button class="chip" class:on={!status} aria-pressed={!status} onclick={() => (status = '')}>{t('ideaStatusAll')}</button>{#each IDEA_STATUSES as s (s)}<button class="chip" class:on={status === s} aria-pressed={status === s} onclick={() => (status = s)}>{t(STATUS[s].label)}</button>{/each}</div>
  {#if !ideas}<Skeleton count={4} />
  {:else if !ideas.length}<Empty icon="bulb" title={t(q.trim() || status ? 'ideaNoMatch' : 'ideaEmpty')} />
  {:else}
    {#each ideas as i (i.id)}<IdeaCard idea={i} {moderate} onvote={() => vote(i)} ondelete={() => drop(i)} onchanged={swap} />{/each}
    {#if ideas.length < total}<button class="btn more" disabled={more} onclick={async () => { more = true; await load(page + 1); more = false }}>{t('ideaMore')}</button>{/if}
  {/if}
</div>

<style>
  .page { max-width: 720px; margin: 0 auto; gap: 1rem; }
  .find { min-width: 200px; }
  .more { align-self: center; }
</style>
