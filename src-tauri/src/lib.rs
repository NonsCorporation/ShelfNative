//! SomeShelf's backend (api.someshelf.com) is its own identity provider: it
//! signs HttpOnly `access_token` / `refresh_token` cookies on login.
//!
//! The WebView can't carry that session itself: its origin (`tauri.localhost`)
//! is cross-site to the API, so the cookies would be third-party and CORS would
//! block the calls. Instead every request goes through Rust, which keeps one
//! cookie jar (persisted to the app data dir, so the user stays signed in across
//! launches) and transparently renews an expired access token.
//!
//! Google sign-in has two routes:
//!  * `google_native` — the system account sheet (Credential Manager). The server
//!    issues a one-time nonce, the sheet returns a Google ID token carrying it, and
//!    the server verifies the token and sets the session on this app's own request.
//!  * `google_start` / `google_finish` — the browser route, used when the sheet is
//!    unavailable (no Play services, not set up in Google Cloud yet). Google refuses
//!    embedded WebViews and the browser's cookie jar isn't ours, so it hands the app a
//!    one-time code through the `someshelf://auth` deep link, redeemed with a PKCE
//!    verifier that never left Rust.
//!  Server side of both: auth_handler/native.go.

mod updater;

use std::{
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, Mutex as StdMutex,
    },
};

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use rand::RngCore;
use reqwest::{header::HeaderValue, Client, Method, Url};
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::{async_runtime::Mutex, AppHandle, Manager, State};
use tauri_plugin_google_signin::{Error as SigninError, GoogleSigninExt};

/// The API this build talks to. Override at build time to point a dev build at
/// a local backend (`npm run android:dev:local` does this).
const API_URL: &str = match option_env!("SHELF_API_URL") {
    Some(v) => v,
    None => "https://api.someshelf.com",
};

/// Where Google sign-in returns to (registered as an intent filter by the
/// deep-link plugin, see tauri.conf.json). Must match nativeRedirect in the server.
const NATIVE_REDIRECT: &str = "someshelf://auth";

/// Persistent cookie jar plugged into reqwest.
struct Jar {
    store: StdMutex<cookie_store::CookieStore>,
    path: PathBuf,
}

impl Jar {
    fn load(path: PathBuf) -> Self {
        let store = fs::File::open(&path)
            .ok()
            .and_then(|f| cookie_store::CookieStore::load_json_all(std::io::BufReader::new(f)).ok())
            .unwrap_or_default();
        Jar { store: StdMutex::new(store), path }
    }

    fn persist(&self) {
        let store = self.store.lock().unwrap();
        if let Some(dir) = self.path.parent() {
            let _ = fs::create_dir_all(dir);
        }
        if let Ok(mut f) = fs::File::create(&self.path) {
            let _ = store.save_incl_expired_and_nonpersistent_json(&mut f);
        }
    }

    fn clear(&self) {
        self.store.lock().unwrap().clear();
        self.persist();
    }
}

impl reqwest::cookie::CookieStore for Jar {
    fn set_cookies(&self, headers: &mut dyn Iterator<Item = &HeaderValue>, url: &Url) {
        let cookies = headers
            .filter_map(|h| h.to_str().ok())
            .filter_map(|s| cookie_store::RawCookie::parse(s.to_owned()).ok());
        self.store.lock().unwrap().store_response_cookies(cookies, url);
        self.persist();
    }

    fn cookies(&self, url: &Url) -> Option<HeaderValue> {
        let header = self
            .store
            .lock()
            .unwrap()
            .get_request_values(url)
            .map(|(name, value)| format!("{name}={value}"))
            .collect::<Vec<_>>()
            .join("; ");
        if header.is_empty() {
            None
        } else {
            HeaderValue::from_str(&header).ok()
        }
    }
}

struct Api {
    client: Client,
    jar: Arc<Jar>,
    /// Serializes token renewal; `refreshes` lets callers that lost the race
    /// notice a fresh token already exists and just retry.
    refresh_lock: Mutex<()>,
    refreshes: AtomicU64,
    /// PKCE verifier of the Google sign-in in flight (single-use).
    pkce_verifier: StdMutex<Option<String>>,
}

#[derive(Serialize)]
struct ApiResponse {
    status: u16,
    /// Parsed JSON when the body is JSON, otherwise the raw text.
    body: Value,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppConfig {
    api_url: &'static str,
}

impl Api {
    async fn send(&self, method: &Method, path: &str, body: &Option<Value>) -> Result<reqwest::Response, String> {
        let mut req = self.client.request(method.clone(), format!("{API_URL}{path}"));
        if let Some(b) = body {
            req = req.json(b);
        }
        req.send().await.map_err(|e| e.to_string())
    }

    async fn refresh(&self, seen: u64) -> bool {
        let _guard = self.refresh_lock.lock().await;
        if self.refreshes.load(Ordering::SeqCst) != seen {
            return true; // someone else renewed the token while we waited
        }
        let ok = self
            .send(&Method::POST, "/api/auth/refresh", &None)
            .await
            .map(|r| r.status().is_success())
            .unwrap_or(false);
        if ok {
            self.refreshes.fetch_add(1, Ordering::SeqCst);
        }
        ok
    }

