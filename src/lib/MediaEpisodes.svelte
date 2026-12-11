<script lang="ts">
  import { api } from '$lib/api';

  // A series' episodes by season with the user's watched flags
  // (GET /api/media/:id/episodes; PUT/DELETE /api/episodes/:id/watch).
  let { mediaId, onstats }: { mediaId: number; onstats?: (watched: number, total: number) => void } = $props();

  interface Episode {
    id: number;
    season: number;
    number: number;
    title?: string;
    air_date?: string;
    runtime_min?: number;
  }
  interface Data {
    seasons: { season: number; episodes: Episode[] }[];
    watched: Record<string, number>;
    watched_count: number;
    total: number;
  }

  let data = $state<Data | null>(null);
  let open = $state<number | null>(null);

  async function load() {
    const res = await api.get<Data>(`/api/media/${mediaId}/episodes`);
    if (res.ok) {
      data = { ...res.body, seasons: res.body.seasons ?? [], watched: res.body.watched ?? {} };
      if (open === null && data.seasons.length) open = data.seasons[data.seasons.length > 1 ? 0 : 0].season;
    }
  }

  $effect(() => {
    void mediaId;
    void load();
  });

  async function toggle(ep: Episode) {
    if (!data) return;
    const was = String(ep.id) in data.watched;
    const next = { ...data.watched };
    if (was) delete next[String(ep.id)];
    else next[String(ep.id)] = Math.floor(Date.now() / 1000);
    data = { ...data, watched: next, watched_count: Object.keys(next).length };
    const res = was ? await api.del(`/api/episodes/${ep.id}/watch`) : await api.put(`/api/episodes/${ep.id}/watch`);
    if (!res.ok) await load();
    else onstats?.(data.watched_count, data.total);
  }

  const seasonWatched = (s: { episodes: Episode[] }) => s.episodes.filter((e) => data && String(e.id) in data.watched).length;
</script>

{#if data && data.seasons.length}
  <section>
    <h2>Episodes <span>{data.watched_count} / {data.total}</span></h2>
    {#each data.seasons as s (s.season)}
      <div class="season">
        <button class="sh" onclick={() => (open = open === s.season ? null : s.season)}>
          <span>{s.season === 0 ? 'Specials' : `Season ${s.season}`}</span>
          <i>{seasonWatched(s)} / {s.episodes.length}</i>
        </button>
        {#if open === s.season}
          <ul>
            {#each s.episodes as ep (ep.id)}
              {@const seen = String(ep.id) in data.watched}
              <li>
                <button class="ep" class:seen onclick={() => toggle(ep)}>
                  <span class="check">{seen ? '✓' : ''}</span>
                  <span class="txt">
                    <b>{ep.number}. {ep.title || `Episode ${ep.number}`}</b>
                    <em>{[ep.air_date, ep.runtime_min ? `${ep.runtime_min} min` : ''].filter(Boolean).join(' · ')}</em>
                  </span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/each}
  </section>
{/if}

<style>
  section {
    padding: 8px 16px 0;
  }
  h2 {
    margin: 8px 0;
    font-size: 1rem;
  }
  h2 span {
    font-weight: 400;
    font-size: 0.85rem;
    color: var(--text-muted);
  }
  .season {
    margin-bottom: 6px;
    border: 1px solid var(--border-subtle);
    border-radius: 12px;
    background: var(--surface);
    overflow: hidden;
  }
  .sh {
    width: 100%;
    display: flex;
    justify-content: space-between;
    padding: 12px 14px;
    border: 0;
    background: none;
    font-weight: 600;
    font-size: 0.9rem;
  }
  .sh i {
    font-style: normal;
    font-weight: 400;
    color: var(--text-muted);
    font-size: 0.8rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .ep {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border: 0;
    border-top: 1px solid var(--border-subtle);
    background: none;
    text-align: left;
  }
  .check {
    flex: none;
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border: 1.5px solid var(--border);
    border-radius: 50%;
    font-size: 0.8rem;
    color: #111;
  }
  .ep.seen .check {
    border-color: #3ec98a;
    background: #3ec98a;
  }
  .txt {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .txt b {
    font-size: 0.85rem;
    font-weight: 500;
  }
  .ep.seen .txt b {
    color: var(--text-muted);
  }
  .txt em {
    font-style: normal;
    font-size: 0.72rem;
    color: var(--text-muted);
  }
</style>
