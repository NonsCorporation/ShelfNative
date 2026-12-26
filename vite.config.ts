import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

// A touch screen leaves an element "hovered" after a tap, so a button stayed lit after being pressed. This keeps every
// :hover style to devices that can really hover (a mouse), wherever it is written.
const hoverOnlyWithPointer = () => ({
  postcssPlugin: 'hover-only-with-pointer',
  Rule(rule: any, { AtRule }: any) {
    if (rule.__hoverDone || !rule.selector?.includes(':hover')) return
    for (let p = rule.parent; p; p = p.parent) {
      if (p.type === 'atrule' && (/hover:\s*hover/.test(p.params) || p.name.endsWith('keyframes'))) return
    }
    const selectors: string[] = rule.selectors
    const other = selectors.filter((sel) => !sel.includes(':hover'))
    const moved = rule.clone()
    moved.selectors = selectors.filter((sel) => sel.includes(':hover'))
    moved.__hoverDone = true
    const media = new AtRule({ name: 'media', params: '(hover: hover)' })
    media.append(moved)
    if (other.length) {
      rule.selectors = other
      rule.after(media)
    } else rule.replaceWith(media)
  },
})
hoverOnlyWithPointer.postcss = true

// `--mode web` runs the same screens in a browser, for working on the interface: src/dev/native.ts stands in for the
// Rust side and requests go through this proxy. It is never shipped.
export default defineConfig(({ mode }) => {
  const web = mode === 'web'
  const version = JSON.parse(readFileSync(resolve('package.json'), 'utf8')).version as string
  return {
    plugins: [svelte()],
    clearScreen: false,
    css: { postcss: { plugins: [hoverOnlyWithPointer()] } },
    define: { __APP_VERSION__: JSON.stringify(version) },
    resolve: {
      alias: [
        ...(web ? [{ find: /^.*\/lib\/native$/, replacement: resolve('src/dev/native.ts') }] : []),
        { find: '@', replacement: resolve('src') },
      ],
    },
    server: {
      host: '127.0.0.1',
      port: web ? 1421 : 1420,
      strictPort: true,
      watch: { ignored: ['**/src-tauri/**'] },
      proxy: web ? { '/api': { target: process.env.SHELF_API_URL ?? 'http://localhost:8081', ws: true } } : undefined,
    },
    build: { target: 'es2022', outDir: 'dist' },
  }
})
