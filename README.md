# SomeShelf, the app

[SomeShelf](https://someshelf.com) for Windows, macOS, Linux and Android: books, films and series on one shelf. Tauri 2, Rust and Svelte 5.

What makes it an app and not the website in a window:

- Every request is made by Rust. The session lives in the system's keychain, never in the page.
- It opens offline: what was loaded before is shown, and changes to your shelf wait and are sent later.
- Covers are kept on the device.
- Messages come over a socket held by Rust, with system notifications and a count on the icon.
- Its own title bar, sidebar, shortcuts and `someshelf://` links on a computer; a tab bar, sheets and the back gesture on a phone.

## Running it

```bash
npm install
npm run app
```

This talks to the real server. For a [server](https://github.com/NonsCorporation/NonsLibraryServer) on this machine:

```bash
SHELF_API_URL=http://localhost:8081 npm run app
```

To work on the screens in a browser (requests go to `SHELF_API_URL`, or `http://localhost:8081`), open http://localhost:1421 after:

```bash
npm run dev:web
```

Checks:

```bash
npm run check && npm run build && (cd src-tauri && cargo test)
```

Horizon shows only when built with `VITE_HORIZON_ON=1`, as in the web client.

## Android

The project is in `src-tauri/gen/android`. With Android Studio's SDK and NDK installed (`ANDROID_HOME`, `NDK_HOME`) and a phone plugged in:

```bash
npx tauri android dev
```

## Releases

A tag builds the installers and the APK and puts them in a draft release; `.github/workflows/release.yml` says which secrets sign it.

```bash
git tag v1.0.0 && git push origin v1.0.0
```

## Where things are

| | |
|---|---|
| `src-tauri/src` | session, requests, offline memory, socket, pictures, Google sign-in, saving files |
| `src/lib/native.ts` | all the page asks of Rust (`src/dev/native.ts` stands in for it in a browser) |
| `src/routes.ts` | which screen is at which address (the same as the website's) |
| `src/screens`, `src/components` | the screens, and their parts by feature |
| `src/ui` | buttons, dialogs, menus, covers, stars |
| `src/state` | signed-in user, shelf, messages, settings, router |
| `src/services`, `src/lib` | the server's API, shared with the web client |
