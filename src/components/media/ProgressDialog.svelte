<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed, toast } from '@/state/app.svelte'
  import { authedFetch } from '@/lib/api'
  import { mediaPath } from '@/lib/paths'
  import { navigate } from '@/state/router.svelte'
  import { libraryService } from '@/services/libraryService'
  import { showDate } from '@/lib/dates'
  import type { MediaItem, ShelfStatus } from '@/types'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'
  import IconButton from '@/ui/IconButton.svelte'
  import Popover from '@/ui/Popover.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import Head from './Head.svelte'

  // How far you are: the page or percent of a book, the episodes of a series, with a note if there is one to make.
  let { item, onClose, onDone, onNext }: { item: MediaItem; onClose: () => void; onDone: () => void; onNext: (s: ShelfStatus) => void } = $props()

  type Episode = { id: number; season: number; number: number; title?: string; overview?: string; air_date?: string; still_url?: string }
  type Episodes = { seasons: { season: number; episodes: Episode[] }[]; watched: Record<string, number>; watched_count: number; total: number }

  // svelte-ignore state_referenced_locally
  const book = item.type === 'book'
  let mode = $state<'pages' | 'pct'>('pages')
  let value = $state<number | null>(null)
  // svelte-ignore state_referenced_locally
  let total = $state(item.pages ?? 0)
  // svelte-ignore state_referenced_locally
  let custom = $state(!!item.customPages)
  let fixing = $state(false)
  let newTotal = $state<number | null>(null)
  let note = $state('')
  let share = $state(true)
  let busy = $state(false)
  let eps = $state<Episodes | null>(null)
  let open = $state<Record<number, boolean>>({})
  let touched = false

  // svelte-ignore state_referenced_locally
  if (book)
    libraryService.getProgress(item.id).then(([last]) => {
      if (!last) return
      if (!last.page && last.progress_pct) mode = 'pct'
      value = last.page || last.progress_pct || null
    }, () => {})
  else
    // svelte-ignore state_referenced_locally
    authedFetch(`/api/media/${item.id}/episodes`).then(async (r) => (eps = r.ok ? await r.json() : { seasons: [], watched: {}, watched_count: 0, total: 0 }), failed)

  const pct = $derived(Math.min(100, mode === 'pct' ? (value ?? 0) : total ? ((value ?? 0) / total) * 100 : 0))
  const page = $derived(mode === 'pages' ? Math.round(value ?? 0) : Math.round(((value ?? 0) / 100) * total))
  const over = $derived(mode === 'pages' && total > 0 && (value ?? 0) > total)

  function turn(to: 'pages' | 'pct') {
    if (to === mode) return
    value = value ? Math.round(to === 'pct' ? pct : page) || null : value
    mode = to
  }
  function fix() {
    if (newTotal && newTotal > 0) {
      total = newTotal
      custom = touched = true
      libraryService.setCustomPages(item.id, newTotal).catch(failed)
    }
    fixing = false
  }
  async function save() {
    busy = true
    try {
      const p = book ? Math.round(pct) : eps?.total ? Math.round((eps.watched_count / eps.total) * 100) : 0
      await libraryService.logProgress(item.id, { ...(book ? { page } : {}), pct: p, note: note.trim(), share })
      toast(book ? `${t('progressUpdated')} · ${p}%` : t('progressUpdated'))
      onDone()
    } catch (e) {
      failed(e)
    }
    busy = false
  }
  async function watch(ep: Episode) {
    if (!eps) return
    const on = !eps.watched[ep.id]
    if (on) eps.watched[ep.id] = Math.floor(Date.now() / 1000)
    else delete eps.watched[ep.id]
    eps.watched_count += on ? 1 : -1
    touched = true
    await libraryService.setEpisodeWatched(ep.id, on).catch(failed)
  }
  const close = () => (touched ? onDone() : onClose())
</script>

