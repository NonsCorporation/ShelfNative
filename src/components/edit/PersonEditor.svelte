<script lang="ts">
  import { untrack } from 'svelte'
  import { t } from '@/state/i18n.svelte'
  import { ask, failed, toast } from '@/state/app.svelte'
  import { change, edit, librarian } from '@/state/edit.svelte'
  import { librarianService as api, type PersonInput, type PersonSummary } from '@/services/librarianService'
  import Avatar from '@/ui/Avatar.svelte'
  import DateField from '@/ui/DateField.svelte'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Popover from '@/ui/Popover.svelte'
  import Finder from './Finder.svelte'
  import CoverField from './CoverField.svelte'
  import LanguageSelect from './LanguageSelect.svelte'
  import SuggestNote from './SuggestNote.svelte'

  // An author, a director, an actor: their names in every language (the first is the one shown), dates, picture and
  // a few words. Without `person`, a new one.
  let { person, onClose, onsaved }: { person?: PersonSummary | null; onClose: () => void; onsaved: (p: PersonSummary | null) => void } = $props()
  type Name = { name: string; lang: string }
  let names = $state<Name[]>(untrack(() => [{ name: person?.name ?? '', lang: person?.name_lang ?? '' }]))
  let f = $state(untrack(() => ({ bio: person?.bio ?? '', born: person?.birth_date ?? '', died: person?.death_date ?? '', photo: person?.photo_url ?? '' })))
  let busy = $state('')
  const rank = (l?: string) => { const i = ['en', 'ru', 'ro'].indexOf(l ?? ''); return i < 0 ? 3 : i }
  async function load() {
    const { person: p, aliases } = await api.getPerson(person!.uuid)
    names = [{ name: p.name, lang: p.name_lang ?? '' }, ...aliases.map((a) => ({ name: a.name, lang: a.lang ?? '' })).sort((a, b) => rank(a.lang) - rank(b.lang))]
    f = { bio: p.bio ?? '', born: p.birth_date ?? '', died: p.death_date ?? '', photo: p.photo_url ?? '' }
  }
  if (untrack(() => person)) load().catch(() => {})
  const move = (i: number, by: number) => { const n = [...names]; [n[i], n[i + by]] = [n[i + by], n[i]]; names = n }
  const fields = (): PersonInput => ({ name: names[0].name.trim(), name_lang: names[0].lang || undefined, bio: f.bio.trim() || undefined, birth_date: f.born || undefined, death_date: f.died || undefined, photo_url: f.photo.trim() || undefined, aliases: names.slice(1).map((a) => ({ name: a.name.trim(), lang: a.lang || undefined })).filter((a) => a.name) })
  async function save() {
    busy = 'save'
    let saved: PersonSummary | null = null
    const x = fields()
    const r = await change(async () => (saved = person ? await api.updatePerson(person.uuid, x) : await api.createPerson(x)), person ? 'update_person' : 'add_person', person?.uuid ?? '', x)
    busy = ''
    if (!r) return
    toast(t(r === 'done' ? 'saved' : 'suggestionSent'))
    onsaved(saved)
  }

  // What another database has on them, shown before it is taken.
  type Found = { name: string; bio?: string; photo?: string; dates: string; take: () => Promise<unknown> }
  let found = $state.raw<Found | null>(null)
  async function bring(from: 'TMDB' | 'OpenLibrary') {
    busy = from
    const id = person!.uuid
    const years = (a?: string, b?: string) => [a, b].filter(Boolean).join(' – ')
    await (from === 'TMDB'
      ? api.suggestPersonFromTMDB(id).then((s) => (found = { name: s.name, bio: s.biography, photo: s.photo_url, dates: years(s.birthday, s.deathday), take: () => api.enrichPersonFromTMDB(id, s.tmdb_id) }))
      : api.suggestPersonFromOL(id).then((s) => (found = { name: s.name, bio: s.biography, photo: s.photo_url, dates: years(s.birth_date, s.death_date), take: () => api.enrichPersonFromOL(id, s.ol_key) }))
    ).catch(failed)
    busy = ''
  }
  async function take() {
    busy = 'take'
    await found!.take().then(load).then(() => (found = null), failed)
    busy = ''
  }

  let merging = $state(false)
  async function merge(dup: PersonSummary) {
    const theirs = await api.getPerson(dup.uuid).then((p) => p.person.bio ?? '', () => '')
    if (!(await ask({ title: t('mergePeople'), message: t('mergePeopleSure', { from: dup.name, to: names[0].name }), confirm: t('merge'), danger: true }))) return
    busy = 'merge'
    try {
      await api.mergePeople(person!.uuid, dup.uuid)
      const fresh = await api.getPerson(person!.uuid)
      const saved = await api.updatePerson(person!.uuid, { ...fields(), bio: f.bio.trim() || theirs || undefined, aliases: fresh.aliases })
      toast(t('mergedToast'))
      onsaved(saved)
    } catch (e) {
      failed(e)
    }
    busy = ''
  }
