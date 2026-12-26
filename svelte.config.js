import { vitePreprocess } from '@sveltejs/vite-plugin-svelte'

export default {
  preprocess: vitePreprocess(),
  compilerOptions: { warningFilter: (w) => !['class_directive_deprecated', 'const_tag_deprecated'].includes(w.code) },
}
