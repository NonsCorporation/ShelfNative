<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, failed } from '@/state/app.svelte'
  import { auth, signedIn } from '@/state/auth.svelte'
  import { ago } from '@/lib/dates'
  import { userPath } from '@/lib/paths'
  import { addComment, addReviewComment, deleteComment, getComments, getReviewComments, type FeedComment } from '@/services/commentService'
  import Avatar from '@/ui/Avatar.svelte'
  import Badges from '@/ui/Badges.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import TextMenu from './TextMenu.svelte'

  // The talk under a post or a review: answers go under what they answer, three deep.
  let { post, review, focus = false, oncount }: { post?: number; review?: number; focus?: boolean; oncount?: (n: number) => void } = $props()
  let all = $state.raw<FeedComment[]>([])
  let loading = $state(true)
  let text = $state('')
  let to = $state<FeedComment | null>(null)
  let busy = $state(false)
  let field = $state<HTMLTextAreaElement>()
  $effect(() => {
    void (review ? getReviewComments(review) : getComments(post!)).then((c) => ((all = c), (loading = false)), () => (loading = false))
  })
  const roots = $derived(all.filter((c) => c.parent_id === null || !all.some((p) => p.id === c.parent_id)))
  const under = (id: number) => all.filter((c) => c.parent_id === id)
  const changed = (next: FeedComment[]) => ((all = next), oncount?.(next.length))

  async function send() {
    const body = text.trim()
    if (!body || busy || !signedIn()) return
    busy = true
    try {
      const made = await (review ? addReviewComment(review, body, to?.id) : addComment(post!, body, to?.id))
      changed([...all, made])
      text = ''
      to = null
    } catch (e) {
      failed(e)
    }
    busy = false
  }
  async function remove(c: FeedComment) {
    if (!(await ask({ title: `${t('delete')}?`, message: c.body.slice(0, 140) }))) return
    const gone = new Set([c.id])
    for (let n = 0; n !== gone.size; ) {
      n = gone.size
      for (const x of all) if (x.parent_id !== null && gone.has(x.parent_id)) gone.add(x.id)
    }
    await deleteComment(c.id).then(() => changed(all.filter((x) => !gone.has(x.id))), failed)
  }
  const reply = (c: FeedComment) => ((to = c), field?.focus())
</script>

{#snippet node(c: FeedComment, depth: number)}
  <div class="one">
    <a href={userPath(c.author.username)}><Avatar id={c.author.id} url={c.author.avatar_url} name={c.author.name} size={30} /></a>
    <div class="grow">
      <div class="row head"><a class="strong small" href={userPath(c.author.username)}>{c.author.name}</a><Badges horizon={c.author.horizon} /><span class="muted tiny">{ago(c.created_at)}</span><span class="grow"></span><TextMenu text={c.body} onreply={() => reply(c)} ondelete={auth.user?.id === c.author.id ? () => remove(c) : undefined} /></div>
      <p class="text">{c.body}</p>
      <button class="muted tiny strong" onclick={() => reply(c)}>{t('reply')}</button>
    </div>
  </div>
  <div class="under" class:flat={depth > 1}>{#each under(c.id) as r (r.id)}{@render node(r, depth + 1)}{/each}</div>
{/snippet}

<div class="comments">
  {#if !loading}{#each roots as c (c.id)}{@render node(c, 0)}{/each}{/if}
  {#if auth.user}
    {#if to}<div class="row small to"><span class="muted">{t('replyingTo')} <span class="accent">@{to.author.username}</span></span><IconButton icon="close" size={14} label={t('cancel')} onclick={() => (to = null)} /></div>{/if}
    <form class="row" onsubmit={(e) => (e.preventDefault(), send())}>
      <Avatar id={auth.user.id} url={auth.user.avatar_url} name={auth.user.name} size={30} />
      <!-- svelte-ignore a11y_autofocus -->
      <textarea class="input grow" rows="1" bind:this={field} bind:value={text} autofocus={focus} placeholder={t(to ? 'writeReply' : 'writeComment')} onkeydown={(e) => e.key === 'Enter' && !e.shiftKey && !e.isComposing && (e.preventDefault(), send())}></textarea>
      <IconButton icon="send" label={t('post')} pressed={!!text.trim()} onclick={send} />
    </form>
  {/if}
</div>

<style>
  .comments { display: flex; flex-direction: column; gap: 0.2rem; }
  .one { display: flex; gap: 0.7rem; padding: 0.4rem 0; }
  .head { gap: 0.4rem; min-height: 24px; }
  .head :global(.dots) { width: 26px; height: 24px; }
  .text { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 0.93rem; }
  .under { margin-left: 14px; padding-left: 28px; border-left: 1.5px solid var(--line); }
  .under:empty { display: none; }
  .flat { margin-left: 0; padding-left: 0; border: 0; }
  form { margin-top: 0.5rem; align-items: flex-end; }
  textarea { min-height: 36px; max-height: 160px; field-sizing: content; padding: 0.45rem 0.9rem; border-radius: 18px; resize: none; }
  .to { margin: 0.4rem 0 -0.3rem 42px; gap: 0.2rem; }
</style>
