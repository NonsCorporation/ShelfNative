<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed, toast } from '@/state/app.svelte'
  import { change, librarian } from '@/state/edit.svelte'
  import { librarianService as api, type Credit, type CreditRole } from '@/services/librarianService'
  import type { MediaItem } from '@/types'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Avatar from '@/ui/Avatar.svelte'
  import PersonPicker from '@/components/media/PersonPicker.svelte'

  // Who made it and who is in it.
  let { item, onchange }: { item: MediaItem; onchange: () => void } = $props()
  const ref = $derived(item.uuid ?? item.id)
  const main = $derived(item.type === 'book' ? 'author' : 'director')
  let roles = $state.raw<CreditRole[]>([])
  let credits = $state.raw<Credit[]>([])
  let role = $state('')
  let character = $state('')
  let finding = $state(false)
  const load = () => api.getCredits(item.id).then((c) => (credits = c), () => {})
  $effect(() => {
    void load()
    api.getCreditRoles().then((all) => { roles = all.filter((r) => r.kinds.includes(item.type)); role ||= roles[0]?.role ?? '' }, () => {})
  })
  const say = (r: string) => { const k = `role_${r}`, v = t(k); return v === k ? r : v }
  async function add(uuid: string) {
    const r = await change(() => api.addCredit(item.id, { person_uuid: uuid, role, character: character || undefined }), 'add_credit', ref, { person_uuid: uuid, role, character: character || undefined })
    if (r) character = ''
    if (r === 'sent') toast(t('suggestionSent'))
    if (r === 'done') { void load(); onchange() }
  }
  async function drop(c: Credit) {
    const r = await change(() => api.deleteCredit(item.id, c.id), 'delete_credit', `${ref}/${c.id}`, {})
    if (r === 'sent') toast(t('suggestionSent'))
    if (r === 'done') { credits = credits.filter((x) => x !== c); onchange() }
  }
  async function auto() {
    finding = true
    await api.autoFindCredits(item.id).then(() => (load(), onchange()), failed)
    finding = false
  }
  async function link(p: { uuid: string; name: string }) {
    const r = await change(() => api.setMaker(item.id, p.uuid, main), 'set_maker', ref, { person_uuid: p.uuid, role: main })
    if (r === 'sent') toast(t('suggestionSent'))
    if (r === 'done') { toast(t('saved')); void load(); onchange() }
  }
</script>

<section class="col"><h3>{t(item.type === 'book' ? 'linkAuthor' : 'linkDirector')}</h3><PersonPicker current={(item.type === 'book' ? item.author : item.director || item.author) || undefined} onpick={link} /></section>
<section class="col">
  <div class="row between wrap"><h3>{t('castAndCrew')}</h3>{#if librarian() && item.type !== 'book'}<button class="btn small" disabled={finding} onclick={auto}><Icon name="download" size={15} />{t(finding ? 'importing' : 'autoFindCredits')}</button>{/if}</div>
  {#each roles.map((r) => ({ r: r.role, list: credits.filter((c) => c.role === r.role) })).filter((g) => g.list.length) as g (g.r)}
    <p class="label">{say(g.r)}</p>
    <div class="people">{#each g.list as c (c.id)}<div class="row card"><Avatar id={c.person.uuid} url={c.person.photo_url} name={c.person.name} size={34} /><a class="grow small" href="/p/{c.person.uuid}"><b class="cut">{c.person.name}</b>{#if c.character}<span class="muted cut">{c.character}</span>{/if}</a><IconButton icon="close" size={16} label="{t('delete')}: {c.person.name}" onclick={() => drop(c)} /></div>{/each}</div>
  {/each}
  <p class="label">{t('addPersonHere')}</p>
  <div class="row"><select class="input" aria-label={t('seriesRole')} bind:value={role}>{#each roles as r (r.role)}<option value={r.role}>{say(r.role)}</option>{/each}</select>{#if role === 'actor'}<input class="input" bind:value={character} placeholder={t('character')} />{/if}</div>
  <PersonPicker onpick={(p) => add(p.uuid)} />
</section>

<style>
  .people { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 0.5rem; }
  .card { padding: 0.45rem 0.6rem; gap: 0.6rem; }
  .card .cut { display: block; }
</style>