<Dialog title={t('updateProgress')} onClose={close} action={{ label: busy ? t('saving') : t('save'), run: save, disabled: busy || (book ? !value || value <= 0 : !note.trim()) }}>
  <div class="col">
    <button class="head" onclick={() => { close(); navigate(mediaPath(item)) }}><Head {item} /></button>
    {#if book}
      <div class="row between"><span class="label">{t(mode === 'pages' ? 'currentPage' : 'percentLabel')}</span><Tabs value={mode} options={[{ id: 'pages', label: t('pagesLabel') }, { id: 'pct', label: '%' }]} onpick={turn} /></div>
      <div class="row big">
        <!-- svelte-ignore a11y_autofocus -->
        <input class="nums" type="number" inputmode="decimal" min="0" max={mode === 'pct' ? 100 : total || undefined} bind:value placeholder="0" autofocus />
        <span class="muted nums">{mode === 'pct' ? '%' : total ? `/ ${total}` : ''}</span>
        <span class="grow"></span>
        <span class="muted small nums">{mode === 'pages' ? (total ? `${Math.round(pct)}%` : '') : total ? t('pageN', { page }) : ''}</span>
        <IconButton icon="pencil" size={16} label={t('wrongPageCount')} pressed={fixing} onclick={() => ((fixing = !fixing), (newTotal = total || null))} />
      </div>
      <div class="bar" class:over><i style:width="{pct}%"></i></div>
      {#if custom && !fixing}<span class="muted tiny">{t('customPagesHintSelf')}</span>{/if}
      {#if fixing}
        <div class="card col fix">
          <p class="small muted">{t('wrongPageCountPrompt')}</p>
          <div class="row"><input class="input grow" type="number" min="1" bind:value={newTotal} placeholder={t('numberOfPages')} aria-label={t('numberOfPages')} /><button class="btn soft" onclick={fix}>{t('save')}</button></div>
          <button class="btn ghost small" onclick={() => { close(); navigate(mediaPath(item)) }}>{t('changeEdition')}</button>
        </div>
      {/if}
    {:else if !eps}<Skeleton count={3} />
    {:else if !eps.total}<p class="muted center">{t('noEpisodes')}</p>
    {:else}
      <div class="bar"><i style:width="{(eps.watched_count / eps.total) * 100}%"></i></div>
      <span class="small muted">{t('watchedOfTotal', { watched: eps.watched_count, total: eps.total })}</span>
      {#each eps.seasons as s (s.season)}
        {@const seen = s.episodes.filter((e) => eps!.watched[e.id]).length}
        {@const shown = open[s.season] ?? seen < s.episodes.length}
        <div>
          <button class="row between season" aria-expanded={shown} onclick={() => (open[s.season] = !shown)}><span class="strong">{s.season ? `${t('season')} ${s.season}` : t('specials')}</span><span class="muted small nums">{seen}/{s.episodes.length}</span></button>
          {#if shown}
            <div class="eps">
              {#each s.episodes as ep (ep.id)}
                <div class="ep">
                  <button class="nums" class:on={eps.watched[ep.id]} title={ep.title} aria-pressed={!!eps.watched[ep.id]} onclick={() => watch(ep)}>{ep.number}</button>
                  <Popover label={t('episodeInfo')} class="why" width={250}>
                    {#snippet trigger()}<Icon name="info" size={12} />{/snippet}
                    {#snippet children()}
                      <h3>{ep.title || `S${ep.season}E${ep.number}`}</h3>
                      <p class="muted tiny">S{ep.season} · E{ep.number}{ep.air_date ? ` · ${showDate(ep.air_date)}` : ''}</p>
                      {#if ep.overview}<p class="small">{ep.overview}</p>{/if}
                    {/snippet}
                  </Popover>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {/each}
    {/if}
    <label class="field"><span>{t('progressNote')}</span><textarea class="input" bind:value={note} placeholder={t('progressNotePlaceholder')}></textarea></label>
    <label class="row between"><span>{t('shareToFeed')}</span><input type="checkbox" role="switch" bind:checked={share} /></label>
    <hr />
    <div class="row wrap">
      <span class="muted small grow">{t(book ? 'finishedReadingHint' : 'finishedWatchingHint')}</span>
      <button class="btn ghost" onclick={() => onNext('dnf')}>{t('didNotFinish')}</button>
      <button class="btn soft" onclick={() => onNext('done')}><Icon name="done" size={17} />{t('imFinished')}</button>
    </div>
  </div>
</Dialog>

<style>
  .col { gap: 0.9rem; }
  .head { text-align: left; }
  .big input { width: 5.2ch; border: 0; outline: 0; background: none; color: var(--fg); font: inherit; font-size: 2.3rem; font-weight: 680; letter-spacing: -0.02em; -moz-appearance: textfield; appearance: textfield; }
  .big input::-webkit-inner-spin-button { display: none; }
  .bar { height: 7px; border-radius: 99px; overflow: hidden; background: var(--fill); }
  .bar i { display: block; height: 100%; border-radius: inherit; background: var(--accent); transition: width 200ms ease; }
  .over i { background: var(--danger); }
  .fix { gap: 0.6rem; }
  .season { width: 100%; min-height: 36px; }
  .eps { display: grid; grid-template-columns: repeat(auto-fill, minmax(44px, 1fr)); gap: 6px; }
  .ep { position: relative; }
  .ep > button:first-child { width: 100%; height: 40px; border-radius: 10px; background: var(--fill); font-weight: 560; }
  .ep > .on { background: var(--accent) !important; color: var(--bg); }
  .ep :global(.why) { position: absolute; top: -4px; right: -4px; display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; color: var(--muted); background: var(--bg); box-shadow: 0 0 0 1px var(--line); opacity: 0; }
  .ep:hover :global(.why), .ep :global(.why:focus-visible), :global(html.mobile) .ep :global(.why) { opacity: 1; }
</style>
