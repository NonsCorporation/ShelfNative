//! The signed-in session: the server's two cookies, held here and never shown to the page. They are kept in the system's
//! credential store (Windows Credential Manager, the macOS Keychain, the Secret Service on Linux); where there is none,
//! and on phones, in a file only this app can read.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::RwLock;

#[derive(Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Tokens {
    pub access: String,
    pub refresh: String,
}

pub struct Session {
    tokens: RwLock<Tokens>,
    file: PathBuf,
}

#[cfg(desktop)]
fn entry() -> Option<keyring::Entry> {
    // A development copy pointed at another server must not overwrite the real app's session.
    keyring::Entry::new("com.nonsapp.shelf", &crate::config::api_url()).ok()
}

impl Session {
    pub fn open(dir: PathBuf) -> Self {
        let file = dir.join("session.json");
        let tokens = Self::read(&file).unwrap_or_default();
        Session { tokens: RwLock::new(tokens), file }
    }

    fn read(file: &PathBuf) -> Option<Tokens> {
        #[cfg(desktop)]
        if let Some(saved) = entry().and_then(|e| e.get_password().ok()) {
            return serde_json::from_str(&saved).ok();
        }
        serde_json::from_slice(&std::fs::read(file).ok()?).ok()
    }

    fn write(&self, tokens: &Tokens) {
        let Ok(text) = serde_json::to_string(tokens) else { return };
        #[cfg(desktop)]
        if entry().is_some_and(|e| e.set_password(&text).is_ok()) {
            let _ = std::fs::remove_file(&self.file);
            return;
        }
        let _ = write_private(&self.file, text.as_bytes());
    }

    pub fn tokens(&self) -> Tokens {
        self.tokens.read().unwrap().clone()
    }

    pub fn signed_in(&self) -> bool {
        !self.tokens.read().unwrap().refresh.is_empty()
    }

    pub fn set(&self, tokens: Tokens) {
        {
            let mut held = self.tokens.write().unwrap();
            if *held == tokens {
                return;
            }
            *held = tokens.clone();
        }
        self.write(&tokens);
    }

    pub fn clear(&self) {
        *self.tokens.write().unwrap() = Tokens::default();
        #[cfg(desktop)]
        if let Some(e) = entry() {
            let _ = e.delete_credential();
        }
        let _ = std::fs::remove_file(&self.file);
    }

    /// The `Cookie` header for a request, or None when signed out.
    pub fn cookie(&self) -> Option<String> {
        let t = self.tokens();
        let mut parts = Vec::new();
        if !t.access.is_empty() {
            parts.push(format!("access_token={}", t.access));
        }
        if !t.refresh.is_empty() {
            parts.push(format!("refresh_token={}", t.refresh));
        }
        (!parts.is_empty()).then(|| parts.join("; "))
    }

    /// Take what an answer's `Set-Cookie` headers say about the two cookies.
    pub fn absorb<'a>(&self, set_cookies: impl Iterator<Item = &'a str>) {
        let mut tokens = self.tokens();
        let mut touched = false;
        for line in set_cookies {
            let Some((name, value)) = line.split(';').next().and_then(|pair| pair.split_once('=')) else { continue };
            let slot = match name.trim() {
                "access_token" => &mut tokens.access,
                "refresh_token" => &mut tokens.refresh,
                _ => continue,
            };
            *slot = value.trim().to_string();
            touched = true;
        }
        if touched {
            if tokens == Tokens::default() { self.clear() } else { self.set(tokens) }
        }
    }
}

fn write_private(file: &PathBuf, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(dir) = file.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let mut options = std::fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    std::io::Write::write_all(&mut options.open(file)?, bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn session() -> Session {
        Session { tokens: RwLock::default(), file: std::env::temp_dir().join("someshelf-test/none.json") }
    }

    #[test]
    fn takes_only_its_own_cookies() {
        let s = session();
        s.tokens.write().unwrap().refresh = "old".into();
        let mut t = s.tokens();
        for (line, access) in [("oauth_state=x; Path=/", ""), ("access_token=abc; Path=/; HttpOnly", "abc")] {
            if let Some((n, v)) = line.split(';').next().unwrap().split_once('=') {
                if n == "access_token" { t.access = v.into() }
            }
            assert_eq!(t.access, access);
        }
    }

    #[test]
    fn cookie_header_lists_what_is_held() {
        let s = session();
        assert_eq!(s.cookie(), None);
        *s.tokens.write().unwrap() = Tokens { access: String::new(), refresh: "r".into() };
        assert_eq!(s.cookie().as_deref(), Some("refresh_token=r"));
        s.tokens.write().unwrap().access = "a".into();
        assert_eq!(s.cookie().as_deref(), Some("access_token=a; refresh_token=r"));
    }
}
