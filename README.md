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

The project is in `src-tauri/gen/android`. With Android Studio's SDK and NDK installed (`ANDROID_HOME`, `NDK_HOME`), connect a phone with USB debugging on:

```sh
npm run android:dev          # production API
npm run android:dev:local    # backend on this machine, localhost:8081 (started for you)
npm run android:attach       # local backend + dev server for the build already on the phone
```

Xiaomi/MIUI: turn on **Developer options → Install via USB** (and *USB debugging (Security settings)*), otherwise installs fail with `INSTALL_FAILED_USER_RESTRICTED`.

## Releases and updates

```sh
npm run release -- --dry-run   # what the next version would be
npm run release                # publish it: Windows, macOS, Linux and Android, which then update themselves
```

See [docs/updates.md](docs/updates.md).

## Google sign-in

On a computer Google's page opens in a window of its own (`src-tauri/src/google.rs`). On a phone (`google_phone.rs`):

1. **System account sheet** (Credential Manager, like other native apps). The
   server issues a one-time nonce, the sheet returns a Google ID token carrying
   it, the server verifies the token and sets the session
   (`POST /api/auth/google/native/nonce`, `POST /api/auth/google/native`).
2. **Browser**, if the sheet isn't available (no Play services, or step 1 below
   isn't done yet): Google in the system browser, back through
   `someshelf://auth?code=…`, redeemed with a PKCE verifier
   (`POST /api/auth/native/exchange`).

### Google Cloud setup for the system sheet

In the same Google Cloud project as the server's `GOOGLE_CLIENT_ID`:

1. The server's existing **Web application** OAuth client is used as is: its id is
   the ID token's audience and the app learns it from the server. Nothing to
   configure in the app.
2. Create an **Android** OAuth client (APIs & Services → Credentials → Create
   credentials → OAuth client ID → Android):
   - Package name: `com.someshelf`
   - SHA-1 certificate fingerprint of the key the APK is signed with:
     - debug builds (`npm run android:dev*`): the debug keystore,
       `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android`
     - release builds: your release keystore — add a second Android client for it.

   This client's id is never used in code; Google only uses it to recognise the app.
3. The OAuth consent screen must include the `email` and `profile` scopes.

If the sheet fails with "developer console is not set up correctly", the Android
client's package name or SHA-1 doesn't match the installed build. The app logs
the reason (`native Google sheet unavailable…`) and falls back to the browser.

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
