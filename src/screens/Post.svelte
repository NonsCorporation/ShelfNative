<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { loadMine } from '@/state/library.svelte'
  import { back } from '@/state/router.svelte'
  import { getPost, type Activity } from '@/services/activityService'
  import Empty from '@/ui/Empty.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'
  import Post from '@/components/feed/Post.svelte'
  let { id }: { id: string } = $props()
  let post = $state.raw<Activity | null | undefined>()
  let count = $state(0)
  $effect(() => {
    void getPost(id).then((p) => (post = p), () => (post = null))
    void loadMine()
  })
</script>

<div class="one">
  {#if post === undefined}<Skeleton count={2} />
  {:else if !post}<Empty icon="comment" title={t('postNotFound')} text={t('postNotFoundDesc')} />
  {:else}<Post {post} whole {count} oncount={(n) => (count = n)} ongone={back} />{/if}
</div>

<style>.one { max-width: 640px; margin: 0 auto; }</style>
