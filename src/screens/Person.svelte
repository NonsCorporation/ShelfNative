<script lang="ts">
  import { i18n, t } from '@/state/i18n.svelte'
  import { copy } from '@/state/app.svelte'
  import { auth } from '@/state/auth.svelte'
  import { loadMine } from '@/state/library.svelte'
  import { page as ownPage } from '@/state/router.svelte'
  import { authedFetch, SITE_URL } from '@/lib/api'
  import { showDate } from '@/lib/dates'
  import { picture } from '@/lib/native'
  import { aliasLang, nameForLang, type PersonAlias } from '@/lib/personLocalize'
  import { isLibrarian } from '@/services/librarianService'
  import type { CatalogItem } from '@/services/catalogService'
  import type { MediaType, ShelfStatus } from '@/types'
  import Avatar from '@/ui/Avatar.svelte'
  import Empty from '@/ui/Empty.svelte'
  import PersonEditor from '@/components/edit/PersonEditor.svelte'
  import { librarian } from '@/state/edit.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Rail from '@/ui/Rail.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Awards from '@/components/media/Awards.svelte'
  import MediaCard from '@/components/media/MediaCard.svelte'
  import Poster from '@/components/media/Poster.svelte'

  // A writer, director or actor, and what they made.
  let { id }: { id: string } = $props()
  type Work = { uuid: string; type: MediaType; title: string; year?: number; cover_url?: string }
  type Data = {
    person: { uuid: string; name: string; photo_url?: string; bio?: string; name_lang?: string; birth_year?: number; birth_date?: string; death_year?: number; death_date?: string }
    aliases: PersonAlias[]
    credits: { role: string; character?: string; media: Work & { id?: number } }[]
  }
  const at = ownPage()
  let data = $state.raw<Data | null>(null)
  let yours = $state.raw<(Work & { status: ShelfStatus | ''; rating: number })[]>([])
  let ready = $state(false)
  let editing = $state(false)
  const load = () => authedFetch(`/api/people/${id}`).then(async (r) => void (data = r.ok ? await r.json() : null), () => {}).finally(() => (ready = true))
  $effect(() => { void load(); void loadMine() })
  $effect(() => {
    if (auth.user?.id) void authedFetch(`/api/people/${id}/my-shelf`).then(async (r) => (yours = r.ok ? ((await r.json()).items ?? []) : []), () => {})
  })
  const lang = $derived(at.get('lang'))
  const name = $derived(data ? nameForLang(data.person, data.aliases ?? [], lang) : '')
  const when = (d?: string, y?: number) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? showDate(d) : y ? String(y) : '')
  const life = $derived(data ? [when(data.person.birth_date, data.person.birth_year), when(data.person.death_date, data.person.death_year)] : [])
  const ROLES = ['author', 'director', 'writer', 'actor', 'translator']
  const groups = $derived(ROLES.map((r) => ({ role: r, items: (data?.credits ?? []).filter((c) => c.role === r) })).filter((g) => g.items.length).sort((a, b) => b.items.length - a.items.length))
  let whole = $state(false)
  void i18n
</script>

{#if data}
  {@const p = data.person}
  <div class="page">
    <div class="side">
      {#if p.photo_url}<img src={picture(p.photo_url)} alt={p.name} />{:else}<span class="round"><Avatar id={p.uuid} name={p.name} size={150} /></span>{/if}
    </div>
    <div class="main col">
      <div class="row top"><div class="grow"><h1>{name}</h1>{#if life[0] || life[1]}<p class="muted small">{life[0] || '?'}{life[1] ? ` – ${life[1]}` : ''}</p>{/if}</div>
        {#if auth.user}<IconButton icon="pencil" label={t(librarian() ? 'edit' : 'suggestEdit')} onclick={() => (editing = true)} />{/if}
        <IconButton icon="link" label={t('copyLink')} onclick={() => copy(`${SITE_URL}/p/${p.uuid}`)} />
      </div>
      {#if data.aliases?.length}<div class="col also"><span class="label">{t('alsoKnownAs')}</span><div class="row wrap">{#each data.aliases as a (a.name + a.lang)}{@const on = name === a.name && name !== p.name}<button class="chip" class:on onclick={() => at.set({ lang: on ? null : aliasLang(a) })}>{a.name}{#if a.lang}<span class="tiny">{a.lang.toUpperCase()}</span>{/if}</button>{/each}</div></div>{/if}
      {#if p.bio}<div><p class="bio" class:whole>{p.bio}</p>{#if p.bio.length > 420}<button class="small strong accent" onclick={() => (whole = !whole)}>{t(whole ? 'showLess' : 'showMore')}</button>{/if}</div>{/if}
      {#if yours.length}<section class="col"><h2>{t('personYourShelf')}</h2><Rail size={104}>{#each yours as w (w.uuid)}<MediaCard item={{ id: w.uuid, uuid: w.uuid, type: w.type, title: w.title, year: w.year, coverUrl: w.cover_url, status: w.status || undefined, rating: w.rating }} />{/each}</Rail></section>{/if}
      <Awards subject="person" id={p.uuid} edit={isLibrarian(auth.user?.role)} />
      {#each groups as g (g.role)}
        <section class="col"><h2>{t(`person_${g.role}`)} <span class="muted small nums">{g.items.length}</span></h2>
          <div class="covers">{#each g.items as c, i (`${c.media.uuid}${i}`)}<Poster typed item={{ ...c.media, id: String(c.media.id ?? c.media.uuid), coverUrl: c.media.cover_url } as unknown as CatalogItem}>{#snippet below()}<span class="muted small cut">{[c.character, c.media.year].filter(Boolean).join(' · ')}</span>{/snippet}</Poster>{/each}</div></section>
      {/each}
    </div>
  </div>
{:else if ready}<Empty icon="person" title={t('itemNotFound')} />{:else}<Skeleton count={5} />{/if}

{#if editing && data}<PersonEditor person={{ id: 0, credit_count: 0, ...data.person }} onClose={() => (editing = false)} onsaved={() => { editing = false; void load() }} />{/if}

<style>
  .page { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 2.2rem; }
  .side img { width: 100%; aspect-ratio: 3 / 4; object-fit: cover; border-radius: 18px; box-shadow: 0 6px 24px rgb(0 0 0 / 0.16); }
  .round { display: grid; justify-items: center; }
  .main { gap: 1.7rem; }
  .top { align-items: flex-start; }
  .also { gap: 0.4rem; }
  .bio { white-space: pre-line; }
  .bio:not(.whole) { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 6; line-clamp: 6; overflow: hidden; }
  section { gap: 0.9rem; }
  @container screen (max-width: 720px) { .page { grid-template-columns: minmax(0, 1fr); gap: 1.2rem; } .side { width: 150px; } }
</style>