    async fn call(&self, method: &Method, path: &str, body: &Option<Value>) -> Result<ApiResponse, String> {
        let seen = self.refreshes.load(Ordering::SeqCst);
        let mut res = self.send(method, path, body).await?;
        // Auth endpoints answer 401 for a wrong password: that must surface as-is,
        // not trigger a session refresh.
        if res.status().as_u16() == 401 && !path.starts_with("/api/auth/") && self.refresh(seen).await {
            res = self.send(method, path, body).await?;
        }
        let status = res.status().as_u16();
        let text = res.text().await.map_err(|e| e.to_string())?;
        let body = serde_json::from_str(&text).unwrap_or(Value::String(text));
        Ok(ApiResponse { status, body })
    }
}

/// Calls the SomeShelf API with the session cookie.
#[tauri::command]
async fn api(state: State<'_, Api>, method: String, path: String, body: Option<Value>) -> Result<ApiResponse, String> {
    if !path.starts_with("/api/") {
        return Err("invalid path".into());
    }
    let method = Method::from_bytes(method.to_uppercase().as_bytes()).map_err(|e| e.to_string())?;
    state.call(&method, &path, &body).await
}

/// Starts Google sign-in: makes a fresh PKCE pair, keeps the verifier here and
/// returns the URL to open in the system browser.
#[tauri::command]
fn google_start(state: State<'_, Api>) -> String {
    let mut raw = [0u8; 32];
    rand::rng().fill_bytes(&mut raw);
    let verifier = URL_SAFE_NO_PAD.encode(raw);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    *state.pkce_verifier.lock().unwrap() = Some(verifier);

    let mut url = Url::parse(&format!("{API_URL}/api/auth/google/login")).expect("API_URL is a valid URL");
    url.query_pairs_mut()
        .append_pair("redirect", NATIVE_REDIRECT)
        .append_pair("code_challenge", &challenge);
    url.into()
}

/// Redeems the one-time code from the `someshelf://auth` deep link; the
/// response's Set-Cookie lands in this app's jar.
#[tauri::command]
async fn google_finish(state: State<'_, Api>, code: String) -> Result<ApiResponse, String> {
    let verifier = state
        .pkce_verifier
        .lock()
        .unwrap()
        .take()
        .ok_or("no Google sign-in in progress")?;
    let body = Some(serde_json::json!({ "code": code, "code_verifier": verifier }));
    state.call(&Method::POST, "/api/auth/native/exchange", &body).await
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct NativeSignIn {
    /// "signedIn" | "cancelled" | "failed" | "unavailable" (use the browser route).
    outcome: &'static str,
    /// The server's auth_error code when `outcome` is "failed".
    code: Option<String>,
    /// Why the system sheet wasn't usable, for the log.
    detail: Option<String>,
}

impl NativeSignIn {
    fn of(outcome: &'static str) -> Self {
        Self { outcome, code: None, detail: None }
    }
}

/// Google sign-in through the system account sheet.
#[tauri::command]
async fn google_native(app: AppHandle, state: State<'_, Api>) -> Result<NativeSignIn, String> {
    let unavailable = |detail: String| NativeSignIn { detail: Some(detail), ..NativeSignIn::of("unavailable") };

    // 1. A one-time nonce, and the Web client id to ask Google for a token for.
    let issued = state.call(&Method::POST, "/api/auth/google/native/nonce", &None).await?;
    let (Some(nonce), Some(client_id)) = (
        issued.body.get("nonce").and_then(Value::as_str),
        issued.body.get("client_id").and_then(Value::as_str),
    ) else {
        return Ok(unavailable(format!("server issued no nonce (HTTP {})", issued.status)));
    };

    // 2. Google's account sheet.
    let id_token = match app.google_signin().sign_in(client_id, nonce).await {
        Ok(token) => token,
        Err(SigninError::Cancelled) => return Ok(NativeSignIn::of("cancelled")),
        Err(e) => return Ok(unavailable(e.to_string())),
    };

    // 3. The server verifies the token and sets the session cookies.
    let body = Some(serde_json::json!({ "id_token": id_token, "nonce": nonce }));
    let res = state.call(&Method::POST, "/api/auth/google/native", &body).await?;
    if (200..300).contains(&res.status) {
        return Ok(NativeSignIn::of("signedIn"));
    }
    let code = res.body.get("code").and_then(Value::as_str).unwrap_or("google_failed").to_owned();
    Ok(NativeSignIn { code: Some(code), ..NativeSignIn::of("failed") })
}

/// Forgets the session (after the server-side logout).
#[tauri::command]
fn clear_session(state: State<'_, Api>) {
    state.jar.clear();
}

#[tauri::command]
fn config() -> AppConfig {
    AppConfig { api_url: API_URL }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_google_signin::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            let jar = Arc::new(Jar::load(dir.join("cookies.json")));
            let client = Client::builder()
                .cookie_provider(jar.clone())
                .build()
                .map_err(|e| e.to_string())?;
            app.manage(Api {
                client,
                jar,
                refresh_lock: Mutex::new(()),
                refreshes: AtomicU64::new(0),
                pkce_verifier: StdMutex::new(None),
            });
            // Only computers install updates themselves (updater.rs).
            #[cfg(desktop)]
            app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            api,
            google_native,
            google_start,
            google_finish,
            clear_session,
            config,
            updater::update_current_version,
            updater::update_check,
            updater::update_install
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
