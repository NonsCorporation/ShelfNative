<script lang="ts">
  import { api } from '$lib/api';

  // Log reading progress for a book being read (POST /api/activity/progress):
  // the page you're on, turned into a percentage when the page count is known.
  let { mediaId, pages }: { mediaId: number; pages?: number } = $props();

  interface Entry {
    page: number;
    progress_pct: number;
    event_date: number;
  }

  let latest = $state<Entry | null>(null);
  let page = $state('');
  let saving = $state(false);

  async function load() {
    const res = await api.get<{ items?: Entry[] } | Entry[]>(`/api/activity/progress?media_id=${mediaId}`);
    if (!res.ok) return;
    const rows = Array.isArray(res.body) ? res.body : (res.body.items ?? []);
    latest = rows[0] ?? null;
  }

  $effect(() => {
    void mediaId;
    void load();
  });

  const pct = $derived(latest ? (pages && latest.page ? (latest.page / pages) * 100 : latest.progress_pct) : 0);

  async function save() {
    const n = Math.max(0, Math.floor(Number(page)));
    if (!n || saving) return;
    saving = true;
    const progress = pages ? Math.min(100, (n / pages) * 100) : 0;
    const res = await api.post('/api/activity/progress', {
      media_id: mediaId,
      page: n,
      progress_pct: progress,
      note: '',
      event_date: 0,
      share: true,
    });
    saving = false;
    if (res.ok) {
      page = '';
      await load();
    }
  }
</script>

<section>
  <h2>Progress</h2>
  <div class="bar"><i style:width="{Math.min(100, pct)}%"></i></div>
  <p class="s">
    {#if latest?.page}Page {latest.page}{pages ? ` of ${pages}` : ''} · {Math.round(pct)}%{:else if latest}{Math.round(pct)}%{:else}Not started{/if}
  </p>
  <form onsubmit={(e) => { e.preventDefault(); void save(); }}>
    <input type="number" inputmode="numeric" min="1" max={pages || undefined} bind:value={page} placeholder="Current page" />
    <button type="submit" disabled={!page || saving}>Update</button>
  </form>
</section>

<style>
  section {
    padding: 8px 16px 0;
  }
  h2 {
    margin: 8px 0;
    font-size: 1rem;
  }
  .bar {
    height: 8px;
    border-radius: 999px;
    background: var(--container-2);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--primary);
  }
  .s {
    margin: 6px 0 10px;
    font-size: 0.8rem;
    color: var(--text-muted);
  }
  form {
    display: flex;
    gap: 8px;
  }
  input {
    flex: 1;
    min-width: 0;
    height: 42px;
    padding: 0 12px;
    border-radius: 12px;
    border: 1px solid var(--border-subtle);
    background: var(--input);
    font-size: 0.9rem;
  }
  button {
    padding: 0 18px;
    border: 0;
    border-radius: 12px;
    background: var(--primary);
    font-weight: 500;
  }
  button:disabled {
    opacity: 0.45;
  }
</style>
