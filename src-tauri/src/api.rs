//! Every request the app makes goes through here: it carries the session, renews it when it has run out, and falls back
//! on what is remembered (store.rs) when the server cannot be reached.

use crate::{config, session::Session, store::{self, Store}};
use base64::Engine;
use reqwest::{header, Client, Method, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{ipc::Response, AppHandle, Emitter, Manager, State};

pub struct Net {
    pub http: Client,
    renewing: tokio::sync::Mutex<()>,
    sending: tokio::sync::Mutex<()>,
    online: AtomicBool,
}

impl Net {
    pub fn new() -> Self {
        let http = Client::builder()
            .user_agent(concat!("SomeShelf/", env!("CARGO_PKG_VERSION")))
            .connect_timeout(Duration::from_secs(10))
            .timeout(Duration::from_secs(120))
            .build()
            .expect("an HTTP client");
        Net { http, renewing: Default::default(), sending: Default::default(), online: AtomicBool::new(true) }
    }
}

#[derive(Deserialize)]
pub struct Call {
    method: String,
    /// Starts with /api/.
    path: String,
    content_type: Option<String>,
    body: Option<String>,
    /// A body that is not text (a picture, a form with a file), as base64.
    bytes: Option<String>,
}

#[derive(Serialize, Default)]
struct Head {
    status: u16,
    content_type: String,
    disposition: String,
    /// From memory: the server could not be reached.
    remembered: bool,
    /// Put aside to be sent later.
    queued: bool,
    /// The session is over: signing in again is the only way on.
    expired: bool,
}

/// What the page gets: the length of the head, the head as JSON, then the body as it came.
fn pack(head: Head, body: Vec<u8>) -> Response {
    let head = serde_json::to_vec(&head).unwrap_or_default();
    let mut out = Vec::with_capacity(4 + head.len() + body.len());
    out.extend((head.len() as u32).to_be_bytes());
    out.extend(head);
    out.extend(body);
    Response::new(out)
}

pub enum Failed {
    /// The server could not be reached.
    Offline(String),
    /// It answered that the session is over.
    Expired,
}

pub async fn send(app: &AppHandle, method: &Method, path: &str, content_type: Option<&str>, body: &[u8]) -> Result<reqwest::Response, String> {
    let (net, session) = (app.state::<Net>(), app.state::<Session>());
    let mut request = net.http.request(method.clone(), format!("{}{path}", config::api_url()));
    if let Some(cookie) = session.cookie() {
        request = request.header(header::COOKIE, cookie);
    }
    if let Some(kind) = content_type {
        request = request.header(header::CONTENT_TYPE, kind);
    }
    if !body.is_empty() {
        request = request.body(body.to_vec());
    }
    let answer = request.send().await.map_err(|e| e.without_url().to_string())?;
    session.absorb(answer.headers().get_all(header::SET_COOKIE).iter().filter_map(|v| v.to_str().ok()));
    Ok(answer)
}

/// Renew the session. Requests that run out of it together share one renewal: the ones behind find it already done.
pub async fn renew(app: &AppHandle) -> Result<(), Failed> {
    let (net, session) = (app.state::<Net>(), app.state::<Session>());
    let had = session.tokens().access;
    let _turn = net.renewing.lock().await;
    if session.tokens().access != had && !session.tokens().access.is_empty() {
        return Ok(());
    }
    if !session.signed_in() {
        return Err(Failed::Expired);
    }
    let answer = send(app, &Method::POST, "/api/auth/refresh", None, b"").await.map_err(Failed::Offline)?;
    match answer.status() {
        s if s.is_success() => Ok(()),
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => {
            session.clear();
            Err(Failed::Expired)
        }
        // The server is having a bad moment: that is no reason to sign anybody out.
        s => Err(Failed::Offline(format!("the server answered {s}"))),
    }
}

/// A request with the session, renewed once if the server says it has run out.
async fn send_signed(app: &AppHandle, method: &Method, path: &str, kind: Option<&str>, body: &[u8]) -> Result<reqwest::Response, Failed> {
    let answer = send(app, method, path, kind, body).await.map_err(Failed::Offline)?;
    if answer.status() != StatusCode::UNAUTHORIZED {
        return Ok(answer);
    }
    renew(app).await?;
    send(app, method, path, kind, body).await.map_err(Failed::Offline)
}

fn say_online(app: &AppHandle, online: bool) {
    let net = app.state::<Net>();
    let was = net.online.swap(online, Ordering::Relaxed);
    if was != online || !online {
        let _ = app.emit("connection", json!({ "online": online, "waiting": app.state::<Store>().waiting() }));
    }
}

/// Send what was put aside, oldest first. Stops at the first one that cannot get through.
pub async fn send_waiting(app: &AppHandle) {
    let (net, store) = (app.state::<Net>(), app.state::<Store>());
    let Ok(_turn) = net.sending.try_lock() else { return };
    let mut sent = 0;
    while let Some(q) = store.next_queued() {
        let method = Method::from_bytes(q.method.as_bytes()).unwrap_or(Method::PUT);
        match send_signed(app, &method, &q.path, Some("application/json"), q.body.as_bytes()).await {
            Ok(a) if a.status().is_server_error() || a.status() == StatusCode::TOO_MANY_REQUESTS => {
                store.failed(q.id);
                break;
            }
            // Refused (the book is gone, say) counts too: sending it again would change nothing.
            Ok(_) => store.done(q.id),
            Err(_) => break,
        }
        sent += 1;
    }
    if sent > 0 {
        let _ = app.emit("connection", json!({ "online": true, "waiting": store.waiting(), "sent": sent }));
    }
}

#[tauri::command]
pub async fn api(app: AppHandle, call: Call) -> Result<Response, String> {
    if !call.path.starts_with("/api/") {
        return Err("not an address of the server".into());
    }
    let store = app.state::<Store>();
    let method = Method::from_bytes(call.method.as_bytes()).map_err(|e| e.to_string())?;
    let body = match (&call.bytes, &call.body) {
        (Some(b64), _) => base64::engine::general_purpose::STANDARD.decode(b64).map_err(|e| e.to_string())?,
        (None, Some(text)) => text.clone().into_bytes(),
        _ => Vec::new(),
    };
    let kind = call.content_type.as_deref();
    let signing_in = call.path.starts_with("/api/auth/");
    let waits = store::can_wait(&call.method, &call.path);

    // What was put aside goes first, so an older change never lands on top of this one.
    if waits && store.waiting() > 0 {
        send_waiting(&app).await;
    }
    let result = if waits && store.waiting() > 0 {
        Err(Failed::Offline("earlier changes are still waiting".into()))
    } else if signing_in {
        // A wrong password is a 401 too: it must come back as it is.
        send(&app, &method, &call.path, kind, &body).await.map_err(Failed::Offline)
    } else {
        send_signed(&app, &method, &call.path, kind, &body).await
    };

    // An answer can also break off halfway.
    let result = match result {
        Ok(answer) => {
            let text = |h| answer.headers().get(h).and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
            let head = Head {
                status: answer.status().as_u16(),
                content_type: text(header::CONTENT_TYPE),
                disposition: text(header::CONTENT_DISPOSITION),
                ..Default::default()
            };
            answer.bytes().await.map(|b| (head, b.to_vec())).map_err(|e| Failed::Offline(e.without_url().to_string()))
        }
        Err(e) => Err(e),
    };

    match result {
        Ok((head, bytes)) => {
            say_online(&app, true);
            if method == Method::GET && head.status == 200 && head.content_type.contains("json") {
                store.remember(&call.path, &bytes);
            }
            if call.path == "/api/auth/logout" {
                app.state::<Session>().clear();
                store.forget_all();
            }
            Ok(pack(head, bytes))
        }
        Err(Failed::Expired) => {
            let head = Head { status: 401, content_type: "application/json".into(), expired: true, ..Default::default() };
            Ok(pack(head, br#"{"error":"signed out"}"#.to_vec()))
        }
        Err(Failed::Offline(why)) => {
            if call.path == "/api/auth/logout" {
                app.state::<Session>().clear();
                store.forget_all();
                return Ok(pack(Head { status: 200, ..Default::default() }, Vec::new()));
            }
            let json = "application/json".to_string();
            let answer = if method == Method::GET {
                store.recall(&call.path).map(|b| (Head { status: 200, content_type: json, remembered: true, ..Default::default() }, b))
            } else if waits {
                store.put_aside(&call.method, &call.path, &String::from_utf8_lossy(&body));
                Some((Head { status: 202, content_type: json, queued: true, ..Default::default() }, b"{}".to_vec()))
            } else {
                None
            };
            say_online(&app, false);
            answer.map(|(head, b)| pack(head, b)).ok_or(why)
        }
    }
}

/// While there is something to send, or the connection is known to be down, try again every little while.
pub fn keep_trying(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(15)).await;
            let net = app.state::<Net>();
            let down = !net.online.load(Ordering::Relaxed);
            if down && net.http.get(format!("{}/health", config::api_url())).send().await.is_ok_and(|a| a.status().is_success()) {
                say_online(&app, true);
            }
            if net.online.load(Ordering::Relaxed) && app.state::<Store>().waiting() > 0 {
                send_waiting(&app).await;
            }
        }
    });
}

#[tauri::command]
pub fn site(session: State<Session>) -> serde_json::Value {
    json!({ "url": config::site_url(), "signedIn": session.signed_in() })
}

/// Make sure the short-lived half of the session is good before a request that cannot renew it itself (the live line).
pub async fn renew_if_needed(app: &AppHandle) -> Result<(), Failed> {
    send_signed(app, &Method::GET, "/api/chat-unread", None, b"").await.map(|_| ())
}
