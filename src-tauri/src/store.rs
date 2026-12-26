//! What the app remembers for when there is no connection: the last answer to every read, and the changes still to be
//! sent. Both are the signed-in person's own and go when they sign out.

use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use std::path::Path;
use std::sync::Mutex;

/// An answer bigger than this is not worth keeping.
const LARGEST: usize = 4 * 1024 * 1024;
const KEPT_DAYS: i64 = 45;

pub struct Store(Mutex<Connection>);

pub struct Queued {
    pub id: i64,
    pub method: String,
    pub path: String,
    pub body: String,
}

pub fn now() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_secs() as i64)
}

/// The changes that can wait: each says all there is to say about one thing of the reader's own, so sending it later
/// means the same. Everything else (a message, a comment, a sign-in) fails at once instead.
pub fn can_wait(method: &str, path: &str) -> bool {
    let parts: Vec<&str> = path.split('?').next().unwrap_or("").trim_matches('/').split('/').collect();
    let number = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    match (method, parts.as_slice()) {
        ("PUT" | "DELETE", ["api", "shelf", id]) => number(id),
        ("PUT", ["api", "shelf", id, "note" | "private" | "edition" | "custom-pages"]) => number(id),
        ("POST", ["api", "shelf", id, "dnf"]) => number(id),
        ("PUT" | "DELETE", ["api", "media", id, "rating" | "favorite"]) => number(id),
        ("PUT", ["api", "media", id, "review"]) => number(id),
        ("PUT" | "DELETE", ["api", "episodes", id, "watch"]) => number(id),
        ("POST", ["api", "activity", "progress"]) | ("PUT", ["api", "activity", "read-dates"]) => true,
        _ => false,
    }
}

impl Store {
    pub fn open(dir: &Path) -> rusqlite::Result<Self> {
        let _ = std::fs::create_dir_all(dir);
        Self::with(Connection::open(dir.join("offline.db"))?)
    }

