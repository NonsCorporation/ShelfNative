//! Updates from GitHub Releases, published by `.github/workflows/release.yml` (see docs/updates.md).
//!
//! On a computer `tauri-plugin-updater` reads `latest.json`, checks the signature against the public key in
//! tauri.conf.json, installs and restarts. On Android the same file names the APK, which is opened in the browser and
//! installed over the old one by Android.

#[cfg(not(desktop))]
use serde::Deserialize;
use serde::Serialize;
use tauri::AppHandle;
#[cfg(desktop)]
use tauri::Emitter;
use tauri_plugin_opener::OpenerExt;

/// The `latest.json` of the newest published release. A release asset's own address has no API rate limit.
#[cfg(not(desktop))]
const MANIFEST_URL: &str = "https://github.com/NonsCorporation/ShelfNative/releases/latest/download/latest.json";
/// Everything the app opens to update itself is under this.
const RELEASES_URL: &str = "https://github.com/NonsCorporation/ShelfNative/releases";

/// Set for the Google Play build (`.github/workflows/play.yml`): the store updates that one, and allows no other way.
const FROM_STORE: bool = option_env!("VITE_SHELF_STORE").is_some();

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub version: String,
    pub notes: String,
    /// `"in-app"` on a computer (signed download, install, restart), `"external"` on Android (opens the APK's
    /// download) and for a Linux copy that cannot replace itself (opens the release page).
    pub mode: &'static str,
    pub download_url: Option<String>,
    pub release_url: String,
}

#[cfg(desktop)]
#[derive(Debug, Clone, Serialize)]
struct UpdateProgress {
    downloaded: u64,
    total: Option<u64>,
}

/// On Linux the app can replace itself as an AppImage, a .deb or an .rpm; a copy built another way is sent to the
/// release page instead.
#[cfg(desktop)]
fn installs_itself() -> bool {
    !cfg!(target_os = "linux") || tauri::utils::platform::bundle_type().is_some()
}

#[tauri::command]
pub fn update_current_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

/// The newer release, if there is one.
#[tauri::command]
pub async fn update_check(app: AppHandle) -> Result<Option<UpdateInfo>, String> {
    if FROM_STORE {
        return Ok(None);
    }
    #[cfg(desktop)]
    {
        check_desktop(&app).await
    }
    #[cfg(not(desktop))]
    {
        let _ = app;
        check_phone().await
    }
}

/// Installs the newer release on a computer (and restarts), or opens its download.
#[tauri::command]
pub async fn update_install(app: AppHandle, download_url: Option<String>) -> Result<(), String> {
    if FROM_STORE {
        return Ok(());
    }
    #[cfg(desktop)]
    if installs_itself() {
        return install_desktop(&app).await;
    }
    app.opener()
        .open_url(safe_download(download_url), None::<&str>)
        .map_err(|e| format!("Could not open the download: {e}"))
}

/// The address comes back from the page: only our own releases are opened.
fn safe_download(url: Option<String>) -> String {
    url.filter(|u| u.strip_prefix(RELEASES_URL).is_some_and(|rest| rest.starts_with('/') && !rest.contains("..")))
        .unwrap_or_else(|| format!("{RELEASES_URL}/latest"))
}

#[cfg(desktop)]
async fn check_desktop(app: &AppHandle) -> Result<Option<UpdateInfo>, String> {
    use tauri_plugin_updater::UpdaterExt;

    let updater = app.updater().map_err(|e| format!("Updater is not configured: {e}"))?;
    let Some(update) = updater.check().await.map_err(|e| format!("Could not check for updates: {e}"))? else {
        return Ok(None);
    };

    Ok(Some(UpdateInfo {
        current_version: update.current_version.clone(),
        version: update.version.clone(),
        notes: update.body.clone().unwrap_or_default(),
        mode: if installs_itself() { "in-app" } else { "external" },
        download_url: None,
        release_url: format!("{RELEASES_URL}/tag/v{}", update.version.trim_start_matches('v')),
    }))
}

