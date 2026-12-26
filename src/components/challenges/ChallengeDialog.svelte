<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { shelf } from '@/state/shelf.svelte'
  import { catalogService, type PersonHit } from '@/services/catalogService'
  import { challengeService } from '@/services/challengeService'
  import type { Challenge, ChallengeCondition, MediaType } from '@/types'
  import Avatar from '@/ui/Avatar.svelte'
  import DateField from '@/ui/DateField.svelte'
  import Dialog from '@/ui/Dialog.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Search from '@/ui/Search.svelte'
  import Switch from '@/ui/Switch.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import Official from '@/components/catalog/Official.svelte'

  // Making a challenge, or changing one.
  let { challenge: c, onsaved, onClose }: { challenge?: Challenge; onsaved: (c: Challenge) => void; onClose: () => void } = $props()
  const ymd = (n?: number) => (n ? new Date(n * 1000).toISOString().slice(0, 10) : '')
  const unix = (d: string) => (d ? Date.parse(`${d}T00:00:00Z`) / 1000 : 0)
  // svelte-ignore state_referenced_locally
  const had = (field: ChallengeCondition['field'], op?: ChallengeCondition['op']) => c?.conditions.find((x) => x.field === field && (!op || x.op === op))
  // svelte-ignore state_referenced_locally
  let f = $state({
    title: c?.title ?? '', description: c?.description ?? '', type: c?.media_type ?? ('' as '' | MediaType), private: c?.private ?? false, official: c?.official ?? false,
    all: !!c && c.target_count === null, count: c?.target_count ? String(c.target_count) : '', start: ymd(c?.start_date), end: ymd(c?.end_date),
    list: had('list_id')?.value ?? '', genre: had('genre')?.value ?? '', from: had('year', 'gte')?.value ?? '', to: had('year', 'lte')?.value ?? '',
  })
  const was = had('person_uuid')
  let person = $state.raw<PersonHit | null>(was ? { uuid: was.value, name: was.label || was.value, creditCount: 0 } : null)
  let q = $state('')
  let people = $state.raw<PersonHit[]>([])
  $effect(() => {
    const term = q.trim()
    if (!term) return void (people = [])
    const timer = setTimeout(() => void catalogService.searchPeople(term, 6).then((r) => (people = r)), 250)
    return () => clearTimeout(timer)
  })
  let busy = $state(false)
  async function save() {
    busy = true
    const conditions: ChallengeCondition[] = []
    if (f.list) conditions.push({ field: 'list_id', op: 'eq', value: f.list })
    if (f.genre.trim()) conditions.push({ field: 'genre', op: 'contains', value: f.genre.trim() })
    if (person) conditions.push({ field: 'person_uuid', op: 'eq', value: person.uuid })
    if (f.from) conditions.push({ field: 'year', op: 'gte', value: String(f.from) })
    if (f.to) conditions.push({ field: 'year', op: 'lte', value: String(f.to) })
    const input = { title: f.title.trim(), description: f.description.trim(), mediaType: f.type, private: f.private && !f.official, official: f.official, targetCount: f.all ? null : Number(f.count) || null, startDate: unix(f.start), endDate: unix(f.end), conditions }
    try {
      onsaved(await (c ? challengeService.updateChallenge(c.id, input) : challengeService.createChallenge(input)))
      onClose()
    } catch (e) { failed(e) }
    busy = false
  }
</script>

<Dialog title={t(c ? 'editChallenge' : 'newChallenge')} {onClose} width={520} action={{ label: t(c ? 'save' : 'create'), run: save, disabled: busy || !f.title.trim() || (!f.all && !(Number(f.count) > 0)) }}>
  <div class="col form">
    <label class="field"><span>{t('title')}</span><input class="input" bind:value={f.title} placeholder={t('challengeTitlePlaceholder')} /></label>
    <label class="field"><span>{t('description')}</span><textarea class="input" rows="3" bind:value={f.description}></textarea></label>
    <div class="field"><span>{t('type')}</span><Tabs value={f.type} options={[{ id: '', label: t('all') }, { id: 'book', label: t('books') }, { id: 'movie', label: t('movies') }, { id: 'series', label: t('seriesPlural') }]} onpick={(v) => (f.type = v)} /></div>
    <div class="field"><span>{t('goal')}</span><div class="row wrap"><Tabs value={f.all ? 'all' : 'n'} options={[{ id: 'n', label: t('specificNumber') }, { id: 'all', label: t('everythingMatching') }]} onpick={(v) => (f.all = v === 'all')} />{#if !f.all}<input class="input n" type="number" min="1" placeholder="60" aria-label={t('goal')} bind:value={f.count} />{/if}</div></div>
    <div class="two"><div class="field"><span>{t('startDate')}</span><DateField bind:value={f.start} max={f.end || undefined} /></div><div class="field"><span>{t('endDate')}</span><DateField bind:value={f.end} min={f.start || undefined} /></div></div>
    <hr />
    <span class="label">{t('optionalFilters')}</span>
    {#if shelf.lists.length}<label class="field"><span>{t('challengeSource')}</span><select class="input" bind:value={f.list}><option value="">{t('challengeSourceAny')}</option>{#each shelf.lists as l (l.id)}<option value={String(l.id)}>{l.title}</option>{/each}</select></label>{/if}
    <label class="field"><span>{t('genre')}</span><input class="input" bind:value={f.genre} /></label>
    <div class="field"><span>{t('person')}</span>
      {#if person}<div class="row"><Avatar id={person.uuid} url={person.photoUrl} name={person.name} size={30} /><span class="grow">{person.name}</span><IconButton icon="close" label={t('remove')} size={16} onclick={() => (person = null)} /></div>
      {:else}<Search bind:value={q} placeholder={t('searchAuthorsPlaceholder')} />{#each people as p (p.uuid)}<button class="row one" onclick={() => ((person = p), (q = ''))}><Avatar id={p.uuid} url={p.photoUrl} name={p.name} size={28} />{p.name}</button>{/each}{/if}</div>
    <div class="field"><span>{t('yearRange')}</span><div class="two"><input class="input" type="number" placeholder={t('from')} bind:value={f.from} /><input class="input" type="number" placeholder={t('to')} bind:value={f.to} /></div></div>
    <hr />
    <Switch bind:checked={f.private} disabled={f.official} icon="lock" label={t('challengePrivate')} hint={t('challengePrivateHint')} />
    <Official bind:checked={f.official} />
  </div>
</Dialog>

<style>
  .form { gap: 1rem; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 0.8rem; }
  .n { width: 96px; }
  .one { padding: 0.35rem 0.5rem; border-radius: 10px; text-align: left; }
  .one:hover { background: var(--fill); }
</style>
