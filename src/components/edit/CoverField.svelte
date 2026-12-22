<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { librarian } from '@/state/edit.svelte'
  import { downloadCoverToB2 } from '@/lib/api'
  import Icon from '@/ui/Icon.svelte'
  // A picture's address, and a button that keeps a copy of it with us.
  let { value = $bindable(), label = t('coverUrl') }: { value: string; label?: string } = $props()
  let busy = $state(false)
  async function keep() {
    busy = true
    await downloadCoverToB2(value).then((u) => (value = u), failed)
    busy = false
  }
</script>

<label class="field"><span>{label}</span><span class="row"><input class="input grow" bind:value placeholder="https://…" />{#if librarian()}<button type="button" class="btn small" disabled={!value || busy} title={t('keepCopyHint')} onclick={keep}><Icon name="cloud" size={15} />{t(busy ? 'saving' : 'keepCopy')}</button>{/if}</span></label>
