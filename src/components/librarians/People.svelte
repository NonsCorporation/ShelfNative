<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, failed, toast } from '@/state/app.svelte'
  import { page as ownPage } from '@/state/router.svelte'
  import { librarianService, type PersonSummary } from '@/services/librarianService'
  import Avatar from '@/ui/Avatar.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Search from '@/ui/Search.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import PersonEditor from '@/components/edit/PersonEditor.svelte'

  // Authors, directors, actors: find, correct, and make one of two.
  const at = ownPage()
  let q = $state(at.get('q'))
  let found = $state.raw<PersonSummary[] | null>(null)
  let dup = $state.raw<PersonSummary | null>(null)
  let editing = $state.raw<PersonSummary | null | undefined>()
  let turn = 0
  async function look() {
    const mine = ++turn
    const s = q.trim()
    at.set({ q: s || null })
    const got = s ? await librarianService.searchPeople(s).catch((e) => (failed(e), [])) : null
    if (mine === turn) found = got
  }
  $effect(() => {
    void q
    const timer = setTimeout(look, 300)
    return () => clearTimeout(timer)
  })
  async function keep(p: PersonSummary) {
    if (!dup || !(await ask({ title: t('merge'), message: `${dup.name} → ${p.name}`, confirm: t('merge'), danger: true }))) return
    await librarianService.mergePeople(p.uuid, dup.uuid).then(() => { dup = null; toast(t('mergedToast')); void look() }, failed)
  }
</script>

<div class="row"><div class="grow"><Search bind:value={q} placeholder={t('searchAuthorsPlaceholder')} /></div><button class="btn soft" onclick={() => (editing = null)}><Icon name="plus" size={16} />{t('addAuthor')}</button></div>
{#if dup}<div class="card row"><p class="grow small"><span class="strong">{t('duplicateLabel')}: {dup.name}</span><br /><span class="muted">{t('mergeAuthorsHint')}</span></p><button class="btn small" onclick={() => (dup = null)}>{t('clearSelection')}</button></div>{/if}
{#if q.trim() && !found}<Skeleton count={5} />
{:else if !found}<Empty icon="search" title={t('searchToBegin')} />
{:else if !found.length}<Empty icon="search" title={t('noResults')} />
{:else}
  <div class="list">
    {#each found as p (p.uuid)}
      <div class="row item" class:dup={dup?.uuid === p.uuid}>
        <a class="row grow" href="/p/{p.uuid}"><Avatar id={p.id} url={p.photo_url} name={p.name} size={42} /><span class="grow"><span class="strong cut block">{p.name}</span><span class="muted small">{[t('creditsCount', { n: p.credit_count }), p.birth_year].filter(Boolean).join(' · ')}</span></span></a>
        {#if !dup}<IconButton icon="merge" label={t('selectDuplicate')} onclick={() => (dup = p)} />{:else if dup.uuid !== p.uuid}<button class="btn small" title={t('mergeInto')} onclick={() => keep(p)}>{t('keepLabel')}</button>{/if}
        <IconButton icon="pencil" label={t('edit')} onclick={() => (editing = p)} />
      </div>
    {/each}
  </div>
{/if}
{#if editing !== undefined}<PersonEditor person={editing} onClose={() => (editing = undefined)} onsaved={() => { editing = undefined; void look() }} />{/if}

<style>
  .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 0.2rem 1.4rem; }
  .item { padding: 0.4rem 0; }
  .dup { opacity: 0.5; }
  .block { display: block; }
</style>
