<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { librarianService, type BulkJob } from '@/services/librarianService'
  import Dialog from '@/ui/Dialog.svelte'
  import Tabs from '@/ui/Tabs.svelte'

  // The most popular films or series of TMDB, brought over by the hundred. The server goes on when this is closed.
  let { onClose }: { onClose: () => void } = $props()
  let type = $state<'movie' | 'series'>('movie')
  let count = $state(100)
  let job = $state.raw<BulkJob | null>(null)
  let starting = $state(false)
  let open = true
  $effect(() => () => void (open = false))
  const running = $derived(starting || job?.status === 'running')
  const pct = $derived(job?.status === 'done' ? 100 : job?.total ? Math.round((job.processed / job.total) * 100) : 0)
  async function start() {
    starting = true
    job = null
    const n = Math.max(1, Math.min(1000, Math.round(count) || 1))
    const id = await librarianService.tmdbBulkImport(type, n).catch((e) => (failed(e), null))
    while (id && open) {
      const now: BulkJob | null = await librarianService.tmdbBulkStatus(id).catch(() => null)
      if (now) job = now
      if (now && now.status !== 'running') break
      await new Promise((r) => setTimeout(r, 1500))
    }
    starting = false
  }
</script>

<Dialog title={t('bulkTitle')} {onClose} action={{ label: t(running ? 'importing' : 'bulkStart'), run: start, disabled: running }}>
  <div class="col body">
    <p class="muted small">{t('bulkHint')}</p>
    <Tabs value={type} options={[{ id: 'movie', label: t('movies'), icon: 'film' }, { id: 'series', label: t('seriesPlural'), icon: 'tv' }]} onpick={(v) => running || (type = v)} />
    <div class="row wrap">{#each [100, 250, 500, 1000] as n (n)}<button class="chip" class:on={count === n} disabled={running} onclick={() => (count = n)}>{n}</button>{/each}<input class="input nums n" type="number" min="1" max="1000" aria-label={t('bulkTitle')} bind:value={count} disabled={running} /></div>
    {#if job}
      <div class="bar"><i style:width="{pct}%"></i></div>
      <p class="small nums muted">{job.processed} / {job.total} · {t('bulkCreated')} {job.created} · {t('bulkSkipped')} {job.skipped}{job.failed ? ` · ${t('bulkFailed')} ${job.failed}` : ''}{job.status === 'done' ? ` · ${t('bulkDoneLabel')}` : ''}</p>
      {#if job.error}<p class="bad small">{job.error}</p>{/if}
    {/if}
  </div>
</Dialog>

<style>
  .body { gap: 1rem; }
  .n { width: 100px; }
  .bar { height: 8px; border-radius: 999px; background: var(--fill); overflow: hidden; }
  i { display: block; height: 100%; border-radius: inherit; background: var(--accent); transition: width 300ms ease; }
</style>
