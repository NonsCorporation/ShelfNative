<script lang="ts">
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { refreshUnread } from '@/state/shelf.svelte'
  import { postPath, userPath } from '@/lib/paths'
  import { shortTimeAgo } from '@/services/activityService'
  import { getNotifications, markAllRead, type LibNotification, type NotificationType } from '@/services/notificationService'
  import Avatar from '@/ui/Avatar.svelte'
  import Empty from '@/ui/Empty.svelte'
  import Icon, { type IconName } from '@/ui/Icon.svelte'
  import Skeleton from '@/ui/Skeleton.svelte'

  // What others did about you. Seen here, it is read.
  const KIND: Record<NotificationType, [IconName, string]> = {
    comment: ['comment', '#4f8fe0'], reply: ['reply', '#8b6fe0'], like: ['heart', '#e0567a'], suggestion_approved: ['done', 'var(--done)'], suggestion_rejected: ['close', 'var(--danger)'],
    friend_request: ['personPlus', 'var(--accent)'], friend_accepted: ['people', 'var(--done)'], follow: ['person', '#4f8fe0'],
  }
  let items = $state.raw<LibNotification[] | null>(null)
  let total = $state(0)
  let busy = $state(false)
  async function more() {
    busy = true
    await getNotifications(30, items?.length ?? 0).then((r) => ((items = [...(items ?? []), ...(r.items ?? [])]), (total = r.total)), failed)
    busy = false
  }
  $effect(() => void more().then(markAllRead).then(refreshUnread).catch(() => {}))
  const to = (n: LibNotification) => (n.post_id ? postPath(n.post?.uuid ?? n.post_id) : n.type === 'friend_request' ? '/friends?tab=requests' : n.actor?.username ? userPath(n.actor.username) : n.post?.media_uuid ? `/b/${n.post.media_uuid}` : undefined)
</script>

<div class="page col">
  <h1>{t('notifications')}</h1>
  {#if !items}<Skeleton count={6} />
  {:else if !items.length}<Empty icon="bell" title={t('notifyNone')} />
  {:else}
    <div>
      {#each items as n (n.id)}
        {@const [icon, color] = KIND[n.type] ?? ['bell', 'var(--muted)']}
        <a class="row" href={to(n)} class:new={n.read_at == null}>
          <span class="face">{#if n.actor}<Avatar id={n.actor.id} url={n.actor.avatar_url} name={n.actor.name} size={44} /><i style:background={color}><Icon name={icon} size={12} /></i>{:else}<b style:color><Icon name={icon} size={22} /></b>{/if}</span>
          <span class="grow">
            <span>{#if n.actor}<span class="strong">{n.actor.name || n.actor.username}</span>{/if} {t(`notify_${n.type}`)}{#if n.post?.media_title}{' '}<span class="strong">{n.post.media_title}</span>{/if}</span>
            {#if n.comment?.body}<span class="muted small clamp2">{n.comment.body.replace(/<[^>]+>/g, ' ')}</span>{/if}
            <span class="muted tiny">{shortTimeAgo(n.created_at)}</span>
          </span>
          {#if n.read_at == null}<em></em>{/if}
        </a>
      {/each}
    </div>
    {#if items.length < total}<button class="btn soft" disabled={busy} onclick={more}>{t('loadMore')}</button>{/if}
  {/if}
</div>

<style>
  .page { max-width: 640px; margin: 0 auto; gap: 1rem; }
  a { gap: 0.9rem; padding: 0.7rem; margin: 0 -0.7rem; border-radius: 16px; }
  a:hover { background: var(--fill); }
  .face { position: relative; flex-shrink: 0; }
  .face i { position: absolute; right: -4px; bottom: -3px; display: grid; place-items: center; width: 21px; height: 21px; border-radius: 50%; color: #fff; box-shadow: 0 0 0 2.5px var(--bg); }
  .face b { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; background: var(--fill); }
  .grow > span { display: block; }
  .grow > .clamp2 { display: -webkit-box; }
  em { width: 9px; height: 9px; border-radius: 50%; background: var(--accent); flex-shrink: 0; }
</style>
