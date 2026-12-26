//! Signing in with Google, on a phone: the system's account sheet (plugins/google-signin). Where there is none to show,
//! Google's page opens in the browser and comes back through someshelf://auth with a one-time code, which only the
//! holder of the verifier kept here can redeem. Either way the page hears about it as on a computer (google.rs).

use crate::{api, config};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use rand::RngCore;
use reqwest::Method;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, Url};
use tauri_plugin_google_signin::{Error as SigninError, GoogleSigninExt};
use tauri_plugin_opener::OpenerExt;

const BACK: &str = "someshelf://auth";

/// The secret half of a sign-in that is waiting in the browser.
#[derive(Default)]
pub struct Verifier(Mutex<Option<String>>);

fn tell(app: &AppHandle, ok: bool, error: Option<String>) {
    let _ = app.emit("google-sign-in", json!({ "ok": ok, "error": error }));
}

/// The session's cookies are taken from the answer by `api::send`.
async fn post(app: &AppHandle, path: &str, body: Value) -> Result<(bool, Value), String> {
    let answer = api::send(app, &Method::POST, path, Some("application/json"), body.to_string().as_bytes()).await?;
    let ok = answer.status().is_success();
    let bytes = answer.bytes().await.map_err(|e| e.without_url().to_string())?;
    Ok((ok, serde_json::from_slice(&bytes).unwrap_or(Value::Null)))
}

#[tauri::command]
pub async fn google_sign_in(app: AppHandle) -> Result<(), String> {
    // A one-time nonce, and the client id to ask Google for a token for.
    let (_, issued) = post(&app, "/api/auth/google/native/nonce", json!({})).await?;
    let (Some(nonce), Some(client_id)) = (issued["nonce"].as_str(), issued["client_id"].as_str()) else {
        return in_browser(&app);
    };
    let id_token = match app.google_signin().sign_in(client_id, nonce).await {
        Ok(token) => token,
        Err(SigninError::Cancelled) => return Ok(()),
        Err(e) => {
            eprintln!("Google's account sheet: {e}");
            return in_browser(&app);
        }
    };
    let (ok, body) = post(&app, "/api/auth/google/native", json!({ "id_token": id_token, "nonce": nonce })).await?;
    tell(&app, ok, body["code"].as_str().map(str::to_owned));
    Ok(())
}

fn in_browser(app: &AppHandle) -> Result<(), String> {
    let mut raw = [0u8; 32];
    rand::rng().fill_bytes(&mut raw);
    let verifier = URL_SAFE_NO_PAD.encode(raw);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    *app.state::<Verifier>().0.lock().unwrap() = Some(verifier);

    let mut url: Url = format!("{}/api/auth/google/login", config::api_url()).parse().map_err(|e| format!("{e}"))?;
    url.query_pairs_mut().append_pair("redirect", BACK).append_pair("code_challenge", &challenge);
    app.opener().open_url(url.as_str(), None::<&str>).map_err(|e| e.to_string())
}

/// What came back through someshelf://auth.
#[tauri::command]
pub async fn google_finish(app: AppHandle, code: Option<String>, error: Option<String>) -> Result<(), String> {
    // Nothing waiting: an old link opened again.
    let Some(verifier) = app.state::<Verifier>().0.lock().unwrap().take() else { return Ok(()) };
    let Some(code) = code else {
        tell(&app, false, error);
        return Ok(());
    };
    let (ok, body) = post(&app, "/api/auth/native/exchange", json!({ "code": code, "code_verifier": verifier })).await?;
    tell(&app, ok, body["code"].as_str().map(str::to_owned));
    Ok(())
}
