fn main() {
    // No JS-callable commands: the app's Rust code drives the plugin itself.
    tauri_plugin::Builder::new(&[]).android_path("android").build();
}
