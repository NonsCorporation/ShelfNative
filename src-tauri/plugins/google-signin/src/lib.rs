//! Native "Sign in with Google" for Android through Credential Manager — the
//! system account sheet — returning a Google ID token for the app to send to its
//! own backend. No browser, no client secret.
//!
//! Setup it needs in Google Cloud (see the app README): a Web OAuth client (its id
//! is `client_id` below and the ID token's audience) plus an Android OAuth client
//! in the same project for the app's package name and signing-key SHA-1.

use serde::{Deserialize, Serialize};
use tauri::{
    plugin::{Builder, TauriPlugin},
    Manager, Runtime,
};

#[derive(Debug, thiserror::Error)]
pub enum Error {
    /// The user dismissed the account sheet.
    #[error("sign-in cancelled")]
    Cancelled,
    /// No Google account (or no Play services) to sign in with on this device.
    #[error("no Google account available")]
    NoAccount,
    /// Not Android.
    #[error("native Google sign-in is only available on Android")]
    Unsupported,
    /// Anything else, with Credential Manager's own description (e.g. a Google
    /// Cloud misconfiguration reports "developer console is not set up correctly").
    #[error("{0}")]
    Failed(String),
}

#[cfg(target_os = "android")]
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SignInRequest<'a> {
    client_id: &'a str,
    nonce: &'a str,
}

#[cfg(target_os = "android")]
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SignInResponse {
    id_token: String,
}

pub struct GoogleSignin<R: Runtime> {
    #[cfg(target_os = "android")]
    handle: tauri::plugin::PluginHandle<R>,
    #[cfg(not(target_os = "android"))]
    _runtime: std::marker::PhantomData<fn() -> R>,
}

impl<R: Runtime> GoogleSignin<R> {
    /// Shows the account sheet and returns a Google ID token for `client_id`
    /// (the Web client id) whose `nonce` claim is `nonce`.
    pub async fn sign_in(&self, client_id: &str, nonce: &str) -> Result<String, Error> {
        #[cfg(target_os = "android")]
        {
            use tauri::plugin::mobile::PluginInvokeError;
            return match self
                .handle
                .run_mobile_plugin_async::<SignInResponse>("signIn", SignInRequest { client_id, nonce })
                .await
            {
                Ok(r) => Ok(r.id_token),
                Err(PluginInvokeError::InvokeRejected(e)) => Err(match e.code.as_deref() {
                    Some("cancelled") => Error::Cancelled,
                    Some("no_credential") => Error::NoAccount,
                    _ => Error::Failed(e.message.unwrap_or_default()),
                }),
                Err(e) => Err(Error::Failed(e.to_string())),
            };
        }
        #[cfg(not(target_os = "android"))]
        {
            let _ = (client_id, nonce);
            Err(Error::Unsupported)
        }
    }
}

/// `app.google_signin()` on anything that can reach the app state.
pub trait GoogleSigninExt<R: Runtime> {
    fn google_signin(&self) -> &GoogleSignin<R>;
}

impl<R: Runtime, T: Manager<R>> GoogleSigninExt<R> for T {
    fn google_signin(&self) -> &GoogleSignin<R> {
        self.state::<GoogleSignin<R>>().inner()
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("google-signin")
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            {
                let handle = api.register_android_plugin("com.someshelf.googlesignin", "GoogleSignInPlugin")?;
                app.manage(GoogleSignin::<R> { handle });
            }
            #[cfg(not(target_os = "android"))]
            {
                let _ = api;
                app.manage(GoogleSignin::<R> { _runtime: std::marker::PhantomData });
            }
            Ok(())
        })
        .build()
}
