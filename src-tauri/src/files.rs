//! Saving a file the app made (an export, a picture to share) where the person says.

use base64::Engine;
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

/// Ask where, and write it there. False if they changed their mind.
#[tauri::command]
pub async fn save_file(app: AppHandle, name: String, bytes: String) -> Result<bool, String> {
    let bytes = base64::engine::general_purpose::STANDARD.decode(bytes).map_err(|e| e.to_string())?;
    // Only a name: the folder is theirs to choose.
    let name: String = name.chars().filter(|c| !c.is_control() && !r#"/\:*?"<>|"#.contains(*c)).collect();
    let (tell, told) = tokio::sync::oneshot::channel();
    let mut dialog = app.dialog().file().set_file_name(&name);
    if let Some((_, ext)) = name.rsplit_once('.') {
        dialog = dialog.add_filter(ext.to_uppercase(), &[ext]);
    }
    dialog.save_file(move |path| {
        let _ = tell.send(path);
    });
    let Some(path) = told.await.map_err(|e| e.to_string())? else { return Ok(false) };
    write(&app, path, &bytes)?;
    Ok(true)
}

#[cfg(desktop)]
fn write(_app: &AppHandle, path: tauri_plugin_dialog::FilePath, bytes: &[u8]) -> Result<(), String> {
    std::fs::write(path.into_path().map_err(|e| e.to_string())?, bytes).map_err(|e| e.to_string())
}

/// A phone answers with a `content:` address, which only its own file system plugin can write to.
#[cfg(mobile)]
fn write(app: &AppHandle, path: tauri_plugin_dialog::FilePath, bytes: &[u8]) -> Result<(), String> {
    use std::io::Write;
    use tauri_plugin_fs::{FsExt, OpenOptions};
    let mut options = OpenOptions::new();
    options.write(true).truncate(true);
    let mut file = app.fs().open(path, options).map_err(|e| e.to_string())?;
    file.write_all(bytes).map_err(|e| e.to_string())
}
