# Updates and releases

`npm run release` puts out a new version through a pull request. Pushing its `v*.*.*` tag builds the signed apps for
Windows, Linux, macOS and Android, publishes them as a GitHub Release and uploads a `latest.json` that the apps read to
learn about new versions.

- `scripts/release.mjs` (`npm run release`) bumps the version, moves the changelog's notes under it, opens the release
  pull request, merges it once CI passes, pulls main, tags it and follows the Release workflow.
- `CHANGELOG.md` is what changed in each version. The Release workflow puts the notes on the release page and the
  newest versions' notes in `latest.json` (`scripts/changelog.mjs`).
- `.github/workflows/release.yml` builds and publishes. The apps are built by jobs that can only read the repository;
  the last job gathers the files, writes `latest.json` with `scripts/manifest.mjs` (which stops if a platform's file or
  signature is missing) and publishes. If a build fails, nothing is published.
- `.github/workflows/ci.yml` type-checks, tests and builds on every push to main and pull request.
- `.github/workflows/play.yml` builds the bundle for Google Play.
- `src-tauri/src/updater.rs` and `src/state/updates.svelte.ts` (the banner, and Settings → Updates) are the in-app side.

## How an app updates

- **Windows, macOS and Linux**: `tauri-plugin-updater` reads `latest.json`, checks the signature against the public key
  in `tauri.conf.json`, downloads the package, installs and restarts. On Linux it takes the kind the app came as; a copy
  packaged another way opens the release page instead.
- **Android**: the app reads the same `latest.json` and opens the download of the APK named in its `android.url` in the
  browser; Android installs it over the old one (same signing key, so data is kept). The first time, Android asks to
  allow the browser to install apps.
- **Google Play's version** never looks for updates: the store updates it.

It looks at startup, at most once a day while there is nothing new. Development builds do not look by themselves.

The apps download without signing in to GitHub, so **the repository has to stay public**.

## Cutting a release

1. Write what changed under `## Unreleased` in `CHANGELOG.md`, for the people using the app: `### New`,
   `### Improved` and `### Fixed`, each a list. (Left empty, the release writes it from the feat, perf and fix commit
   messages since the last tag.) It can stay uncommitted: it goes into the release commit.
2. On a clean, up-to-date `main`, with `gh` signed in:
   ```sh
   npm run release -- --dry-run # only print the version and the notes
   npm run release              # minor if there are new features since the last tag, else patch
   npm run release -- 1.2.0     # or patch, minor, major, or the exact version
   ```
   It writes the version into `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` and
   `src-tauri/tauri.conf.json`, commits that as `chore(release): vX.Y.Z` on `release/vX.Y.Z`, opens a pull request into
   main, waits for CI, merges it, tags the merge `vX.Y.Z`, pushes the tag, watches the **Release** workflow and checks
   the release has every platform's files and `latest.json`.
3. If CI fails on the pull request, fix it on `release/vX.Y.Z`, commit, and run `npm run release` again from that
   branch: it carries on. If the Release workflow fails, fix it, `gh run rerun <id> --failed`, then
   `npm run release -- --check vX.Y.Z`.

The Release workflow can also be started by hand (Actions → Release → Run workflow), which uses the version in
`package.json`; `CHANGELOG.md` must have notes under that version, and it must not be published already. With
**Publish** off, or from a branch other than main, it only builds with the real keys and leaves the files with the run:
a rehearsal.

Android orders versions by a number made from the version (`1.2.3` → `1002003`), so a version can only go up.

## One-time setup

### Signing keys

They are in `%USERPROFILE%\.someshelf-signing\`, outside the repository. **Back that folder up.** Installed apps accept
updates only from these keys: losing them means everybody has to reinstall by hand.

| File | What it is |
|---|---|
| `updater.key`, `updater.key.pub` | signs the desktop updates; the public half is in `tauri.conf.json` |
| `updater-key-password.txt` | its password |
| `someshelf-release.jks` | signs the Android app (alias `someshelf`) |
| `android-keystore-password.txt` | its password (store and key) |

### GitHub secrets (Settings → Secrets and variables → Actions)

| Secret | Value |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | contents of `updater.key` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | contents of `updater-key-password.txt` |
| `ANDROID_KEYSTORE_BASE64` | `someshelf-release.jks`, base64 |
| `ANDROID_KEYSTORE_PASSWORD` | contents of `android-keystore-password.txt` |
| `ANDROID_KEY_ALIAS` | `someshelf` |
| `ANDROID_KEY_PASSWORD` | the same as the keystore password |

Optional, to have Apple notarize the Mac app (needs a paid Apple Developer account). Without them it is built and
released all the same, but macOS blocks it the first time until **Open Anyway** is pressed.

| Secret | Value |
|---|---|
| `APPLE_CERTIFICATE` | the **Developer ID Application** certificate with its key, `.p12`, base64 |
| `APPLE_CERTIFICATE_PASSWORD` | the password given when exporting it |
| `APPLE_API_ISSUER` | the Issuer ID above the list of App Store Connect API keys |
| `APPLE_API_KEY` | the key's ID |
| `APPLE_API_KEY_P8` | the text of the key's file, `AuthKey_….p8` |

### Google sign-in in the released Android app

The system account sheet only works for builds whose signing certificate Google Cloud knows. Add an **Android** OAuth
client with package `com.someshelf` and the release certificate's SHA-1:

```powershell
keytool -list -v -keystore $env:USERPROFILE\.someshelf-signing\someshelf-release.jks -alias someshelf
```

Without it the app falls back to signing in through the browser.

## Google Play

Pushing a `vX.Y.Z` tag also runs **Play bundle**; it can be started by hand too. It leaves a signed `.aab` with the run,
under **Artifacts**, to upload in the Play Console. Nothing is sent to Google by itself. That build never looks for
updates (`VITE_SHELF_STORE=play`).

It is signed with the same keystore as the APK. When setting up Play App Signing, give Google that key rather than
letting it make a new one, or people with the GitHub APK cannot move to the Play version without uninstalling.

## Building on this computer

`createUpdaterArtifacts` is on, so a local `npx tauri build` needs the updater key in the environment:

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = Get-Content $env:USERPROFILE\.someshelf-signing\updater.key -Raw
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = Get-Content $env:USERPROFILE\.someshelf-signing\updater-key-password.txt -Raw
npx tauri build
```

A signed release APK needs `src-tauri/gen/android/keystore.properties` (git-ignored) with `storeFile`, `storePassword`,
`keyAlias` and `keyPassword`; without it the APK comes out unsigned. The dev builds (`npm run android:dev`) need
neither. A phone with a dev build has to uninstall it before it can install a released APK: the signatures differ.
