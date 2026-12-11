//! Shelf has no account system of its own: identity belongs to nons-server (the
//! IdP, `api.nonsapp.com`), which hands out HttpOnly `access_token` /
//! `refresh_token` cookies. The shelf data lives in nons-library-server
//! (`shelfapi.nonsapp.com`), which only validates the same cookie.
//!
//! The WebView can't carry that session itself: its origin (`tauri.localhost`)
//! is cross-site to both backends, so cookies would be third-party and CORS
//! would block the calls. Instead every request goes through Rust, which keeps
//! one cookie jar (persisted to the app data dir, so the user stays signed in
//! across launches) and transparently renews an expired access token.

use std::{
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, Mutex as StdMutex,
    },
};

use reqwest::{header::HeaderValue, Client, Method, Url};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{async_runtime::Mutex, Manager, State};

// Backends. Override at build time (e.g. with a LAN address while developing
// against local servers): SHELF_NONS_API_URL=http://192.168.1.23:8080 npm run tauri android dev
const NONS_API_URL: &str = match option_env!("SHELF_NONS_API_URL") {
    Some(v) => v,
    None => "https://api.nonsapp.com",
};
const LIBRARY_API_URL: &str = match option_env!("SHELF_LIBRARY_API_URL") {
    Some(v) => v,
    None => "https://shelfapi.nonsapp.com",
};
// nons-platform-client: the hosted sign-in / sign-up page.
const NONS_LOGIN_URL: &str = match option_env!("SHELF_NONS_LOGIN_URL") {
    Some(v) => v,
    None => "https://id.nonsapp.com",
};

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
}

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "lowercase")]
enum Target {
    Nons,
    Library,
}

impl Target {
    fn base(self) -> &'static str {
        match self {
            Target::Nons => NONS_API_URL,
            Target::Library => LIBRARY_API_URL,
        }
    }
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
    login_url: &'static str,
}

impl Api {
    async fn send(&self, target: Target, method: &Method, path: &str, body: &Option<Value>) -> Result<reqwest::Response, String> {
        let url = format!("{}{}", target.base(), path);
        let mut req = self.client.request(method.clone(), url);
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
            .send(Target::Nons, &Method::POST, "/api/auth/refresh", &None)
            .await
            .map(|r| r.status().is_success())
            .unwrap_or(false);
        if ok {
            self.refreshes.fetch_add(1, Ordering::SeqCst);
        }
        ok
    }
}

/// Calls nons-server or nons-library-server with the shared session cookie.
#[tauri::command]
async fn api(
    state: State<'_, Api>,
    target: Target,
    method: String,
    path: String,
    body: Option<Value>,
) -> Result<ApiResponse, String> {
    if !path.starts_with("/api/") {
        return Err("invalid path".into());
    }
    let method = Method::from_bytes(method.to_uppercase().as_bytes()).map_err(|e| e.to_string())?;

    let seen = state.refreshes.load(Ordering::SeqCst);
    let mut res = state.send(target, &method, &path, &body).await?;
    if res.status().as_u16() == 401 && path != "/api/auth/refresh" && state.refresh(seen).await {
        res = state.send(target, &method, &path, &body).await?;
    }

    let status = res.status().as_u16();
    let text = res.text().await.map_err(|e| e.to_string())?;
    let body = serde_json::from_str(&text).unwrap_or(Value::String(text));
    Ok(ApiResponse { status, body })
}

/// Forgets the session (after the server-side logout).
#[tauri::command]
fn clear_session(state: State<'_, Api>) {
    state.jar.clear();
}

#[tauri::command]
fn config() -> AppConfig {
    AppConfig { login_url: NONS_LOGIN_URL }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            let jar = Arc::new(Jar::load(dir.join("cookies.json")));
            let client = Client::builder()
                .cookie_provider(jar.clone())
                .build()
                .map_err(|e| e.to_string())?;
            app.manage(Api { client, jar, refresh_lock: Mutex::new(()), refreshes: AtomicU64::new(0) });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![api, clear_session, config])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
