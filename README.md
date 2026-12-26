# SomeShelf (Android app)

Tauri 2 + SvelteKit (Svelte 5). The UI is the SomeShelf web client's: same
backend (`api.someshelf.com`), same sign-in methods, same words (strings are
copied from the client's locale files).

## Running on a phone

Connect an Android phone with USB debugging on, then:

```sh
npm run android:dev          # production API
npm run android:dev:local    # backend on this machine, localhost:8081 (started for you)
npm run android:attach       # local backend + dev server for the build already on the phone
```

Live mode: the UI hot-reloads on the phone as you save; Rust changes rebuild and
reinstall. `adb reverse` forwards the phone's `localhost` to this machine, so a
phone that is only on USB reaches the dev server and the local backend (and a
local backend's Google callback, `http://localhost:8081/...`, opens in the
phone's browser).

Xiaomi/MIUI: turn on **Developer options → Install via USB** (and *USB debugging
(Security settings)*), otherwise every install waits for a tap on the phone and
fails with `INSTALL_FAILED_USER_RESTRICTED` if it is missed.

`npm run sync:locales` re-copies the UI strings from `../someshelf-client`.

## Releases and updates

```sh
npm run release -- --dry-run   # what the next version would be
npm run release                # publish it: Windows, macOS, Linux and Android, which then update themselves
```

See [docs/updates.md](docs/updates.md).

## Google sign-in

Two routes, tried in this order:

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
