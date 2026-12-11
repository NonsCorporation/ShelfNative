<script lang="ts">
  import { page } from '$app/state';
  import { api } from '$lib/api';
  import { t } from '$lib/i18n.svelte';
  import PageHeader from '$lib/PageHeader.svelte';
  import { mediaHref, type MediaType } from '$lib/media';

  // An author / actor / director (GET /api/people/:uuid): bio, other names, and
  // their credits grouped by role.
  interface Credit {
    role: string;
    character?: string;
    media: { uuid: string; type: MediaType; title: string; year?: number; cover_url?: string };
  }
  interface Person {
    person: {
      uuid: string;
      name: string;
      photo_url?: string;
      bio?: string;
      birth_year?: number;
      birth_date?: string;
      death_year?: number;
      death_date?: string;
    };
    aliases: { name: string; lang?: string }[];
    credits: Credit[];
  }

  const ROLE_ORDER = ['actor', 'director', 'writer', 'author', 'translator'];
  const ROLE_LABEL: Record<string, string> = {
    actor: 'Actor',
    director: 'Director',
    writer: 'Writer',
    author: 'Author',
    translator: 'Translator',
  };

  let data = $state<Person | null>(null);
  let loading = $state(true);
  let missing = $state(false);
  let showAll = $state(false);

  async function load(uuid: string) {
    loading = true;
    missing = false;
    const res = await api.get<Person>(`/api/people/${uuid}`);
    if (res.ok && res.body.person) data = { ...res.body, credits: res.body.credits ?? [], aliases: res.body.aliases ?? [] };
    else missing = true;
    loading = false;
  }

  $effect(() => {
    const id = page.params.id;
    if (id) void load(id);
  });

  const life = (date: string | undefined, year: number | undefined) => {
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const d = new Date(`${date}T00:00:00`);
      if (!isNaN(d.getTime())) return d.toLocaleDateString('en', { year: 'numeric', month: 'long', day: 'numeric' });
    }
    return year ? String(year) : '';
  };

  const born = $derived(data ? life(data.person.birth_date, data.person.birth_year) : '');
  const died = $derived(data ? life(data.person.death_date, data.person.death_year) : '');
  const groups = $derived.by(() => {
    if (!data) return [];
    const byRole = new Map<string, Credit[]>();
    for (const c of data.credits) byRole.set(c.role, [...(byRole.get(c.role) ?? []), c]);
    const roles = [...byRole.keys()].sort((a, b) => {
      const ia = ROLE_ORDER.indexOf(a);
      const ib = ROLE_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    return roles.map((r) => ({ role: r, credits: (byRole.get(r) ?? []).sort((a, b) => (b.media.year ?? 0) - (a.media.year ?? 0)) }));
  });
  const bio = $derived(data?.person.bio?.trim() ?? '');
</script>

<div class="page">
  <PageHeader title={data?.person.name ?? ''} />

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if missing || !data}
    <p class="note">{t('noResults')}</p>
  {:else}
    <section class="head">
      <div class="photo">
        {#if data.person.photo_url}<img src={data.person.photo_url} alt="" />{:else}<span>{data.person.name.charAt(0)}</span>{/if}
      </div>
      <h1>{data.person.name}</h1>
      {#if born || died}<p class="life">{born}{died ? ` – ${died}` : ''}</p>{/if}
      {#if data.aliases.length}
        <ul class="aliases">
          {#each data.aliases as a (a.name)}<li>{a.name}</li>{/each}
        </ul>
      {/if}
    </section>

    {#if bio}
      <section class="bio">
        <p class:clamp={!showAll && bio.length > 360}>{bio}</p>
        {#if bio.length > 360}
          <button class="link" onclick={() => (showAll = !showAll)}>{showAll ? t('close') : t('loadMore')}</button>
        {/if}
      </section>
    {/if}

    {#each groups as g (g.role)}
      <section class="group">
        <h2>{ROLE_LABEL[g.role] ?? g.role} <span>{g.credits.length}</span></h2>
        <ul class="credits">
          {#each g.credits as c (c.media.uuid + c.role + (c.character ?? ''))}
            <li>
              <a href={mediaHref({ id: 0, uuid: c.media.uuid })}>
                <div class="cover">
                  {#if c.media.cover_url}<img src={c.media.cover_url} alt="" loading="lazy" />{/if}
                </div>
                <div class="text">
                  <p class="t">{c.media.title}</p>
                  <p class="s">{[c.media.year, c.character].filter(Boolean).join(' · ')}</p>
                </div>
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  {/if}
</div>

<style>
  .note {
    padding: 80px 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.875rem;
  }
  .head {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 20px 16px 8px;
    text-align: center;
  }
  .photo {
    width: 112px;
    height: 112px;
    overflow: hidden;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--container-2);
    font-size: 2.4rem;
    color: var(--text-muted);
  }
  .photo img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  h1 {
    margin: 14px 0 0;
    font-size: 1.35rem;
  }
  .life {
    margin: 4px 0 0;
    font-size: 0.82rem;
    color: var(--text-muted);
  }
  .aliases {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
    margin: 10px 0 0;
    padding: 0;
  }
  .aliases li {
    padding: 3px 10px;
    border: 1px solid var(--border-subtle);
    border-radius: 999px;
    background: var(--surface);
    font-size: 0.72rem;
    color: var(--text-muted);
  }
  .bio {
    padding: 8px 16px;
  }
  .bio p {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.5;
    white-space: pre-line;
  }
  .bio p.clamp {
    display: -webkit-box;
    -webkit-line-clamp: 6;
    line-clamp: 6;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .link {
    margin-top: 4px;
    padding: 4px 0;
    border: 0;
    background: none;
    color: var(--primary);
    font-weight: 500;
  }
  .group {
    padding: 8px 16px 0;
  }
  h2 {
    margin: 12px 0 8px;
    font-size: 1rem;
  }
  h2 span {
    font-weight: 400;
    color: var(--text-muted);
    font-size: 0.85rem;
  }
  .credits {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  .credits a {
    display: flex;
    gap: 12px;
    color: inherit;
    text-decoration: none;
  }
  .cover {
    flex: none;
    width: 48px;
    aspect-ratio: 2 / 3;
    overflow: hidden;
    border-radius: 6px;
    background: var(--container);
  }
  .cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .t {
    margin: 2px 0 0;
    font-weight: 600;
    font-size: 0.9rem;
  }
  .s {
    margin: 2px 0 0;
    font-size: 0.75rem;
    color: var(--text-muted);
  }
</style>
