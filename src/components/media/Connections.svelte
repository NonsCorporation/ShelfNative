<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { connectionService } from '@/services/connectionService'
  import type { Connections, SeriesPageData, WorkRelationView } from '@/types'
  import Cover from '@/ui/Cover.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Rail from '@/ui/Rail.svelte'
  import MediaCard from './MediaCard.svelte'

  // The series and universe it is part of, and what it was made from or into.
  let { id }: { id: string } = $props()
  let c = $state.raw<Connections | null>(null)
  let inside = $state<Record<string, SeriesPageData['items']>>({})
  $effect(() => {
    void connectionService.getConnections(id).then((r) => {
      c = r
      for (const u of new Set([...r.series.map((s) => s.series.uuid), ...r.franchises.flatMap((f) => f.siblings.map((s) => s.uuid))])) void connectionService.getSeries(u).then((s) => s && (inside[u] = s.items ?? []), () => {})
    }, () => {})
  })
  const role = (r: string) => (t(`role_${r}`) === `role_${r}` ? r : t(`role_${r}`))
  const label = (r: WorkRelationView) => {
    const out = r.direction === 'outgoing'
    return t({ adaptation: out ? 'relAdaptations' : 'relBasedOn', novelization: out ? 'relNovelizations' : 'relAdaptedFrom', remake: 'relRemakes', companion: 'relCompanions', crossover: 'relCrossovers' }[r.kind] ?? 'relRelated')
  }
  const groups = $derived([...new Set((c?.relations ?? []).map(label))].map((l) => ({ label: l, items: c!.relations.filter((r) => label(r) === l) })))
</script>

{#if c && (c.series.length || c.franchises.length || c.relations.length)}
  <section>
    <h2>{t('connectionsTitle')}</h2>
    {#each c.series as m (m.series.id)}
      <a class="row between line" href="/series/{m.series.uuid}"><span class="cut"><span class="muted">{t('series')}</span> <span class="strong">{m.series.name}</span></span><span class="row muted small nums">{m.label ? role(m.label) : `${m.position} ${t('ofTotal')} ${m.total}`}<Icon name="chevron" size={15} /></span></a>
      {#if inside[m.series.uuid]?.length}
        <Rail size={98}>
          {#each inside[m.series.uuid] as it (it.media.id)}
            {@const now = String(it.media.id) === id}
            <MediaCard item={{ ...it.media, coverUrl: it.media.cover_url }}>{#snippet below()}<span class="small" class:accent={now} class:muted={!now}>{it.label ? role(it.label) : `#${it.position}`}{now ? ` · ${t('thisTitle')}` : ''}</span>{/snippet}</MediaCard>
          {/each}
        </Rail>
      {/if}
    {/each}
    {#each c.franchises as f (f.franchise.id)}
      <a class="row between line" href="/franchise/{f.franchise.uuid}"><span class="cut"><span class="muted">{t('universe')}</span> <span class="strong">{f.franchise.name}</span></span><span class="row muted small">{f.saga ?? ''}<Icon name="chevron" size={15} /></span></a>
      {#each f.siblings as s (s.id)}
        {@const its = inside[s.uuid]}
        <a class="row sibling" href="/series/{s.uuid}">
          <span class="stack">{#each (its ?? []).slice(0, 4) as i (i.media.id)}<span><Cover url={i.media.cover_url} title={i.media.title} /></span>{/each}</span>
          <span class="grow cut strong small">{s.name}{#if s.role && s.role !== 'main'}<span class="muted"> · {role(s.role)}</span>{/if}</span>
          <span class="muted small">{its ? t('nTitles', { n: its.length }) : ''}</span>
        </a>
      {/each}
    {/each}
    {#each groups as g (g.label)}
      <h3>{g.label}</h3>
      <Rail size={98}>{#each g.items as r (r.id)}<MediaCard typed item={{ ...r.media, coverUrl: r.media.cover_url }}>{#snippet below()}<span class="muted small cut">{[r.part && `${t('partLabel')} ${r.part}`, r.media.year, r.note].filter(Boolean).join(' · ')}</span>{/snippet}</MediaCard>{/each}</Rail>
    {/each}
  </section>
{/if}

<style>
  section { display: flex; flex-direction: column; gap: 0.7rem; }
  .line { min-height: 34px; }
  .line:hover .strong { color: var(--accent); }
  .sibling { padding: 0.5rem 0.7rem; margin: 0 -0.7rem; border-radius: 12px; }
  .sibling:hover { background: var(--card); }
  .stack { display: flex; }
  .stack span { width: 28px; margin-right: -10px; }
  .stack { padding-right: 14px; }
  .stack :global(.cover) { border-radius: 4px; }
</style>
