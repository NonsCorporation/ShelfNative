//! Covers and pictures, by the app's own `shelfimg:` address, so that they are kept on the device: a shelf opens with its
//! covers at once, and without a connection too.

use crate::{api::Net, config};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::time::SystemTime;
use tauri::{http::Response, AppHandle, Manager};

const LARGEST: usize = 12 * 1024 * 1024;
const KEPT: u64 = 400 * 1024 * 1024;

fn kind(bytes: &[u8]) -> Option<&'static str> {
    match bytes {
        [0xFF, 0xD8, 0xFF, ..] => Some("image/jpeg"),
        [0x89, b'P', b'N', b'G', ..] => Some("image/png"),
        [b'G', b'I', b'F', b'8', ..] => Some("image/gif"),
        [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P', ..] => Some("image/webp"),
        [_, _, _, _, b'f', b't', b'y', b'p', b'a', b'v', b'i', ..] => Some("image/avif"),
        _ => None,
    }
}

fn allowed(url: &str) -> bool {
    // Working on the app with a local server and its pictures.
    #[cfg(all(debug_assertions, not(test)))]
    if url.starts_with("http://localhost:") {
        return true;
    }
    url.starts_with("https://") || url.starts_with(&format!("{}/", config::api_url()))
}

fn folder(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_cache_dir().ok().map(|d| d.join("images"))
}

async fn picture(app: &AppHandle, url: &str) -> Option<Vec<u8>> {
    if !allowed(url) {
        return None;
    }
    let file = folder(app)?.join(format!("{:x}", Sha256::digest(url)));
    if let Ok(bytes) = std::fs::read(&file) {
        return Some(bytes);
    }
    let answer = app.state::<Net>().http.get(url).send().await.ok()?;
    if !answer.status().is_success() || answer.content_length().is_some_and(|n| n as usize > LARGEST) {
        return None;
    }
    let bytes = answer.bytes().await.ok()?.to_vec();
    kind(&bytes)?;
    if bytes.len() <= LARGEST {
        let _ = std::fs::create_dir_all(file.parent()?);
        let _ = std::fs::write(&file, &bytes);
    }
    Some(bytes)
}

pub async fn answer(app: &AppHandle, path: &str) -> Response<Vec<u8>> {
    let url = percent_decode(path.trim_start_matches('/'));
    let found = picture(app, &url).await;
    let reply = Response::builder().header("Access-Control-Allow-Origin", "*");
    match found.as_deref().and_then(kind) {
        Some(kind) => reply.header("Content-Type", kind).header("Cache-Control", "max-age=31536000").body(found.unwrap()),
        None => reply.status(404).body(Vec::new()),
    }
    .expect("a response")
}

fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let hex = |c: u8| (c as char).to_digit(16);
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        match (b[i], b.get(i + 1).copied().and_then(hex), b.get(i + 2).copied().and_then(hex)) {
            (b'%', Some(h), Some(l)) => {
                out.push((h * 16 + l) as u8);
                i += 3;
            }
            (c, ..) => {
                out.push(c);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Keep the folder to its size: the pictures written longest ago go first.
pub fn tidy(dir: &Path) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    let mut files: Vec<(SystemTime, u64, PathBuf)> = entries
        .flatten()
        .filter_map(|e| e.metadata().ok().map(|m| (m.modified().unwrap_or(SystemTime::UNIX_EPOCH), m.len(), e.path())))
        .collect();
    let mut size: u64 = files.iter().map(|f| f.1).sum();
    files.sort();
    for (_, len, path) in files {
        if size <= KEPT {
            break;
        }
        if std::fs::remove_file(path).is_ok() {
            size -= len;
        }
    }
}

pub fn tidy_later(app: &AppHandle) {
    if let Some(dir) = folder(app) {
        std::thread::spawn(move || tidy(&dir));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_addresses() {
        assert_eq!(percent_decode("https%3A%2F%2Fa.b%2F%D0%B6.jpg"), "https://a.b/ж.jpg");
        assert_eq!(percent_decode("100%"), "100%");
    }

    #[test]
    fn only_pictures_pass() {
        assert_eq!(kind(b"\xFF\xD8\xFF\xE0"), Some("image/jpeg"));
        assert_eq!(kind(b"<html>"), None);
        assert_eq!(kind(b"<svg onload=x>"), None);
    }

    #[test]
    fn no_plain_or_local_addresses() {
        assert!(allowed("https://covers.example/a.jpg"));
        assert!(!allowed("http://192.168.0.1/a.jpg"));
        assert!(!allowed("file:///etc/passwd"));
    }
}
