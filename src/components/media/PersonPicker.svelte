<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { librarianService, type PersonSummary } from '@/services/librarianService'
  import Avatar from '@/ui/Avatar.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Search from '@/ui/Search.svelte'

  // Finding an author, director or actor, or adding one the catalog does not know.
  let { current, onpick }: { current?: string; onpick: (p: PersonSummary) => void } = $props()
  let q = $state('')
  let found = $state.raw<PersonSummary[]>([])
  let looked = $state('')
  $effect(() => {
    const term = q.trim()
    if (!term) return void (found = [])
    const timer = setTimeout(() => void librarianService.searchPeople(term).then((r) => ((found = r), (looked = term)), () => (found = [])), 250)
    return () => clearTimeout(timer)
  })
  const pick = (p: PersonSummary) => ((q = ''), onpick(p))
  const create = () => librarianService.createPerson({ name: q.trim() }).then(pick, failed)
</script>

<div class="picker">
  {#if current}<span class="small strong">{current}</span>{/if}
  <Search bind:value={q} placeholder={t('searchAuthorsPlaceholder')} />
  {#if q.trim()}
    {#each found.slice(0, 8) as p (p.uuid)}
      <button class="row one" onclick={() => pick(p)}><Avatar id={p.uuid} url={p.photo_url} name={p.name} size={32} /><span class="grow"><span class="strong small">{p.name}</span><br /><span class="muted tiny">{t('creditsCount', { n: p.credit_count })}</span></span></button>
    {/each}
    {#if looked === q.trim() && !found.some((p) => p.name.toLowerCase() === looked.toLowerCase())}<button class="row one accent small" onclick={create}><Icon name="plus" size={16} />{t('createAndLink', { name: looked })}</button>{/if}
  {/if}
</div>

<style>
  .picker { display: flex; flex-direction: column; gap: 0.3rem; }
  .one { padding: 0.35rem 0.5rem; margin: 0 -0.5rem; border-radius: 11px; text-align: left; line-height: 1.25; }
  .one:hover { background: var(--fill); }
</style>