    fn with(db: Connection) -> rusqlite::Result<Self> {
        db.execute_batch(
            "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
             CREATE TABLE IF NOT EXISTS answers (path TEXT PRIMARY KEY, body BLOB NOT NULL, at INTEGER NOT NULL);
             CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, method TEXT NOT NULL, path TEXT NOT NULL,
               body TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0);",
        )?;
        db.execute("DELETE FROM answers WHERE at < ?1", [now() - KEPT_DAYS * 86_400])?;
        Ok(Store(Mutex::new(db)))
    }

    pub fn remember(&self, path: &str, body: &[u8]) {
        if body.len() <= LARGEST {
            let _ = self.0.lock().unwrap().execute(
                "INSERT INTO answers (path, body, at) VALUES (?1, ?2, ?3)
                 ON CONFLICT(path) DO UPDATE SET body = excluded.body, at = excluded.at",
                params![path, body, now()],
            );
        }
    }

    pub fn recall(&self, path: &str) -> Option<Vec<u8>> {
        let db = self.0.lock().unwrap();
        db.query_row("SELECT body FROM answers WHERE path = ?1", [path], |r| r.get(0)).optional().ok().flatten()
    }

    pub fn forget_all(&self) {
        let _ = self.0.lock().unwrap().execute_batch("DELETE FROM answers; DELETE FROM outbox;");
    }

    /// Put a change aside until there is a connection, and show it in the remembered answers meanwhile.
    pub fn put_aside(&self, method: &str, path: &str, body: &str) {
        // Progress without a date means "now", which must be the moment it was made and not the moment it is sent.
        let mut body = body.to_string();
        if let Ok(mut v) = serde_json::from_str::<Value>(&body) {
            if v.get("event_date").is_some_and(|d| d == 0) {
                v["event_date"] = json!(now());
                body = v.to_string();
            }
        }
        let _ = self.0.lock().unwrap()
            .execute("INSERT INTO outbox (method, path, body) VALUES (?1, ?2, ?3)", params![method, path, body]);
        self.show(method, path, &body);
    }

    pub fn next_queued(&self) -> Option<Queued> {
        let db = self.0.lock().unwrap();
        db.query_row("SELECT id, method, path, body FROM outbox ORDER BY id LIMIT 1", [], |r| {
            Ok(Queued { id: r.get(0)?, method: r.get(1)?, path: r.get(2)?, body: r.get(3)? })
        })
        .optional().ok().flatten()
    }

    pub fn done(&self, id: i64) {
        let _ = self.0.lock().unwrap().execute("DELETE FROM outbox WHERE id = ?1", [id]);
    }

    /// The server failed on it. After a few times it is dropped, so that it does not hold up the ones behind it.
    pub fn failed(&self, id: i64) {
        let db = self.0.lock().unwrap();
        let _ = db.execute("UPDATE outbox SET tries = tries + 1 WHERE id = ?1", [id]);
        let _ = db.execute("DELETE FROM outbox WHERE tries >= 5", []);
    }

    pub fn waiting(&self) -> i64 {
        self.0.lock().unwrap().query_row("SELECT COUNT(*) FROM outbox", [], |r| r.get(0)).unwrap_or(0)
    }

    /// Write a change made without a connection into the remembered answers, so the shelf shows it at once.
    fn show(&self, method: &str, path: &str, body: &str) {
        let parts: Vec<&str> = path.trim_matches('/').split('/').collect();
        let body: Value = serde_json::from_str(body).unwrap_or(Value::Null);
        let (kind, id) = match parts.as_slice() {
            ["api", "shelf", id, ..] => ("shelf", *id),
            ["api", "media", id, what] => (*what, *id),
            _ => return,
        };
        let Ok(media) = id.parse::<i64>() else { return };
        match kind {
            "shelf" => {
                let field = match parts.get(3) {
                    None if method == "DELETE" => None,
                    None => Some(("status", body["status"].clone())),
                    Some(&"dnf") => Some(("status", json!("dnf"))),
                    Some(&"note") => Some(("note", body["note"].clone())),
                    Some(&"private") => Some(("private", body["private"].clone())),
                    Some(&"custom-pages") => Some(("custom_pages", body["pages"].clone())),
                    _ => return,
                };
                self.edit("/api/shelf%", |answer| {
                    let Some(items) = answer["items"].as_array_mut() else { return false };
                    let before = items.len();
                    match &field {
                        None => items.retain(|i| i["media_id"] != media),
                        Some((name, value)) => {
                            for i in items.iter_mut().filter(|i| i["media_id"] == media) {
                                i[*name] = value.clone();
                            }
                        }
                    }
                    let gone = before - items.len();
                    if let (true, Some(total)) = (gone > 0, answer["total"].as_u64()) {
                        answer["total"] = json!(total.saturating_sub(gone as u64));
                    }
                    true
                });
            }
            "rating" => self.edit(&format!("/api/media/{media}/rating"), |a| {
                a["own"] = if method == "DELETE" { Value::Null } else { body["value"].clone() };
                true
            }),
            "review" => self.edit(&format!("/api/media/{media}/rating"), |a| {
                a["own_review"] = body["review"].clone();
                true
            }),
            "favorite" => self.edit(&format!("/api/media/{media}/favorite"), |a| {
                a["liked"] = json!(method == "PUT");
                true
            }),
            _ => {}
        }
    }

    fn edit(&self, like: &str, change: impl Fn(&mut Value) -> bool) {
        let db = self.0.lock().unwrap();
        let rows: Vec<(String, Vec<u8>)> = db
            .prepare("SELECT path, body FROM answers WHERE path LIKE ?1")
            .and_then(|mut q| q.query_map([like], |r| Ok((r.get(0)?, r.get(1)?)))?.collect())
            .unwrap_or_default();
        for (path, body) in rows {
            let Ok(mut answer) = serde_json::from_slice::<Value>(&body) else { continue };
            if answer.is_object() && change(&mut answer) {
                let _ = db.execute("UPDATE answers SET body = ?2 WHERE path = ?1", params![path, answer.to_string().into_bytes()]);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store() -> Store {
        Store::with(Connection::open_in_memory().unwrap()).unwrap()
    }

    #[test]
    fn only_the_readers_own_changes_wait() {
        for (m, p) in [("PUT", "/api/shelf/12"), ("DELETE", "/api/media/3/favorite"), ("POST", "/api/activity/progress")] {
            assert!(can_wait(m, p), "{m} {p}");
        }
        for (m, p) in [
            ("POST", "/api/chats/1/messages"), ("POST", "/api/auth/login"), ("DELETE", "/api/library"),
            ("PUT", "/api/shelf/x"), ("POST", "/api/feed/comments"), ("PUT", "/api/media/3"),
        ] {
            assert!(!can_wait(m, p), "{m} {p}");
        }
    }

    #[test]
    fn a_change_shows_before_it_is_sent() {
        let s = store();
        s.remember("/api/shelf", br#"{"items":[{"media_id":1,"status":"active"},{"media_id":2,"status":"done"}],"total":2}"#);
        s.put_aside("PUT", "/api/shelf/1", r#"{"status":"wishlist"}"#);
        s.put_aside("DELETE", "/api/shelf/2", "");
        let v: Value = serde_json::from_slice(&s.recall("/api/shelf").unwrap()).unwrap();
        assert_eq!(v["items"], json!([{"media_id":1,"status":"wishlist"}]));
        assert_eq!(v["total"], 1);
        assert_eq!(s.waiting(), 2);
    }

    #[test]
    fn progress_keeps_the_time_it_was_made() {
        let s = store();
        s.put_aside("POST", "/api/activity/progress", r#"{"media_id":1,"page":20,"event_date":0}"#);
        let sent: Value = serde_json::from_str(&s.next_queued().unwrap().body).unwrap();
        assert!(sent["event_date"].as_i64().unwrap() > 1_600_000_000);
    }

    #[test]
    fn a_change_the_server_keeps_failing_on_is_dropped() {
        let s = store();
        s.put_aside("PUT", "/api/shelf/1", "{}");
        let id = s.next_queued().unwrap().id;
        (0..5).for_each(|_| s.failed(id));
        assert_eq!(s.waiting(), 0);
    }
}