#[cfg(desktop)]
async fn install_desktop(app: &AppHandle) -> Result<(), String> {
    use tauri_plugin_updater::UpdaterExt;

    let updater = app.updater().map_err(|e| format!("Updater is not configured: {e}"))?;
    let Some(update) = updater.check().await.map_err(|e| format!("Could not check for updates: {e}"))? else {
        return Ok(());
    };

    let mut downloaded = 0u64;
    let progress = app.clone();
    update
        .download_and_install(
            move |chunk, total| {
                downloaded += chunk as u64;
                let _ = progress.emit("update-progress", UpdateProgress { downloaded, total });
            },
            || {},
        )
        .await
        .map_err(|e| format!("Could not install the update: {e}"))?;

    app.restart();
}

#[cfg(not(desktop))]
#[derive(Debug, Deserialize)]
struct ReleaseManifest {
    version: String,
    #[serde(default)]
    notes: String,
    /// Beside `platforms`, not inside it: the desktop updater requires a signature in every entry of `platforms`,
    /// and the APK has none (Android checks its own).
    android: Option<ManifestPlatform>,
}

#[cfg(not(desktop))]
#[derive(Debug, Deserialize)]
struct ManifestPlatform {
    url: String,
}

#[cfg(not(desktop))]
async fn check_phone() -> Result<Option<UpdateInfo>, String> {
    // There are no iOS releases.
    if cfg!(target_os = "ios") {
        return Ok(None);
    }
    // A client of its own: the session's cookies are no business of GitHub's.
    let client = reqwest::Client::builder()
        .user_agent(concat!("SomeShelf/", env!("CARGO_PKG_VERSION")))
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let resp = client.get(MANIFEST_URL).send().await.map_err(|e| format!("Could not reach GitHub: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Update server returned HTTP {}", resp.status()));
    }
    let manifest: ReleaseManifest = resp.json().await.map_err(|e| format!("Invalid update manifest: {e}"))?;

    let current = env!("CARGO_PKG_VERSION");
    if !is_newer_version(&manifest.version, current) {
        return Ok(None);
    }

    let version = manifest.version.trim_start_matches('v').to_string();
    Ok(Some(UpdateInfo {
        current_version: current.to_string(),
        release_url: format!("{RELEASES_URL}/tag/v{version}"),
        version,
        notes: manifest.notes,
        mode: "external",
        download_url: manifest.android.map(|p| p.url),
    }))
}

/// Compares two `major.minor.patch` versions, ignoring a leading `v` and any `-prerelease` suffix.
#[cfg(any(test, not(desktop)))]
fn is_newer_version(candidate: &str, current: &str) -> bool {
    fn parse(v: &str) -> (u64, u64, u64) {
        let core = v.trim().trim_start_matches('v').split('-').next().unwrap_or("");
        let mut parts = core.split('.').map(|p| p.parse::<u64>().unwrap_or(0));
        (parts.next().unwrap_or(0), parts.next().unwrap_or(0), parts.next().unwrap_or(0))
    }
    parse(candidate) > parse(current)
}

#[cfg(test)]
mod tests {
    use super::{is_newer_version, safe_download, RELEASES_URL};

    #[test]
    fn compares_semver_triples() {
        assert!(is_newer_version("0.2.0", "0.1.0"));
        assert!(is_newer_version("v1.0.0", "0.9.9"));
        assert!(is_newer_version("0.10.0", "0.9.0"));
        assert!(!is_newer_version("0.1.0", "0.1.0"));
        assert!(!is_newer_version("0.0.9", "0.1.0"));
    }

    #[test]
    fn opens_only_our_releases() {
        let apk = format!("{RELEASES_URL}/download/v1.0.0/SomeShelf-v1.0.0-android-arm64.apk");
        assert_eq!(safe_download(Some(apk.clone())), apk);
        let latest = format!("{RELEASES_URL}/latest");
        assert_eq!(safe_download(None), latest);
        assert_eq!(safe_download(Some("https://example.com/app.apk".into())), latest);
        assert_eq!(safe_download(Some(format!("{RELEASES_URL}-evil/x"))), latest);
        assert_eq!(safe_download(Some(format!("{RELEASES_URL}/../../../other/repo"))), latest);
    }
}
