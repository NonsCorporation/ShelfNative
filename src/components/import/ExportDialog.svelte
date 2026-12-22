<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed, toast } from '@/state/app.svelte'
  import { authedFetch } from '@/lib/api'
  import { saveFile } from '@/lib/native'
  import { collectionService } from '@/services/collectionService'
  import type { Collection, MediaType } from '@/types'
  import DateField from '@/ui/DateField.svelte'
  import Dialog from '@/ui/Dialog.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Tabs from '@/ui/Tabs.svelte'

  // Your library as a file, with the columns you want in it, called what you want them called.
  let { onClose }: { onClose: () => void } = $props()
  const STATUS = [['wishlist', 'shelfWishlist'], ['active', 'shelfActive'], ['done', 'shelfDone'], ['dnf', 'shelfDNF']] as const
  const CORE = [['title', 'exportFieldTitle'], ['type', 'exportFieldType'], ['status', 'exportFieldStatus']] as const
  const GROUPS = [
    ['exportGroupBasic', [['original_title', 'exportFieldOriginalTitle'], ['author', 'exportFieldAuthor'], ['year', 'exportFieldYear'], ['genre', 'exportFieldGenre']]],
    ['exportGroupDates', [['started_at', 'exportFieldStartedAt'], ['finished_at', 'exportFieldFinishedAt'], ['added_at', 'exportFieldAddedAt']]],
    ['exportGroupPersonal', [['rating', 'exportFieldRating'], ['review', 'exportFieldReview'], ['collections', 'exportFieldCollections'], ['favorite', 'exportFieldFavorite']]],
    ['exportGroupBooks', [['pages', 'exportFieldPages'], ['isbn', 'exportFieldISBN'], ['language', 'exportFieldLanguage'], ['publisher', 'exportFieldPublisher']]],
    ['exportGroupMedia', [['duration_min', 'exportFieldDuration']]],
  ] as const
  const ALL: string[] = GROUPS.flatMap((g) => g[1].map((f) => f[0] as string))
  let format = $state<'csv' | 'json'>('csv')
  let type = $state<'' | MediaType>('')
  let status = $state<string[]>(STATUS.map((s) => s[0]))
  let collection = $state('')
  let from = $state('')
  let to = $state('')
  let fields = $state([...ALL])
  let names = $state<Record<string, string>>({})
  let collections = $state.raw<Collection[]>([])
  let busy = $state(false)
  void collectionService.listCollections().then((c) => (collections = c), () => {})
  // At least one has to stay.
  const flip = (list: string[], k: string) => (!list.includes(k) ? [...list, k] : list.length > 1 ? list.filter((x) => x !== k) : list)
  async function run() {
    busy = true
    try {
      const p = new URLSearchParams({ format })
      if (type) p.set('type', type)
      if (status.length < STATUS.length) p.set('status', status.join(','))
      if (collection) p.set('collection_id', collection)
      if (from) p.set('from', from)
      if (to) p.set('to', to)
      if (fields.length < ALL.length) p.set('fields', fields.join(','))
      for (const [k, v] of Object.entries(names)) if (v.trim() && v.trim() !== k) p.set(`rename_${k}`, v.trim())
      const res = await authedFetch(`/api/export?${p}`)
      if (!res.ok) throw new Error(t('exportFailed'))
      const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `someshelf-export.${format}`
      if (await saveFile(name, await res.blob())) {
        toast(t('saved'))
        onClose()
      }
    } catch (e) {
      failed(e)
    }
    busy = false
  }
</script>

<Dialog title={t('exportLibrary')} width={560} {onClose} action={{ label: t(busy ? 'exporting' : 'exportDownload'), run, disabled: busy }}>
  <div class="col all">
    <div><p class="label">{t('exportFormat')}</p><Tabs value={format} options={[{ id: 'csv', label: 'CSV' }, { id: 'json', label: 'JSON' }]} onpick={(v) => (format = v)} /><p class="muted small hint">{t(format === 'csv' ? 'exportCsvHint' : 'exportJsonHint')}</p></div>
    <div><p class="label">{t('exportType')}</p><Tabs value={type} options={[{ id: '', label: t('allItems') }, { id: 'book', label: t('book') }, { id: 'movie', label: t('movie') }, { id: 'series', label: t('series') }]} onpick={(v) => (type = v)} /></div>
    <div><p class="label">{t('exportStatus')}</p><div class="row wrap">{#each STATUS as [k, l] (k)}<button class="chip" class:on={status.includes(k)} aria-pressed={status.includes(k)} onclick={() => (status = flip(status, k))}>{t(l)}</button>{/each}</div></div>
    {#if collections.length}<label><span class="label">{t('exportCollection')}</span><select class="input" bind:value={collection}><option value="">{t('allCollections')}</option>{#each collections as c (c.id)}<option value={String(c.id)}>{c.name}</option>{/each}</select></label>{/if}
    <div><p class="label">{t('exportFinishedRange')}</p><div class="row"><div class="grow"><DateField bind:value={from} max={to || undefined} /></div>—<div class="grow"><DateField bind:value={to} min={from || undefined} /></div></div></div>
    <details>
      <summary class="row strong"><span class="grow">{t('exportFields')}</span><span class="muted small nums">{fields.length} / {ALL.length}</span><Icon name="sortDown" size={14} /></summary>
      <div class="row small"><button class="accent" onclick={() => (fields = [...ALL])}>{t('exportSelectAll')}</button><button class="accent" onclick={() => (fields = [ALL[0]])}>{t('exportSelectNone')}</button></div>
      {#snippet field(k: string, l: string, fixed = false)}<div class="row f"><label class="row grow"><input type="checkbox" checked={fixed || fields.includes(k)} disabled={fixed} onchange={(e) => { fields = flip(fields, k); e.currentTarget.checked = fields.includes(k) }} />{t(l)}</label><input class="input" aria-label="{t('exportColKey')}: {t(l)}" value={names[k] ?? k} onchange={(e) => { names[k] = e.currentTarget.value; if (!names[k].trim()) e.currentTarget.value = names[k] = k }} /></div>{/snippet}
      <p class="label">{t('exportGroupCore')}</p>{#each CORE as [k, l] (k)}{@render field(k, l, true)}{/each}
      {#each GROUPS as [g, list] (g)}<p class="label">{t(g)}</p>{#each list as [k, l] (k)}{@render field(k, l)}{/each}{/each}
    </details>
  </div>
</Dialog>

<style>
  .all { gap: 1.2rem; }
  .label { display: block; margin-bottom: 0.45rem; }
  .hint { margin-top: 0.4rem; }
  summary { cursor: pointer; padding: 0.4rem 0; list-style: none; }
  details .label { margin: 1rem 0 0.3rem; }
  .f { padding: 0.15rem 0; }
  .f .input { width: 11rem; min-height: 32px; padding-block: 0.2rem; font-size: 0.85rem; }
</style>
