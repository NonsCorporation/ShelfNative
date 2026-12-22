<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { signedIn } from '@/state/auth.svelte'
  import { addLike, addReviewLike, getLikeStatus, getReviewLikeStatus, removeLike, removeReviewLike } from '@/services/postLikeService'
  import IconButton from '@/ui/IconButton.svelte'

  let { post, review, size = 18 }: { post?: number; review?: number; size?: number } = $props()
  let liked = $state(false)
  let count = $state(0)
  let busy = false
  $effect(() => {
    void (review ? getReviewLikeStatus(review) : getLikeStatus(post!)).then((s) => ((liked = s.liked), (count = s.count)), () => {})
  })
  async function toggle() {
    if (busy || !signedIn()) return
    busy = true
    const on = !liked
    liked = on
    count += on ? 1 : -1
    await (review ? (on ? addReviewLike : removeReviewLike)(review) : (on ? addLike : removeLike)(post!)).catch(() => ((liked = !on), (count += on ? -1 : 1)))
    busy = false
  }
</script>

<IconButton icon="heart" label={t('like')} {size} pressed={liked} filled={liked} count={count || undefined} onclick={toggle} />
