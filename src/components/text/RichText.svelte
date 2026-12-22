<script lang="ts">
  import DOMPurify from 'dompurify'

  // What someone wrote: HTML from the editor, or old plain text. A tap uncovers a spoiler. `lines` cuts it short.
  let { html, lines = 0 }: { html: string; lines?: number } = $props()
  const rich = $derived(/<[a-z][\s\S]*>/i.test(html))
  const clean = $derived(rich ? DOMPurify.sanitize(html, { ADD_ATTR: ['data-spoiler'], FORBID_TAGS: ['style', 'form', 'input', 'button', 'iframe'], FORBID_ATTR: ['style'] }) : '')
  function reveal(e: MouseEvent) {
    const s = (e.target as Element).closest('[data-spoiler]')
    if (!s || s.classList.contains('revealed')) return
    e.preventDefault()
    e.stopPropagation()
    s.classList.add('revealed')
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="text rich" class:short={lines > 0} class:plain={!rich} style:--lines={lines || undefined} onclick={reveal}>
  {#if rich}{@html clean}{:else}{html}{/if}
</div>

<style>
  .rich { line-height: 1.55; overflow-wrap: anywhere; }
  .plain { white-space: pre-wrap; }
  .short { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: var(--lines); line-clamp: var(--lines); overflow: hidden; }
</style>
