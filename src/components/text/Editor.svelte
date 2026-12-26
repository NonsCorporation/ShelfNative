<script lang="ts">
  import { Editor } from '@tiptap/core'
  import { onMount, type Snippet } from 'svelte'
  import { extensions } from '@/lib/richText'
  import { t } from '@/state/i18n.svelte'
  import IconButton from '@/ui/IconButton.svelte'

  let { value = $bindable(''), kind = 'review', placeholder = '', autofocus = false, slim = false, tools, onready, onkey }: {
    value?: string
    kind?: 'review' | 'post'
    placeholder?: string
    autofocus?: boolean
    /** One line that grows (a message): its buttons show while it is written in. */
    slim?: boolean
    /** More buttons, after the ones for the text. */
    tools?: Snippet
    onready?: (e: Editor) => void
    /** A key pressed in it: true if that was all it should do. */
    onkey?: (e: KeyboardEvent) => boolean
  } = $props()

  let host: HTMLElement
  let editor = $state.raw<Editor | null>(null)
  let on = $state({ bold: false, italic: false, spoiler: false, blockquote: false, bulletList: false })

  onMount(() => {
    const ed = new Editor({
      element: host,
      extensions: extensions(kind, placeholder),
      content: value,
      autofocus: autofocus ? 'end' : false,
      editorProps: { handleKeyDown: (_, e) => onkey?.(e) ?? false, attributes: { 'aria-label': placeholder } },
      onUpdate: () => (value = ed.isEmpty ? '' : ed.getHTML()),
      onTransaction: () => (on = { bold: ed.isActive('bold'), italic: ed.isActive('italic'), spoiler: ed.isActive('spoiler'), blockquote: ed.isActive('blockquote'), bulletList: ed.isActive('bulletList') }),
    })
    editor = ed
    onready?.(ed)
    return () => ed.destroy()
  })
  // Filled in from outside (loaded, or emptied after sending).
  $effect(() => {
    if (editor && value !== (editor.isEmpty ? '' : editor.getHTML())) editor.commands.setContent(value || '', { emitUpdate: false })
  })
  const keep = (e: Event) => e.preventDefault()
  let used = $state(false)
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="editor input" class:used onfocusin={() => (used = true)} class:slim onclick={(e) => e.target === e.currentTarget && editor?.commands.focus()}>
  <div class="host rich" bind:this={host}></div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="row tools" onmousedown={keep}>
    <IconButton icon="bold" size={16} label={t('fmtBold')} pressed={on.bold} onclick={() => editor?.chain().focus().toggleBold().run()} />
    <IconButton icon="italic" size={16} label={t('fmtItalic')} pressed={on.italic} onclick={() => editor?.chain().focus().toggleItalic().run()} />
    <IconButton icon="quote" size={16} label={t('fmtQuote')} pressed={on.blockquote} onclick={() => editor?.chain().focus().toggleBlockquote().run()} />
    {#if kind === 'post'}<IconButton icon="list" size={16} label={t('listView')} pressed={on.bulletList} onclick={() => editor?.chain().focus().toggleBulletList().run()} />{/if}
    <IconButton icon="eyeOff" size={16} label={t('fmtSpoiler')} pressed={on.spoiler} onclick={() => editor?.chain().focus().toggleSpoiler().run()} />
    {@render tools?.()}
  </div>
</div>

<style>
  .editor { padding: 0.6rem 0.5rem 0.35rem; }
  .host { padding: 0 0.45rem; }
  .host :global(.tiptap) { min-height: 4.6rem; outline: none; -webkit-user-select: text; user-select: text; cursor: text; }
  .host :global(p.is-editor-empty:first-child::before) { content: attr(data-placeholder); float: left; height: 0; color: var(--muted); pointer-events: none; }
  .tools { gap: 0.1rem; }
  .slim { display: flex; flex-direction: column-reverse; padding: 0.35rem 0.5rem; border-radius: 20px; }
  .slim .host :global(.tiptap) { min-height: 0; max-height: 9.5rem; overflow-y: auto; }
  .slim .host :global(.tiptap p) { margin: 0.2em 0; }
  /* Once shown they stay: were they to go when a press elsewhere takes the focus, what is pressed would move away. */
  .slim:not(.used) .tools { display: none; }
</style>
