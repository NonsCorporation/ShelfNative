<script lang="ts">
  import { looksLikeHtml, MAX_PREVIEWS, prepareHtml, URL_RE } from '@/lib/chatFormat'
  import { parseLink, type LinkRef } from '@/lib/linkPreview'
  import LinkCard from './LinkCard.svelte'
  // What a message says: plain words with their links, or the editor's HTML, cleaned.
  let { content }: { content: string } = $props()
  const rich = $derived(looksLikeHtml(content) ? prepareHtml(content) : null)
  const parts = $derived.by(() => {
    if (rich) return []
    const out: { text: string; link?: boolean }[] = []
    let last = 0
    for (const m of content.matchAll(URL_RE)) {
      if (m.index > last) out.push({ text: content.slice(last, m.index) })
      out.push({ text: m[0], link: true })
      last = m.index + m[0].length
    }
    if (last < content.length) out.push({ text: content.slice(last) })
    return out
  })
  const links = $derived.by(() => {
    if (rich) return rich.links
    const found = new Map<string, LinkRef>()
    for (const p of parts) {
      const l = p.link && parseLink(p.text)
      if (l && found.size < MAX_PREVIEWS) found.set(`${l.kind}:${l.id}`, l)
    }
    return [...found.values()]
  })
  const reveal = (e: Event) => (e.target as Element).closest('.spoiler-text')?.classList.toggle('revealed')
</script>

{#if rich}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="text rich" onclick={reveal}>{@html rich.html}</div>
{:else}<div class="text plain">{#each parts as p, i (i)}{#if p.link}<a href={p.text}>{p.text}</a>{:else}{p.text}{/if}{/each}</div>{/if}
{#each links as l (`${l.kind}:${l.id}`)}<LinkCard link={l} />{/each}

<style>
  .text { overflow-wrap: anywhere; }
  .plain { white-space: pre-wrap; }
  a, .rich :global(a) { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
  .rich :global(blockquote) { color: inherit; opacity: 0.8; }
</style>
