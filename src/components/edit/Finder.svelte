<script lang="ts" generics="T extends { name: string }">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Search from '@/ui/Search.svelte'

  // Something found by its name, or made if there is none of that name.
  let { placeholder, find, make, making, onpick }: { placeholder: string; find: (q: string) => Promise<T[]>; make?: (name: string) => Promise<T>; making?: (name: string) => string; onpick: (x: T) => void } = $props()
  let q = $state('')
  let found = $state.raw<T[]>([])
  let looked = $state('')
  $effect(() => {
    const term = q.trim()
    if (!term) return void ((found = []), (looked = ''))
    const timer = setTimeout(() => find(term).then((r) => ((found = r), (looked = term)), () => (found = [])), 250)
    return () => clearTimeout(timer)
  })
  const pick = (x: T) => { q = ''; onpick(x) }
</script>

<div class="finder">
  <Search bind:value={q} {placeholder} />
  {#if q.trim()}
    {#each found.slice(0, 8) as x, i (i)}<button class="row small strong" onclick={() => pick(x)}>{x.name}</button>{/each}
    {#if make && looked === q.trim() && !found.some((x) => x.name.toLowerCase() === looked.toLowerCase())}<button class="row small accent" onclick={() => make!(looked).then(pick, failed)}><Icon name="plus" size={15} />{making?.(looked) ?? looked}</button>
    {:else if looked === q.trim() && !found.length}<p class="muted small">{t('noResults')}</p>{/if}
  {/if}
</div>

<style>.finder { display: grid; gap: 0.2rem; min-width: 0; } button { padding: 0.5rem 0.7rem; border-radius: 10px; text-align: left; } button:hover { background: var(--fill); }</style>
