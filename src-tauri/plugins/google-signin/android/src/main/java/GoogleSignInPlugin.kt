package com.someshelf.googlesignin

import android.app.Activity
import android.util.Log
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

@InvokeArg
class SignInArgs {
    lateinit var clientId: String
    lateinit var nonce: String
}

/**
 * Shows Google's account sheet through Credential Manager and returns the
 * Google-signed ID token. Rejections carry a code the Rust side maps:
 * "cancelled" (user dismissed), "no_credential" (no account to offer), "failed".
 */
@TauriPlugin
class GoogleSignInPlugin(private val activity: Activity) : Plugin(activity) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    private companion object {
        const val TAG = "GoogleSignIn"
    }

    @Command
    fun signIn(invoke: Invoke) {
        val args = invoke.parseArgs(SignInArgs::class.java)

        // The explicit "Sign in with Google" flow: lists every Google account on the
        // device, not only ones that signed in to this app before. The nonce comes
        // from our server and ends up in the token, so the server can tell the token
        // was minted for this very attempt.
        val option = GetSignInWithGoogleOption.Builder(args.clientId)
            .setNonce(args.nonce)
            .build()
        val request = GetCredentialRequest.Builder().addCredentialOption(option).build()

        scope.launch {
            try {
                val result = CredentialManager.create(activity).getCredential(activity, request)
                val credential = result.credential
                if (credential is CustomCredential &&
                    credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                ) {
                    val token = GoogleIdTokenCredential.createFrom(credential.data)
                    invoke.resolve(JSObject().put("idToken", token.idToken))
                } else {
                    invoke.reject("Unexpected credential type: ${credential.type}", "failed")
                }
            } catch (e: GetCredentialCancellationException) {
                // Also what Google reports when an account is picked but the app isn't
                // registered for it (Android OAuth client missing in Google Cloud).
                Log.w(TAG, "sign-in cancelled: ${e.type}: ${e.message}")
                invoke.reject("${e.type}: ${e.message}", "cancelled")
            } catch (e: NoCredentialException) {
                Log.w(TAG, "no credential: ${e.type}: ${e.message}")
                invoke.reject("No Google account available", "no_credential")
            } catch (e: GetCredentialException) {
                Log.w(TAG, "sign-in failed: ${e.type}: ${e.message}")
                invoke.reject("${e.type}: ${e.message}", "failed")
            } catch (e: GoogleIdTokenParsingException) {
                invoke.reject("Invalid Google ID token: ${e.message}", "failed")
            }
        }
    }
}
