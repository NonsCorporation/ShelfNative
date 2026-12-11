<script lang="ts">
  import { api } from '$lib/api';
  import { t } from '$lib/i18n.svelte';
  import { secsAgo } from '$lib/time';
  import Avatar from '$lib/Avatar.svelte';

  // The signed-in user's own review of a title (editable, optionally shared to
  // the feed) plus the community's reviews with the average score.
  let { mediaId, own = $bindable(''), shelved }: { mediaId: number; own?: string; shelved: boolean } = $props();

  interface Review {
    id: number;
    user_id: number;
    username?: string;
    name?: string;
    avatar_url?: string;
    value: number;
    review?: string;
    created_at: number;
  }

  const PER = 10;
  let reviews = $state<Review[]>([]);
  let total = $state(0);
  let average = $state(0);
  let count = $state(0);
  let loading = $state(true);
  let loadingMore = $state(false);

  let editing = $state(false);
  let draft = $state('');
  let share = $state(true);
  let saving = $state(false);

  async function fetchPage(offset: number) {
    const res = await api.get<{ items?: Review[]; total?: number; average?: number; count?: number }>(
      `/api/media/${mediaId}/reviews?sort=newest&limit=${PER}&offset=${offset}&with_review=1`,
    );
    return res.ok ? res.body : null;
  }

  async function load() {
    const data = await fetchPage(0);
    if (data) {
      reviews = data.items ?? [];
      total = data.total ?? 0;
      average = data.average ?? 0;
      count = data.count ?? 0;
    }
    loading = false;
  }

  async function more() {
    if (loadingMore) return;
    loadingMore = true;
    const data = await fetchPage(reviews.length);
    if (data) reviews = [...reviews, ...(data.items ?? [])];
    loadingMore = false;
  }

  $effect(() => {
    void mediaId;
    void load();
  });

  function startEdit() {
    draft = own;
    editing = true;
  }

  async function save() {
    saving = true;
    const text = draft.trim();
    const res = await api.put(`/api/media/${mediaId}/review`, { review: text, share });
    saving = false;
    if (res.ok) {
      own = text;
      editing = false;
      void load();
    }
  }
</script>

<section>
  <div class="head">
    <h2>Reviews</h2>
    {#if count}<span class="avg">★ {(average / 2).toFixed(1)} <i>· {count}</i></span>{/if}
  </div>

  {#if shelved}
    {#if editing}
      <textarea bind:value={draft} rows="5" placeholder="Write your review…"></textarea>
      <label class="share"><input type="checkbox" bind:checked={share} /> Share to the feed</label>
      <div class="actions">
        <button onclick={() => (editing = false)}>{t('cancel')}</button>
        <button class="primary" disabled={saving} onclick={save}>{t('save')}</button>
      </div>
    {:else if own}
      <div class="mine">
        <p>{own}</p>
        <button class="link" onclick={startEdit}>{t('edit')}</button>
      </div>
    {:else}
      <button class="write" onclick={startEdit}>Write a review</button>
    {/if}
  {/if}

  {#if loading}
    <p class="muted">{t('loading')}</p>
  {:else if reviews.length === 0}
    <p class="muted">No reviews yet.</p>
  {:else}
    <ul>
      {#each reviews as r (r.id)}
        <li>
          <div class="who">
            <Avatar url={r.avatar_url} name={r.name || r.username} size={32} />
            <div class="meta">
              {#if r.username}<a href={`/u/${r.username}`}>{r.name || r.username}</a>{:else}<b>{r.name || 'Reader'}</b>{/if}
              <span>{r.value ? `★ ${(r.value / 2).toFixed(1).replace('.0', '')} · ` : ''}{secsAgo(r.created_at)}</span>
            </div>
          </div>
          {#if r.review}<p class="text">{r.review}</p>{/if}
        </li>
      {/each}
    </ul>
    {#if reviews.length < total}
      <button class="write" disabled={loadingMore} onclick={more}>{loadingMore ? t('loading') : t('loadMore')}</button>
    {/if}
  {/if}
</section>

<style>
  section {
    padding: 8px 16px 0;
  }
  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
  }
  h2 {
    margin: 8px 0 8px;
    font-size: 1rem;
  }
  .avg {
    font-weight: 600;
    color: #f5a623;
  }
  .avg i {
    font-style: normal;
    font-weight: 400;
    color: var(--text-muted);
    font-size: 0.8rem;
  }
  textarea {
    width: 100%;
    padding: 11px 12px;
    border-radius: 12px;
    border: 1px solid var(--border-subtle);
    background: var(--input);
    font-size: 0.9rem;
    line-height: 1.4;
    resize: vertical;
  }
  .share {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 8px 0;
    font-size: 0.82rem;
    color: var(--text-muted);
  }
  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .actions button,
  .write {
    width: 100%;
    padding: 11px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    font-weight: 500;
  }
  .actions .primary {
    border-color: transparent;
    background: var(--primary);
  }
  .mine {
    padding: 12px;
    border: 1px solid var(--border-subtle);
    border-radius: 12px;
    background: var(--surface);
  }
  .mine p {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.45;
    white-space: pre-line;
  }
  .link {
    margin-top: 6px;
    padding: 2px 0;
    border: 0;
    background: none;
    color: var(--primary);
    font-weight: 500;
  }
  ul {
    list-style: none;
    margin: 12px 0 0;
    padding: 0;
    display: grid;
    gap: 14px;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .meta {
    display: flex;
    flex-direction: column;
    font-size: 0.85rem;
  }
  .meta a,
  .meta b {
    color: var(--text);
    font-weight: 600;
    text-decoration: none;
  }
  .meta span {
    font-size: 0.72rem;
    color: var(--text-muted);
  }
  .text {
    margin: 6px 0 0 42px;
    font-size: 0.88rem;
    line-height: 1.45;
    white-space: pre-line;
  }
  .muted {
    margin: 8px 0;
    font-size: 0.85rem;
    color: var(--text-muted);
  }
  .write {
    margin-top: 8px;
  }
</style>
