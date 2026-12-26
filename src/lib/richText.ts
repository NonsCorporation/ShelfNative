import { Mark, mergeAttributes, type Extensions } from '@tiptap/core'
import Placeholder from '@tiptap/extension-placeholder'
import StarterKit from '@tiptap/starter-kit'

// What a review and a post may be written with. The same as the web version's, so either can edit the other's.
export const Spoiler = Mark.create({
  name: 'spoiler',
  parseHTML: () => [{ tag: 'span[data-spoiler]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-spoiler': 'true', class: 'spoiler-text' }), 0],
  addCommands() {
    return { toggleSpoiler: () => ({ commands }) => commands.toggleMark(this.name) }
  },
  addKeyboardShortcuts() {
    return { 'Mod-Shift-s': () => this.editor.commands.toggleSpoiler() }
  },
})

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    spoiler: { toggleSpoiler: () => ReturnType }
  }
}

const plain = { heading: false, code: false, codeBlock: false, underline: false, horizontalRule: false } as const
export const extensions = (kind: 'review' | 'post', placeholder: string): Extensions => [
  StarterKit.configure(
    kind === 'post'
      ? { ...plain, link: { openOnClick: false, autolink: true, linkOnPaste: true, HTMLAttributes: { rel: 'noopener noreferrer' } } }
      : { ...plain, bulletList: false, orderedList: false, listItem: false, listKeymap: false, strike: false, link: false },
  ),
  Placeholder.configure({ placeholder }),
  Spoiler,
]
