<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { ask, failed } from '@/state/app.svelte'
  import { mediaPath } from '@/lib/paths'
  import { awardService } from '@/services/awardService'
  import type { AppliedAward, AwardSubject } from '@/types'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'

  // Prizes a work or a person has. Librarians add to them.
  let { subject, id, edit = false }: { subject: AwardSubject; id: string; edit?: boolean } = $props()
  let all = $state.raw<AppliedAward[] | null>(null)
  let adding = $state<'one' | 'wikidata' | null>(null)
  const load = () => (subject === 'media' ? awardService.getMediaAwards(id) : awardService.getPersonAwards(id)).then((a) => void (all = a), () => {})
  $effect(() => void load())

  const DRAWN = ['academy', 'golden-globe', 'bafta', 'booker', 'pen-faulkner', 'pulitzer', 'newbery', 'caldecott', 'national-book', 'womens-prize', 'costa', 'hugo', 'nebula', 'locus', 'saturn']
  const art = (key: string) => (DRAWN.includes(key.replace(/_/g, '-')) ? key.replace(/_/g, '-') : 'trophy')
  function about(a: AppliedAward): { text: string; to?: string } | null {
    const media = (u?: string) => (u && a.media_type ? mediaPath({ type: a.media_type, uuid: u, id: u }) : undefined)
    if (a.subject_type !== subject && a.subject_name) return { text: a.subject_name, to: a.subject_type === 'person' ? a.subject_uuid && `/p/${a.subject_uuid}` : media(a.subject_uuid) }
    if (a.linked_media_title) return { text: t('awardForWorkLabel', { name: a.linked_media_title }), to: media(a.linked_media_uuid) }
    if (a.linked_person_name) return { text: t('awardForWorkLabel', { name: a.linked_person_name }), to: a.linked_person_uuid && `/p/${a.linked_person_uuid}` }
    return null
  }
  async function remove(a: AppliedAward) {
    if (!(await ask({ title: `${t('remove')}?`, message: `${a.body_name} — ${a.category_name} · ${a.year}`, confirm: t('remove') }))) return
    await awardService.deleteAward(a.id).then(load, failed)
  }
</script>

{#if all && (all.length || edit)}
  <section>
    <div class="row between">
      <h2>{t('awards')}</h2>
      {#if edit}<div class="row"><button class="btn ghost small" onclick={() => (adding = 'wikidata')}><Icon name="download" size={15} />{t('awardAutoImport')}</button><button class="btn ghost small" onclick={() => (adding = 'one')}><Icon name="plus" size={15} />{t('addAward')}</button></div>{/if}
    </div>
    {#if !all.length}<p class="muted small">{t('noAwardsYet')}</p>{/if}
    <div class="all">
      {#each all as a (a.id)}
        {@const what = about(a)}
        <div class="row award" class:won={a.status === 'winner'}>
          <span class="art" style:--art="url(/assets/awards/{art(a.body_key)}.svg)"></span>
          <div class="grow">
            <span class="strong small">{a.body_name}</span>
            <span class="muted tiny">{a.category_name} · {a.year}{a.status === 'winner' ? '' : ` · ${t('awardNominee')}`}</span>
            {#if what}<a class="tiny accent cut" href={what.to}>{what.text}</a>{/if}
          </div>
          {#if edit}<IconButton icon="close" size={14} label={t('remove')} onclick={() => remove(a)} />{/if}
        </div>
      {/each}
    </div>
  </section>
{/if}
{#if adding}
  {#await import('./AwardDialog.svelte') then { default: AwardDialog }}
    <AwardDialog {subject} {id} wikidata={adding === 'wikidata'} onClose={(changed) => { adding = null; if (changed) void load() }} />
  {/await}
{/if}

<style>
  section { display: flex; flex-direction: column; gap: 0.7rem; }
  .all { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 0.6rem; }
  .award { padding: 0.6rem 0.7rem; border-radius: 13px; background: var(--card); }
  .award .grow { display: flex; flex-direction: column; line-height: 1.35; }
  .art { width: 34px; height: 40px; flex-shrink: 0; background: var(--muted); -webkit-mask: var(--art) center / contain no-repeat; mask: var(--art) center / contain no-repeat; }
  .won .art { background: var(--gold); }
</style>
