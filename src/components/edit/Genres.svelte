<script lang="ts" module>
  import { librarianService, type Genre } from '@/services/librarianService'
  let all: Promise<Genre[]> | undefined
  const load = () => (all ??= librarianService.listGenres().catch((e) => { all = undefined; throw e }))
</script>

<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { librarian } from '@/state/edit.svelte'
  import type { GenreSuggestion } from '@/services/librarianService'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'

  let { value = $bindable(), id }: { value: string[]; id?: string } = $props()
  let known = $state.raw<Genre[]>([])
  // Only librarians may read the list; others type.
  if (librarian()) load().then((g) => (known = g), () => {})
  let q = $state('')
  let focused = $state(false)
  const has = (n: string) => value.some((v) => v.toLowerCase() === n.toLowerCase())
  const term = $derived(q.trim().toLowerCase())
  const matches = $derived(term ? known.filter((g) => g.name.toLowerCase().includes(term) && !has(g.name)).slice(0, 8) : [])
  function add(n: string) {
    if (n.trim() && !has(n.trim())) value = [...value, n.trim()]
    q = ''
  }
  // What the server's AI thinks it is; each is taken or not.
  let ideas = $state.raw<GenreSuggestion[] | null>(null)
  let busy = $state(false)
  async function suggest() {
    busy = true
    await librarianService.suggestGenres(id!).then((x) => (ideas = x.filter((s) => s.status === 'pending')), failed)
    busy = false
  }
  async function judge(s: GenreSuggestion, yes: boolean) {
    try {
      await (yes ? librarianService.approveGenreSuggestion(s.id) : librarianService.rejectGenreSuggestion(s.id))
      ideas = ideas!.filter((x) => x !== s)
      if (yes) add(s.genre.name)
    } catch (e) {
      failed(e)
    }
  }
</script>

<div class="field">
  <span>{t('genre')}</span>
  <div class="input box">
    {#each value as g (g)}<span class="tag">{g}<button type="button" aria-label="{t('delete')}: {g}" onclick={() => (value = value.filter((x) => x !== g))}><Icon name="close" size={12} /></button></span>{/each}
    <input bind:value={q} aria-label={t('genre')} onfocus={() => (focused = true)} onblur={() => (focused = false)} onkeydown={(e) => {
      if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(q) }
      else if (e.key === 'Backspace' && !q) value = value.slice(0, -1)
    }} />
  </div>
  {#if focused && term}<div class="row wrap">{#each matches as g (g.id)}<button type="button" class="chip" onmousedown={(e) => { e.preventDefault(); add(g.name) }}>{g.name}</button>{/each}{#if !matches.some((g) => g.name.toLowerCase() === term) && !has(term)}<button type="button" class="chip" onmousedown={(e) => { e.preventDefault(); add(q) }}><Icon name="plus" size={13} />{t('genreAddNew', { name: q.trim() })}</button>{/if}</div>{/if}
  {#if id && librarian()}
    <div><button type="button" class="btn small ghost" disabled={busy} onclick={suggest}><Icon name="sparkles" size={15} />{t(busy ? 'genreSuggestLoading' : 'genreSuggestButton')}</button></div>
    {#if ideas && !ideas.length}<p class="muted small">{t('genreSuggestEmpty')}</p>{/if}
    {#each ideas ?? [] as s (s.id)}<div class="row"><span class="grow"><b class="small">{s.genre.name}</b><br /><span class="muted small">{s.reason}</span></span><IconButton icon="check" label={t('genreApprove')} onclick={() => judge(s, true)} /><IconButton icon="close" label={t('genreReject')} onclick={() => judge(s, false)} /></div>{/each}
  {/if}
</div>

<style>
  .box { display: flex; flex-wrap: wrap; gap: 0.35rem; height: auto; padding: 0.4rem 0.5rem; }
  .box input { flex: 1; min-width: 6rem; border: 0; outline: 0; background: none; color: inherit; font: inherit; }
  .tag { display: inline-flex; align-items: center; gap: 0.3rem; }
</style>
