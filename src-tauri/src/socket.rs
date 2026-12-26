//! The live line for messages. It is held here rather than in the page because only this side has the session; what
//! comes over it is passed on as `chat` events. It is kept up for as long as someone is signed in.

use crate::{api, config, session::Session};
use futures_util::{SinkExt, StreamExt};
use serde_json::json;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{async_runtime::JoinHandle, AppHandle, Emitter, Manager, State};
use tokio_tungstenite::{connect_async, tungstenite::{client::IntoClientRequest, http::HeaderValue, Message}};

#[derive(Default)]
pub struct Line(Mutex<Option<JoinHandle<()>>>);

#[tauri::command]
pub fn chat_connect(app: AppHandle, line: State<Line>) {
    let mut held = line.0.lock().unwrap();
    if let Some(old) = held.take() {
        old.abort();
    }
    *held = Some(tauri::async_runtime::spawn(keep(app)));
}

#[tauri::command]
pub fn chat_disconnect(line: State<Line>) {
    if let Some(old) = line.0.lock().unwrap().take() {
        old.abort();
    }
}

async fn keep(app: AppHandle) {
    let mut tries = 0u32;
    loop {
        // Signing in again starts it afresh.
        if matches!(api::renew_if_needed(&app).await, Err(api::Failed::Expired)) {
            return;
        }
        if listen(&app).await.is_ok() {
            tries = 0;
        }
        let _ = app.emit("chat-line", json!({ "up": false }));
        tokio::time::sleep(Duration::from_secs(1 << tries.min(5))).await;
        tries += 1;
    }
}

/// Hold the line until it drops. Ok if it was up at all.
async fn listen(app: &AppHandle) -> Result<(), ()> {
    let url = format!("{}/api/chat-socket", config::api_url().replacen("http", "ws", 1));
    let mut request = url.into_client_request().map_err(|_| ())?;
    let cookie = app.state::<Session>().cookie().ok_or(())?;
    request.headers_mut().insert("Cookie", HeaderValue::from_str(&cookie).map_err(|_| ())?);
    let (mut line, _) = connect_async(request).await.map_err(|_| ())?;
    let _ = app.emit("chat-line", json!({ "up": true }));
    loop {
        // Silence for this long means the line is dead without having been told (a laptop that slept): the server pings
        // far more often.
        match tokio::time::timeout(Duration::from_secs(120), line.next()).await {
            Ok(Some(Ok(Message::Text(text)))) => {
                let _ = app.emit("chat", text.as_str());
            }
            Ok(Some(Ok(Message::Close(_)))) | Ok(Some(Err(_))) | Ok(None) => return Ok(()),
            Ok(Some(Ok(_))) => {}
            Err(_) => {
                let _ = line.close(None).await;
                return Ok(());
            }
        }
        let _ = line.flush().await;
    }
}
