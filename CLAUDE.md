SomeShelf's app: Tauri 2 + Svelte 5 (runes). See README.md for running it and where things are.

## Code

- Screens never touch `@tauri-apps/*`: add to `src/lib/native.ts`, and the same to `src/dev/native.ts`.
- `src/services`, `src/types.ts` and `src/lib/locales/{en,ru,ro}.ts` come from NonsShelfClient. Keep them close to it. Words only the app has go to `src/lib/locales/native.ts`, in all three languages.
- Use what is in `src/ui` and the classes in `src/style.css` before writing new ones. Colours only through the variables there.
- Addresses are the website's, so links work in both.
- Phone touch sizes hang off `html.mobile`; layout off the width of the screen (`@container screen`).

## Server

- Everything is `someshelf-server`, which owns accounts. There is no "nons" service; "NonsShelfClient" and "NonsLibraryServer" are only the names of the web and server repositories.
- Google Play wants account deletion in the app and at a web address: `src/components/profile/DeleteAccount.svelte` and `https://someshelf.com/legal/delete-account`. Keep both working.

## Git

- Conventional commits: `feat/fix/docs/chore(module): description`.
- Commit as the repo owner. No "Co-Authored-By" line and no other attribution to an assistant.
