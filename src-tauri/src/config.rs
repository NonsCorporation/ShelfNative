//! Where the server is. The address is fixed when the app is built (SHELF_API_URL, SHELF_SITE_URL); a development build
//! also reads it from its environment when it starts, so it can be pointed at a local server.

fn pick(built: Option<&'static str>, _runtime: &str, fallback: &str) -> String {
    #[cfg(debug_assertions)]
    if let Ok(v) = std::env::var(_runtime) {
        return v.trim_end_matches('/').to_string();
    }
    built.filter(|v| !v.is_empty()).unwrap_or(fallback).trim_end_matches('/').to_string()
}

/// The library server: accounts, catalog, shelves, messages.
pub fn api_url() -> String {
    pick(option_env!("SHELF_API_URL"), "SHELF_API_URL", "https://api.someshelf.com")
}

/// The web version: what a shared link points at, and where the server sends a browser back to after a Google sign-in.
pub fn site_url() -> String {
    pick(option_env!("SHELF_SITE_URL"), "SHELF_SITE_URL", "https://someshelf.com")
}