</script>

{#snippet tools()}{#if person && librarian() && !found && !merging}<Popover menu label={t('more')} icon="more" width={230}><button onclick={() => bring('TMDB')}><Icon name="download" />{t('importFromTmdb')}</button><button onclick={() => bring('OpenLibrary')}><Icon name="download" />{t('importFromOl')}</button><button onclick={() => (merging = true)}><Icon name="merge" />{t('mergePeople')}</button></Popover>{/if}{/snippet}
<Dialog title={t(merging ? 'mergePeople' : found ? 'personFound' : person ? 'editPerson' : 'addAuthor')} width={560} {onClose} onBack={found || merging ? () => { found = null; merging = false } : undefined} {tools} action={merging ? undefined : found ? { label: t('accept'), run: take, disabled: !!busy } : { label: t(librarian() ? 'save' : 'send'), run: save, disabled: !!busy || !names[0].name.trim() }}>
  {#if merging}
    <div class="col"><p class="muted small">{t('mergePeopleHint', { name: names[0].name })}</p><Finder placeholder={t('searchAuthorsPlaceholder')} find={async (q) => (await api.searchPeople(q)).filter((p) => p.uuid !== person?.uuid)} onpick={merge} /></div>
  {:else if found}
    <div class="col"><div class="row"><Avatar url={found.photo} name={found.name} size={72} /><span><b>{found.name}</b><br /><span class="muted small">{found.dates}</span></span></div>{#if found.bio}<p class="bio small">{found.bio}</p>{/if}<p class="muted small">{t('tmdbSuggestHint')}</p></div>
  {:else}
    <div class="col">
      {#if !librarian()}<p class="card muted small">{t('suggestHow')}</p>{/if}
      <div class="row"><Avatar id={person?.uuid} url={f.photo} name={names[0].name} size={64} /><div class="grow"><CoverField label={t('avatarUrl')} bind:value={f.photo} /></div></div>
      <div class="field"><span>{t('name')}</span>
        {#each names as n, i (i)}<div class="row n"><input class="input grow" aria-label={t('name')} bind:value={n.name} /><div class="l"><LanguageSelect bind:value={n.lang} empty="—" /></div><IconButton icon="sortUp" size={15} label={t('moveUp')} onclick={() => i && move(i, -1)} />{#if i}<IconButton icon="close" size={16} label="{t('delete')}: {n.name}" onclick={() => (names = names.filter((_, k) => k !== i))} />{:else}<span class="tag">{t('shownName')}</span>{/if}</div>{/each}
        <div><button class="btn small" onclick={() => names.push({ name: '', lang: '' })}><Icon name="plus" size={15} />{t('addName')}</button></div></div>
      <div class="two"><div class="field"><span>{t('birthDate')}</span><DateField bind:value={f.born} /></div><div class="field"><span>{t('deathDate')}</span><DateField bind:value={f.died} /></div></div>
      <label class="field"><span>{t('bio')}</span><textarea class="input" rows="6" bind:value={f.bio}></textarea></label>
    </div>
  {/if}
</Dialog>
{#if edit.note}<SuggestNote />{/if}

<style>.n { gap: 0.3rem; margin-bottom: 0.4rem; } .l { width: 8rem; } .two { display: grid; grid-template-columns: 1fr 1fr; gap: 0.8rem; } .bio { max-height: 240px; overflow-y: auto; white-space: pre-line; }</style>
