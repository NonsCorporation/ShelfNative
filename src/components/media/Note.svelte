<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { libraryService } from '@/services/libraryService'
  import Icon from '@/ui/Icon.svelte'

  // Your own note about it. Nobody else sees it.
  let { id, note, onchange }: { id: string; note?: string; onchange?: (n: string) => void } = $props()
  let text = $derived(note ?? '')
  let editing = $state(false)
  let draft = $state('')
  async function save() {
    text = draft.trim()
    editing = false
    onchange?.(text)
    await libraryService.setNote(id, text).catch(failed)
  }
</script>

<section>
  <h3 class="row"><Icon name="lock" size={15} />{t('privateNote')}</h3>
  {#if editing}
    <!-- svelte-ignore a11y_autofocus -->
    <textarea class="input" bind:value={draft} placeholder={t('privateNotePlaceholder')} autofocus onkeydown={(e) => (e.ctrlKey || e.metaKey) && e.key === 'Enter' && (e.stopPropagation(), save())}></textarea>
    <div class="row"><span class="muted tiny grow">{t('onlyVisibleToYou')}</span><button class="btn ghost small" onclick={() => (editing = false)}>{t('cancel')}</button><button class="btn primary small" onclick={save}>{t('save')}</button></div>
  {:else}
    <button class="note" class:muted={!text} onclick={() => ((draft = text), (editing = true))}>{text || t('addPrivateNote')}</button>
  {/if}
</section>

<style>
  section { display: flex; flex-direction: column; gap: 0.5rem; }
  h3 { gap: 0.4rem; }
  .note { padding: 0.65rem 0.85rem; border-radius: 12px; background: var(--fill); text-align: left; font-size: 0.9rem; white-space: pre-wrap; }
</style>
