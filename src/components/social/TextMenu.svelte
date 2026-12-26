<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { copy, toast } from '@/state/app.svelte'
  import { reviewToPlainText } from '@/lib/reviewText'
  import Icon from '@/ui/Icon.svelte'
  import Popover from '@/ui/Popover.svelte'
  // What can be done with something someone wrote.
  let { text, onreply, ondelete }: { text: string; onreply?: () => void; ondelete?: () => void } = $props()
</script>

<Popover label={t('more')} icon="more" menu width={190} class="dots">
  {#snippet children()}
    <button onclick={() => copy(reviewToPlainText(text), t('copied'))}><Icon name="copy" size={17} />{t('copy')}</button>
    {#if onreply}<button onclick={onreply}><Icon name="reply" size={17} />{t('reply')}</button>{/if}
    <button onclick={() => toast(t('soon'))}><Icon name="info" size={17} />{t('commentReport')}</button>
    {#if ondelete}<hr /><button class="danger" onclick={ondelete}><Icon name="trash" size={17} />{t('delete')}</button>{/if}
  {/snippet}
</Popover>
