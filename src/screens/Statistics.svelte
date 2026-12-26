<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { page as ownPage } from '@/state/router.svelte'
  import { authedFetch } from '@/lib/api'
  import { libraryService } from '@/services/libraryService'
  import type { MediaItem, MediaType } from '@/types'
  import Empty from '@/ui/Empty.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import Calendar from '@/components/stats/Calendar.svelte'
  import Numbers from '@/components/stats/Numbers.svelte'
  import Recap from '@/components/stats/Recap.svelte'

  // Your reading and watching in numbers, and on a calendar.
  const at = ownPage()
  const tab = $derived(at.get('tab') === 'calendar' ? 'calendar' : 'stats')
  let items = $state.raw<MediaItem[] | null>(null)
  let finished = $state.raw<{ at: number; type: MediaType }[]>([])
  $effect(() => {
    void libraryService.getItems().then((l) => (items = l), () => (items = []))
    const y = new Date().getFullYear()
    void authedFetch(`/api/calendar?from=${new Date(y - 5, 0, 1).getTime() / 1000}&to=${new Date(y + 1, 0, 1).getTime() / 1000}`)
      .then(async (r) => (r.ok ? ((await r.json()).events ?? []) : []), () => [])
      .then((l: { type: string; at: number; media?: { type: MediaType } }[]) => (finished = l.flatMap((e) => (e.type === 'finished' && e.media ? [{ at: e.at, type: e.media.type }] : []))))
  })
</script>

<div class="page col">
  <h1>{t('statistics')}</h1>
  <Tabs line value={tab} options={[{ id: 'stats', label: t('statistics'), icon: 'stats' }, { id: 'calendar', label: t('calendar'), icon: 'calendar' }]} onpick={(v) => at.set({ tab: v === 'stats' ? null : v })} />
  {#if !items}<Skeleton count={4} />
  {:else if !items.length}<Empty icon="stats" title={t('statsNoData')} />
  {:else if tab === 'calendar'}<Calendar {items} />
  {:else}<Recap {items} /><Numbers {items} {finished} />{/if}
</div>

<style>.page { max-width: 1060px; margin: 0 auto; gap: 1.3rem; }</style>
