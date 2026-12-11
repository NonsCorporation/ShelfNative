<script lang="ts">
  import { api } from '$lib/api';
  import { t } from '$lib/i18n.svelte';
  import PageHeader from '$lib/PageHeader.svelte';
  import type { Media, ShelfStatus } from '$lib/media';

  // Reading/watching statistics computed from the signed-in user's shelf and
  // ratings, like the web client's Statistics screen (totals, finished per month,
  // rating distribution, averages).
  interface Entry {
    media_id: number;
    status: ShelfStatus;
    finished_at?: number;
    created_at: number;
    custom_pages?: number;
    edition?: { pages?: number };
    media?: Media;
  }

  let entries = $state<Entry[]>([]);
  let ratings = $state<Map<number, number>>(new Map());
  let loading = $state(true);
  let error = $state(false);
  let year = $state<number | 'all'>(new Date().getFullYear());

  async function load() {
    const [shelf, rat] = await Promise.all([
      api.get<{ items?: Entry[] }>('/api/shelf'),
      api.get<{ items?: { media_id: number; value: number }[] }>('/api/ratings'),
    ]);
    if (!shelf.ok) {
      error = true;
    } else {
      entries = (shelf.body.items ?? []).filter((e) => e.media);
      ratings = new Map((rat.ok ? (rat.body.items ?? []) : []).map((r) => [r.media_id, r.value]));
    }
    loading = false;
  }

  $effect(() => {
    void load();
  });

  const finishedYear = (e: Entry) => (e.finished_at ? new Date(e.finished_at * 1000).getFullYear() : new Date(e.created_at * 1000).getFullYear());

  const years = $derived.by(() => {
    const ys = new Set(entries.filter((e) => e.status === 'done').map(finishedYear));
    return [...ys].sort((a, b) => b - a);
  });

  const done = $derived(entries.filter((e) => e.status === 'done' && (year === 'all' || finishedYear(e) === year)));

  const totals = $derived.by(() => {
    const books = done.filter((e) => e.media?.type === 'book');
    const pages = books.reduce((n, e) => n + (e.custom_pages || e.edition?.pages || e.media?.pages || 0), 0);
    const rated = done.map((e) => ratings.get(e.media_id) ?? 0).filter((v) => v > 0);
    const avg = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length / 2 : 0;
    return {
      finished: done.length,
      books: books.length,
      films: done.filter((e) => e.media?.type !== 'book').length,
      pages,
      avg,
      ratedShare: done.length ? Math.round((rated.length / done.length) * 100) : 0,
    };
  });

  const months = $derived.by(() => {
    const out = new Array(12).fill(0) as number[];
    for (const e of done) if (e.finished_at) out[new Date(e.finished_at * 1000).getMonth()]++;
    return out;
  });
  const monthMax = $derived(Math.max(1, ...months));
  const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

  // Ratings are 1–10 (half-star steps); show them in ten buckets.
  const buckets = $derived.by(() => {
    const out = new Array(10).fill(0) as number[];
    for (const e of done) {
      const v = ratings.get(e.media_id);
      if (v) out[Math.min(10, Math.max(1, v)) - 1]++;
    }
    return out;
  });
  const bucketMax = $derived(Math.max(1, ...buckets));

  const tiles = $derived([
    { label: t('statFinished'), value: String(totals.finished) },
    { label: t('statBooks'), value: String(totals.books) },
    { label: t('statMovies'), value: String(totals.films) },
    { label: t('statAvg'), value: totals.avg ? totals.avg.toFixed(2) : '—' },
    { label: t('statsPages'), value: totals.pages.toLocaleString('en') },
    { label: t('statsRatedShare'), value: totals.finished ? `${totals.ratedShare}%` : '—' },
  ]);
</script>

<div class="page">
  <PageHeader title={t('statistics')} />

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if error}
    <p class="note err">Could not reach the server.</p>
  {:else}
    <div class="years">
      <button class:active={year === 'all'} onclick={() => (year = 'all')}>{t('all')}</button>
      {#each years as y (y)}
        <button class:active={year === y} onclick={() => (year = y)}>{y}</button>
      {/each}
    </div>

    {#if totals.finished === 0}
      <p class="note">{t('statsNoData')}</p>
    {:else}
      <div class="tiles">
        {#each tiles as x (x.label)}
          <div class="tile"><b>{x.value}</b><span>{x.label}</span></div>
        {/each}
      </div>

      <section>
        <h2>{t('statsFinishedByMonth')}</h2>
        <div class="bars">
          {#each months as v, i (i)}
            <div class="col">
              <span class="n">{v || ''}</span>
              <div class="bar" style:height="{(v / monthMax) * 100}%"></div>
              <span class="l">{MONTHS[i]}</span>
            </div>
          {/each}
        </div>
      </section>

      <section>
        <h2>{t('statsRatings')}</h2>
        <div class="bars">
          {#each buckets as v, i (i)}
            <div class="col">
              <span class="n">{v || ''}</span>
              <div class="bar rate" style:height="{(v / bucketMax) * 100}%"></div>
              <span class="l">{((i + 1) / 2).toFixed(1).replace('.0', '')}</span>
            </div>
          {/each}
        </div>
      </section>
    {/if}
  {/if}
</div>

<style>
  .note {
    padding: 48px 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.875rem;
  }
  .err {
    color: var(--danger);
  }
  .years {
    display: flex;
    gap: 8px;
    overflow-x: auto;
    padding: 12px 16px 4px;
    scrollbar-width: none;
  }
  .years button {
    flex: none;
    padding: 7px 14px;
    border: 1px solid var(--border-subtle);
    border-radius: 999px;
    background: var(--surface);
    color: var(--text-muted);
    font-size: 0.8rem;
  }
  .years button.active {
    background: var(--surface-active);
    border-color: var(--border);
    color: var(--text);
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    padding: 12px 16px;
  }
  .tile {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 12px;
    border: 1px solid var(--border-subtle);
    border-radius: 14px;
    background: var(--surface);
  }
  .tile b {
    font-size: 1.35rem;
    letter-spacing: -0.01em;
  }
  .tile span {
    font-size: 0.7rem;
    color: var(--text-muted);
  }
  section {
    margin: 8px 16px 16px;
    padding: 14px;
    border: 1px solid var(--border-subtle);
    border-radius: 14px;
    background: var(--surface);
  }
  h2 {
    margin: 0 0 12px;
    font-size: 0.95rem;
  }
  .bars {
    display: flex;
    align-items: flex-end;
    gap: 6px;
    height: 130px;
  }
  .col {
    flex: 1;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 3px;
    min-width: 0;
  }
  .bar {
    width: 100%;
    min-height: 2px;
    border-radius: 4px 4px 0 0;
    background: var(--primary);
  }
  .bar.rate {
    background: #f5a623;
  }
  .n {
    font-size: 0.65rem;
    color: var(--text-muted);
    height: 12px;
  }
  .l {
    font-size: 0.65rem;
    color: var(--text-muted);
  }
</style>
