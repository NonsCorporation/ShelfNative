<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed, toast } from '@/state/app.svelte'
  import { awardService } from '@/services/awardService'
  import type { AwardBody, AwardStatus, AwardSubject, WikidataImportPreview } from '@/types'
  import type { PersonSummary } from '@/services/librarianService'
  import Dialog from '@/ui/Dialog.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import MediaPicker, { type Pick } from './MediaPicker.svelte'
  import PersonPicker from './PersonPicker.svelte'

  // Giving a prize: by hand, or those Wikidata knows of. An actor's prize on a film's page also says who it is for.
  let { subject, id, wikidata = false, onClose }: { subject: AwardSubject; id: string; wikidata?: boolean; onClose: (changed?: boolean) => void } = $props()
  let bodies = $state.raw<AwardBody[]>([])
  let body = $state('')
  let category = $state<number | null>(null)
  let year = $state(new Date().getFullYear())
  let status = $state<AwardStatus>('winner')
  let person = $state.raw<PersonSummary | null>(null)
  let work = $state.raw<Pick | null>(null)
  let busy = $state(false)
  let found = $state.raw<WikidataImportPreview | null>(null)
  let picked = $state<boolean[]>([])

  // svelte-ignore state_referenced_locally
  if (wikidata)
    (subject === 'media' ? awardService.suggestMediaWikidata(id) : awardService.suggestPersonWikidata(id)).then(
      (p) => ((found = { ...p, matched: p.matched ?? [], unmatched: p.unmatched ?? [] }), (picked = found.matched.map(() => true))),
      (e) => (failed(e), onClose()),
    )
  else void awardService.getTaxonomy().then((b) => (bodies = b))

  const cats = $derived(bodies.find((b) => b.key === body)?.categories ?? [])
  const cat = $derived(cats.find((c) => c.id === category))
  /** The other half: whom a film's prize is for, or which work a person's. */
  const other = $derived(!cat ? null : subject === 'media' ? 'person' : 'media')
  const must = $derived(!!cat && cat.subject_type !== subject)

  async function save() {
    busy = true
    try {
      if (found) {
        const items = found.matched.filter((_, i) => picked[i])
        const { imported } = await (subject === 'media' ? awardService.importMediaWikidata(id, items) : awardService.importPersonWikidata(id, items))
        toast(t('awardImportSuccess', { imported }))
      } else {
        const input = { categoryId: category!, year, status, personUuid: person?.uuid, mediaRef: work?.id }
        await (subject === 'media' ? awardService.addMediaAward(id, input) : awardService.addPersonAward(id, input))
      }
      onClose(true)
    } catch (e) {
      failed(e)
    }
    busy = false
  }
  const ready = $derived(wikidata ? picked.some(Boolean) : !!cat && !!year && (!must || !!(other === 'person' ? person : work)))
</script>

<Dialog title={t(wikidata ? 'awardImportPreviewTitle' : 'addAward')} onClose={() => onClose()} action={{ label: t(wikidata ? 'awardImportConfirm' : 'add'), run: save, disabled: busy || !ready }}>
  <div class="col">
    {#if wikidata}
      {#if !found}<Skeleton count={3} />
      {:else}
        {#if !found.matched.length && !found.unmatched.length}<p class="muted">{t('awardImportNoneFound')}</p>{/if}
        {#each found.matched as m, i (i)}
          <label class="row between"><span class="grow"><span class="strong small">{m.body_name} — {m.category_name}</span><br /><span class="muted tiny">{m.subject_name} · {m.year} · {t(m.status === 'winner' ? 'awardWinner' : 'awardNominee')}</span></span><input type="checkbox" role="switch" bind:checked={picked[i]} /></label>
        {/each}
        {#if found.unmatched.length}<span class="label">{t('awardImportUnmatched')}</span>{#each found.unmatched as u, i (i)}<p class="muted tiny">{u.label}{u.year ? ` · ${u.year}` : ''} — {u.reason}</p>{/each}{/if}
      {/if}
    {:else}
      <label class="field"><span>{t('awardBody')}</span><select class="input" bind:value={body} onchange={() => ((category = null), (person = work = null))}><option value="" disabled>{t('awardPickBody')}</option>{#each bodies as b (b.key)}<option value={b.key}>{b.name}</option>{/each}</select></label>
      {#if body}<label class="field"><span>{t('awardCategory')}</span><select class="input" bind:value={category}><option value={null} disabled>{t('awardPickCategory')}</option>{#each cats as c (c.id)}<option value={c.id}>{c.name}</option>{/each}</select></label>{/if}
      <div class="row between"><label class="field"><span>{t('year')}</span><input class="input year" type="number" bind:value={year} /></label><Tabs value={status} options={[{ id: 'winner', label: t('awardWinner') }, { id: 'nominee', label: t('awardNominee') }]} onpick={(s) => (status = s)} /></div>
      {#if other}
        <span class="label">{t(other === 'person' ? (must ? 'awardWho' : 'awardNotePerson') : must ? 'awardWhichWork' : 'awardForWork')}</span>
        {#if other === 'person'}
          {#if person}<button class="chip on" onclick={() => (person = null)}>{person.name} ✕</button>{:else}<PersonPicker onpick={(p) => (person = p)} />{/if}
        {:else if work}<button class="chip on" onclick={() => (work = null)}>{work.title} ✕</button>{:else}<MediaPicker onpick={(m) => (work = m)} />{/if}
      {/if}
    {/if}
  </div>
</Dialog>

<style>
  .col { gap: 0.9rem; }
  .year { width: 110px; }
  .chip { align-self: flex-start; }
</style>
