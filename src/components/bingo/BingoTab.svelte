<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { auth, signedIn } from '@/state/auth.svelte'
  import { navigate } from '@/state/router.svelte'
  import { bingoPath, bingos, type BingoKind } from '@/lib/bingo.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon from '@/ui/Icon.svelte'
  import Tabs from '@/ui/Tabs.svelte'
  import BingoEditor from './BingoEditor.svelte'
  import BoardCard from './BoardCard.svelte'
  // The bingos you made.
  let kind = $state<'all' | BingoKind>('all')
  let creating = $state(false)
  const shown = $derived(bingos.mine.filter((b) => kind === 'all' || b.kind === kind))
</script>

<div class="row between wrap"><p class="muted small grow">{t('bingoSubtitle')}</p><button class="btn primary" onclick={() => signedIn() && (creating = true)}><Icon name="plus" size={16} />{t('bingoNew')}</button></div>
{#if bingos.mine.length}
  <Tabs value={kind} options={[{ id: 'all', label: t('all') }, { id: 'list', label: t('bingoKindList') }, { id: 'prompt', label: t('bingoKindPrompt') }]} onpick={(k) => (kind = k)} />
  <div class="boards">{#each shown as b (b.id)}<BoardCard board={b} runs={bingos.runs[b.id]} revisions={bingos.revisions[b.id]} by={false} />{/each}</div>
{:else}<Empty icon="bingo" title={t('bingoNoneYet')} text={t('bingoNoneHint')} />{/if}
{#if creating}<BingoEditor author={auth.user?.name || auth.user?.username || ''} onClose={() => (creating = false)} onsave={(b) => { bingos.save(b); creating = false; navigate(bingoPath(b.id)) }} />{/if}

<style>
  .boards { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 0.9rem; }
</style>
