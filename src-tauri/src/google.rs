//! Signing in with Google, on a computer: Google's page opens in a window of its own (which can reach nothing of the
//! app's), and when the server sends it back to the site the session cookies it was given are taken over from it.

use crate::{config, session::{Session, Tokens}};
use tauri::{AppHandle, Emitter, Manager, Url, WebviewUrl, WebviewWindowBuilder};

const WINDOW: &str = "sign-in";

#[tauri::command]
pub async fn google_sign_in(app: AppHandle, title: String) -> Result<(), String> {
    if let Some(open) = app.get_webview_window(WINDOW) {
        return open.set_focus().map_err(|e| e.to_string());
    }
    let site: Url = config::site_url().parse().map_err(|e| format!("{e}"))?;
    let mut start: Url = format!("{}/api/auth/google/login", config::api_url()).parse().map_err(|e| format!("{e}"))?;
    start.query_pairs_mut().append_pair("redirect", &format!("{}/", config::site_url()));

    let handle = app.clone();
    WebviewWindowBuilder::new(&app, WINDOW, WebviewUrl::External(start))
        .title(title)
        .inner_size(480.0, 680.0)
        .center()
        .on_navigation(move |url| {
            if url.origin() != site.origin() {
                return true;
            }
            let failed = url.query_pairs().find(|(k, _)| k == "auth_error").map(|(_, v)| v.into_owned());
            let app = handle.clone();
            // Reading cookies from inside this very callback would wait for itself.
            tauri::async_runtime::spawn(async move { finish(app, failed) });
            false
        })
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn finish(app: AppHandle, failed: Option<String>) {
    let Some(window) = app.get_webview_window(WINDOW) else { return };
    let mut tokens = Tokens::default();
    if failed.is_none() {
        let cookies = config::api_url().parse().ok().and_then(|url| window.cookies_for_url(url).ok()).unwrap_or_default();
        for c in cookies {
            match c.name() {
                "access_token" => tokens.access = c.value().to_string(),
                "refresh_token" => tokens.refresh = c.value().to_string(),
                _ => {}
            }
        }
    }
    let ok = !tokens.refresh.is_empty();
    if ok {
        app.state::<Session>().set(tokens);
    }
    let _ = window.clear_all_browsing_data();
    let _ = window.close();
    let _ = app.emit("google-sign-in", serde_json::json!({ "ok": ok, "error": failed }));
}
