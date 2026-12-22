mod api;
mod config;
mod files;
#[cfg(desktop)]
mod google;
mod images;
mod session;
mod socket;
mod store;

use tauri::Manager;
#[cfg(desktop)]
use tauri_plugin_window_state::StateFlags;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // Opening the app (or a link to it) while it runs goes to the window that is there. This plugin has to be the first.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }));
    let builder = builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init());
    // Remember size, position (and so the monitor), maximized and full screen. Decorations are left out: the window is
    // frameless on Windows by config.
    #[cfg(desktop)]
    let builder = builder.plugin(
        tauri_plugin_window_state::Builder::default()
            .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED | StateFlags::FULLSCREEN)
            .with_denylist(&["sign-in"])
            .build(),
    );
    builder
        .register_asynchronous_uri_scheme_protocol("shelfimg", |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn(async move {
                responder.respond(images::answer(&app, request.uri().path()).await);
            });
        })
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            app.manage(session::Session::open(dir.clone()));
            app.manage(store::Store::open(&dir)?);
            app.manage(api::Net::new());
            app.manage(socket::Line::default());
            // Installers and the phone register the app's links; a copy that was only unpacked or built does it here.
            #[cfg(any(target_os = "linux", all(debug_assertions, windows)))]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                let _ = app.deep_link().register_all();
            }
            images::tidy_later(app.handle());
            api::keep_trying(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            api::api,
            api::site,
            files::save_file,
            #[cfg(desktop)]
            google::google_sign_in,
            socket::chat_connect,
            socket::chat_disconnect,
        ])
        .run(tauri::generate_context!())
        .expect("error while running SomeShelf");
}
