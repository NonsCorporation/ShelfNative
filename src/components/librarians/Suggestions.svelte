<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import { app, failed, toast } from '@/state/app.svelte'
  import { page as ownPage } from '@/state/router.svelte'
  import { userPath } from '@/lib/paths'
  import { suggestionService, type Suggestion } from '@/services/suggestionService'
  import Cover from '@/ui/Cover.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import { tell } from './suggestion'

  // What readers want changed in the catalogue: applied, or turned down with a word.
  const at = ownPage()
  const STATES = { pending: 'sgPending', approved: 'sgApproved', rejected: 'sgRejected' } as const
  type State = keyof typeof STATES
  const status = $derived<State>(at.get('status') in STATES ? (at.get('status') as State) : 'pending')
  let items = $state.raw<Suggestion[] | null>(null)
  let total = $state(0)
  let busy = $state(0)
  let refusing = $state(0)
  let why = $state('')
  async function load(more = false) {
    const s = status
    if (!more) items = null
    await suggestionService.list({ status: s, limit: 50, offset: more ? items?.length : 0 }).then((r) => {
      if (s !== status) return
      items = [...(more ? (items ?? []) : []), ...r.items]
      total = r.total
    }, (e) => { failed(e); items ??= [] })
  }
  $effect(() => {
    void status
    void load()
  })
  async function settle(s: Suggestion, yes: boolean) {
    busy = s.id
    try {
      await (yes ? suggestionService.approve(s.id) : suggestionService.reject(s.id, why.trim()))
      items = items?.filter((x) => x.id !== s.id) ?? null
      total--
      refusing = 0
      why = ''
      if (yes) { toast(t('sgApplied')); app.shelfVersion++ }
    } catch (e) { failed(e) }
    busy = 0
  }
</script>

<div class="row wrap">{#each Object.entries(STATES) as [id, label] (id)}<button class="chip" class:on={status === id} aria-pressed={status === id} onclick={() => at.set({ status: id === 'pending' ? null : id })}>{t(label)}{#if status === id && items}<span class="nums">{total}</span>{/if}</button>{/each}</div>
{#if !items}<Skeleton count={3} />
{:else if !items.length}<Empty icon="check" title={t('sgNone')} />
{:else}
  {#each items as s (s.id)}
    {@const x = tell(s)}
    <article class="card col">
      <div class="row wrap"><span class="tag">{t(`act_${s.action_type}`)}</span>{#if s.user_handle}<a class="small quiet" href={userPath(s.user_handle)}>@{s.user_handle}</a>{/if}<span class="muted tiny">{new Date(s.created_at * 1000).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })}</span></div>
      <div class="row what">
        {#if x.cover}<span class="c"><Cover url={x.cover} title={x.title ?? ''} /></span>{/if}
        <div class="grow col tight">
          {#if x.removes !== undefined}<p>{t('sgRemoves', { what: x.removes })}</p>{/if}
          {#if x.title}<h3>{x.title}</h3>{/if}
          {#each x.lines as l, i (i)}<p class="muted small">{l}</p>{/each}
          {#if x.text}<p class="small text">{x.text}</p>{/if}
          <div class="row wrap">{#each x.links as l (l.to)}<a class="text-link small" href={l.to}>{l.label || t('sgOpen')}</a>{/each}</div>
        </div>
      </div>
      {#if s.note}<p class="note small">{s.note}</p>{/if}
      {#if s.status !== 'pending'}{#if s.review_note}<p class="muted small">{s.review_note}</p>{/if}
      {:else if refusing === s.id}
        <textarea class="input" bind:value={why} placeholder={t('sgReason')} aria-label={t('sgReason')}></textarea>
        <div class="row end"><button class="btn ghost" onclick={() => (refusing = 0)}>{t('cancel')}</button><button class="btn danger" disabled={!!busy} onclick={() => settle(s, false)}>{t('sgReject')}</button></div>
      {:else}<div class="row end"><button class="btn ghost" disabled={!!busy} onclick={() => { refusing = s.id; why = '' }}>{t('sgReject')}</button><button class="btn primary" disabled={!!busy} onclick={() => settle(s, true)}>{t('sgApprove')}</button></div>{/if}
    </article>
  {/each}
  {#if items.length < total}<button class="btn more" onclick={() => load(true)}>{t('loadMore')}</button>{/if}
{/if}

<style>
  .what { align-items: flex-start; gap: 0.9rem; }
  .c { width: 56px; flex-shrink: 0; }
  .tight { gap: 0.25rem; }
  .text { white-space: pre-wrap; }
  .note { padding-left: 0.8rem; border-left: 3px solid color-mix(in srgb, var(--accent) 50%, transparent); }
  .more { align-self: center; }
</style>
