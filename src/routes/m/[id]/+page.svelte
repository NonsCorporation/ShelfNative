<script lang="ts">
  import { page } from '$app/state';
  import { api } from '$lib/api';
  import MediaEpisodes from '$lib/MediaEpisodes.svelte';
  import MediaProgress from '$lib/MediaProgress.svelte';
  import MediaReviews from '$lib/MediaReviews.svelte';
  import { t } from '$lib/i18n.svelte';
  import {
    creatorLine,
    shelfTabLabel,
    statusLabel,
    STATUS_COLOR,
    STATUS_ORDER,
    type Media,
    type ShelfStatus,
  } from '$lib/media';

  // One title: the catalog row plus the signed-in user's own shelf status,
  // rating (1–10, shown as 5 stars) and favorite — the same endpoints the web
  // client's media page uses.
  let media = $state<Media | null>(null);
  let status = $state<ShelfStatus | null>(null);
  let rating = $state(0); // 0 = not rated, 1–10
  let favorite = $state(false);
  let ownReview = $state('');
  let loading = $state(true);
  let missing = $state(false);
  let busy = $state(false);
  let expanded = $state(false);

  const id = $derived(page.params.id);

  async function load(ref: string) {
    loading = true;
    missing = false;
    const res = await api.get<Media>(`/api/media/${ref}`);
    if (!res.ok) {
      missing = true;
      loading = false;
      return;
    }
    media = res.body;
    const mid = res.body.id;
    const [rat, fav, sts] = await Promise.all([
      api.get<{ own?: number; own_review?: string }>(`/api/media/${mid}/rating`),
      api.get<{ liked?: boolean }>(`/api/media/${mid}/favorite`),
      api.get<{ statuses?: Record<string, ShelfStatus> }>(`/api/shelf/statuses?ids=${mid}`),
    ]);
    rating = (rat.ok && rat.body.own) || 0;
    ownReview = (rat.ok && rat.body.own_review) || '';
    favorite = fav.ok && Boolean(fav.body.liked);
    status = (sts.ok && sts.body.statuses?.[String(mid)]) || null;
    loading = false;
  }

  $effect(() => {
    if (id) void load(id);
  });

  async function setStatus(next: ShelfStatus) {
    if (!media || busy) return;
    busy = true;
    const prev = status;
    status = next;
    const res = await api.put(`/api/shelf/${media.id}`, { status: next });
    if (!res.ok) status = prev;
    busy = false;
  }

  async function removeFromShelf() {
    if (!media || busy) return;
    busy = true;
    const prev = { status, rating, favorite };
    status = null;
    rating = 0;
    favorite = false;
    const results = await Promise.all([
      api.del(`/api/shelf/${media.id}`),
      api.del(`/api/media/${media.id}/favorite`),
      api.del(`/api/media/${media.id}/rating`),
    ]);
    if (!results[0].ok) ({ status, rating, favorite } = prev);
    busy = false;
  }

  async function toggleFavorite() {
    if (!media) return;
    const next = !favorite;
    favorite = next;
    const res = next ? await api.put(`/api/media/${media.id}/favorite`) : await api.del(`/api/media/${media.id}/favorite`);
    if (!res.ok) favorite = !next;
  }

  // Tap the left half of a star for a half, the right half for the whole star;
  // tapping the current value clears the rating.
  async function rate(value: number) {
    if (!media) return;
    const next = rating === value ? 0 : value;
    const prev = rating;
    rating = next;
    const res = next
      ? await api.put(`/api/media/${media.id}/rating`, { value: next, share: true })
      : await api.del(`/api/media/${media.id}/rating`);
    if (!res.ok) rating = prev;
  }

  function onStar(e: MouseEvent, star: number) {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const half = e.clientX - box.left < box.width / 2;
    void rate(star * 2 - (half ? 1 : 0));
  }

  const starFill = (star: number) => (rating >= star * 2 ? 1 : rating === star * 2 - 1 ? 0.5 : 0);
  const description = $derived(media?.description?.trim() ?? '');
  const long = $derived(description.length > 280);
  const meta = $derived(
    [
      media?.pages ? `${media.pages} ${t('pages').toLowerCase()}` : '',
      media?.duration_min ? `${media.duration_min} min` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  );
</script>

<div class="page">
  <button class="back" onclick={() => history.back()} aria-label={t('close')}>
    <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
  </button>

  {#if loading}
    <p class="note">{t('loading')}</p>
  {:else if missing || !media}
    <p class="note">{t('noResults')}</p>
  {:else}
    <section class="hero">
      <div class="cover">
        {#if media.cover_url}
          <img src={media.cover_url} alt="" />
        {:else}
          <div class="placeholder">{media.title}</div>
        {/if}
      </div>
      <h1>{media.title}</h1>
      <p class="by">
        {#if media.maker_uuid}
          <a href={`/p/${media.maker_uuid}`}>{media.type === 'book' ? media.author : media.director}</a>{media.year ? ` · ${media.year}` : ''}
        {:else}
          {creatorLine(media)}
        {/if}
      </p>
      {#if meta}<p class="meta">{meta}</p>{/if}
      {#if media.genres?.length}
        <ul class="genres">
          {#each media.genres as g (g.id)}<li>{g.name}</li>{/each}
        </ul>
      {/if}
    </section>

    <section class="shelf">
      <div class="statuses">
        {#each STATUS_ORDER as s (s)}
          <button class:active={status === s} style:--c={STATUS_COLOR[s]} disabled={busy} onclick={() => setStatus(s)}>
            <i></i>{statusLabel(media.type, s)}
          </button>
        {/each}
      </div>

      <div class="rate">
        <div class="stars" role="group" aria-label={t('rating')}>
          {#each [1, 2, 3, 4, 5] as star (star)}
            <button class="star" onclick={(e) => onStar(e, star)} aria-label={`${star}`}>
              <svg viewBox="0 0 24 24">
                <defs>
                  <linearGradient id={`g${star}`}>
                    <stop offset={`${starFill(star) * 100}%`} stop-color="#f5a623" />
                    <stop offset={`${starFill(star) * 100}%`} stop-color="transparent" />
                  </linearGradient>
                </defs>
                <path
                  d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"
                  fill={`url(#g${star})`}
                  stroke={starFill(star) ? '#f5a623' : 'currentColor'}
                  stroke-width="1.5"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
          {/each}
          {#if rating}<span class="val">{(rating / 2).toFixed(1)}</span>{/if}
        </div>
        <button class="fav" class:on={favorite} onclick={toggleFavorite} aria-label={t('favorites')} aria-pressed={favorite}>
          <svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-9-9.3C2 8 4 5 7 5c1.9 0 3.5 1 5 3 1.5-2 3.1-3 5-3 3 0 5 3 4 6.2-1.500 4.700-9 9.300-9 9.300z" fill={favorite ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg>
        </button>
      </div>

      {#if status}
        <button class="remove" disabled={busy} onclick={removeFromShelf}>{t('removeFromShelf')}</button>
      {/if}
    </section>

    {#if status === 'active' && media.type === 'book'}
      <MediaProgress mediaId={media.id} pages={media.pages} />
    {/if}
    {#if media.type === 'series'}
      <MediaEpisodes mediaId={media.id} />
    {/if}

    <section class="about">
      <h2>{t('description')}</h2>
      {#if description}
        <p class:clamp={long && !expanded}>{description}</p>
        {#if long}
          <button class="link" onclick={() => (expanded = !expanded)}>{expanded ? t('close') : t('loadMore')}</button>
        {/if}
      {:else}
        <p class="muted">{t('noDescription')}</p>
      {/if}
    </section>

    <MediaReviews mediaId={media.id} bind:own={ownReview} shelved={status !== null} />
  {/if}
</div>

<style>
  .page {
    padding-bottom: 24px;
  }
  .back {
    position: sticky;
    top: calc(var(--safe-top) + 8px);
    z-index: 2;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    margin: calc(var(--safe-top) + 8px) 0 -44px 12px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 50%;
    background: color-mix(in srgb, var(--bg) 70%, transparent);
    backdrop-filter: blur(8px);
  }
  .back svg {
    width: 20px;
    height: 20px;
  }
  .note {
    padding: 80px 16px;
    text-align: center;
    color: var(--text-muted);
    font-size: 0.875rem;
  }
  .hero {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: calc(var(--safe-top) + 24px) 20px 8px;
    text-align: center;
  }
  .cover {
    width: 56%;
    max-width: 240px;
    aspect-ratio: 2 / 3;
    overflow: hidden;
    border-radius: 14px;
    background: var(--container);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.5);
  }
  .cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .placeholder {
    height: 100%;
    padding: 12px;
    display: grid;
    place-items: center;
    color: var(--text-muted);
  }
  h1 {
    margin: 18px 0 0;
    font-size: 1.4rem;
    line-height: 1.2;
    letter-spacing: -0.01em;
  }
  .by {
    margin: 6px 0 0;
    color: var(--text-muted);
    font-size: 0.9rem;
  }
    .by a {
    color: var(--text);
    text-decoration: none;
    border-bottom: 1px solid var(--border);
  }
  .meta {
    margin: 2px 0 0;
    color: var(--text-muted);
    font-size: 0.8rem;
  }
  .genres {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
    margin: 12px 0 0;
    padding: 0;
  }
  .genres li {
    padding: 4px 10px;
    border: 1px solid var(--border-subtle);
    border-radius: 999px;
    background: var(--surface);
    font-size: 0.72rem;
    color: var(--text-muted);
  }
  .shelf {
    padding: 16px;
  }
  .statuses {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .statuses button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 11px 8px;
    border: 1px solid var(--border-subtle);
    border-radius: 12px;
    background: var(--surface);
    color: var(--text-muted);
    font-size: 0.85rem;
    font-weight: 500;
  }
  .statuses i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--c);
  }
  .statuses button.active {
    border-color: var(--c);
    background: color-mix(in srgb, var(--c) 18%, transparent);
    color: var(--text);
  }
  .rate {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 14px;
    padding: 6px 8px 6px 4px;
    border: 1px solid var(--border-subtle);
    border-radius: 14px;
    background: var(--surface);
  }
  .stars {
    display: flex;
    align-items: center;
  }
  .star {
    padding: 4px;
    border: 0;
    background: none;
    color: var(--text-muted);
  }
  .star svg {
    width: 30px;
    height: 30px;
    display: block;
  }
  .val {
    margin-left: 6px;
    font-weight: 600;
  }
  .fav {
    padding: 8px;
    border: 0;
    background: none;
    color: var(--text-muted);
  }
  .fav.on {
    color: #f0507a;
  }
  .fav svg {
    width: 26px;
    height: 26px;
    display: block;
  }
  .remove {
    width: 100%;
    margin-top: 12px;
    padding: 11px;
    border: 0;
    border-radius: 12px;
    background: color-mix(in srgb, var(--danger) 14%, transparent);
    color: var(--danger);
    font-weight: 500;
  }
  .about {
    padding: 0 16px;
  }
  h2 {
    margin: 8px 0 6px;
    font-size: 1rem;
  }
  .about p {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.5;
    color: var(--text);
    white-space: pre-line;
  }
  .about p.clamp {
    display: -webkit-box;
    -webkit-line-clamp: 6;
    line-clamp: 6;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .muted {
    color: var(--text-muted);
  }
  .link {
    margin-top: 6px;
    padding: 4px 0;
    border: 0;
    background: none;
    color: var(--primary);
    font-weight: 500;
  }
</style>
