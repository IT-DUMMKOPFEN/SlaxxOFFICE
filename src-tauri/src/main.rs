// SlaxxOFFICE – Done by IT-DUMMKOPFEN – GPL-3.0-or-later
// The Rust side stays small: native file dialogs, reading/writing files,
// files passed on start (or opened via Finder/Explorer) and the close guard.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::Mutex;

use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;

#[derive(Default)]
struct AppState {
    guard: Mutex<bool>,
    pending_files: Mutex<Vec<String>>,
}

#[derive(serde::Deserialize)]
struct Filter {
    name: String,
    extensions: Vec<String>,
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn header(request: &Request<'_>, name: &str) -> Option<String> {
    request
        .headers()
        .get(name)
        .and_then(|v| v.to_str().ok())
        .map(percent_decode)
}

#[tauri::command]
async fn open_dialog(app: AppHandle, title: String, filters: Vec<Filter>) -> Vec<String> {
    let mut b = app.dialog().file().set_title(title);
    for f in &filters {
        let ex: Vec<&str> = f.extensions.iter().map(|s| s.as_str()).collect();
        b = b.add_filter(f.name.clone(), &ex);
    }
    b.blocking_pick_files()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|p| p.into_path().ok())
        .map(|p| p.to_string_lossy().to_string())
        .collect()
}

#[tauri::command]
async fn save_dialog(
    app: AppHandle,
    title: String,
    file_name: String,
    filters: Vec<Filter>,
) -> Option<String> {
    let mut b = app.dialog().file().set_title(title).set_file_name(file_name);
    for f in &filters {
        let ex: Vec<&str> = f.extensions.iter().map(|s| s.as_str()).collect();
        b = b.add_filter(f.name.clone(), &ex);
    }
    b.blocking_save_file()
        .and_then(|p| p.into_path().ok())
        .map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
fn read_file(path: String) -> Result<Response, String> {
    std::fs::read(&path).map(Response::new).map_err(|e| e.to_string())
}

/// Write the raw body to the path in header x-path (atomic via temp file).
#[tauri::command]
fn write_file(request: Request<'_>) -> Result<(), String> {
    let path = header(&request, "x-path").ok_or("missing path")?;
    let data = match request.body() {
        InvokeBody::Raw(data) => data.as_slice(),
        _ => return Err("expected binary body".into()),
    };
    let tmp = format!("{}.slxtmp", path);
    std::fs::write(&tmp, data).map_err(|e| e.to_string())?;
    if std::fs::rename(&tmp, &path).is_err() {
        let _ = std::fs::remove_file(&path);
        std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn file_exists(path: String) -> bool {
    std::path::Path::new(&path).exists()
}

#[tauri::command]
fn data_dir(app: AppHandle) -> Result<String, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
fn startup_files(state: State<'_, AppState>) -> Vec<String> {
    let mut list: Vec<String> = std::env::args()
        .skip(1)
        .filter(|a| !a.starts_with('-') && std::path::Path::new(a).is_file())
        .collect();
    let mut pending = state.pending_files.lock().unwrap();
    list.extend(pending.drain(..));
    list
}

/// CI smoke test: path for the result file (env SLAXX_SMOKE)
#[tauri::command]
fn smoke_path() -> Option<String> {
    std::env::var("SLAXX_SMOKE").ok()
}

#[tauri::command]
fn set_close_guard(state: State<'_, AppState>, on: bool) {
    *state.guard.lock().unwrap() = on;
}

#[tauri::command]
fn quit_app(app: AppHandle, state: State<'_, AppState>) {
    *state.guard.lock().unwrap() = false;
    app.exit(0);
}

fn main() {
    let builder = tauri::Builder::default();
    // our own shortcuts (Cmd+Z, Cmd+F, …) must reach the web view, so no default macOS menu
    #[cfg(target_os = "macos")]
    let builder = builder.enable_macos_default_menu(false);
    let app = builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let state = window.state::<AppState>();
                if *state.guard.lock().unwrap() {
                    api.prevent_close();
                    let _ = window.emit("slaxx-close-requested", ());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            open_dialog,
            save_dialog,
            read_file,
            write_file,
            file_exists,
            data_dir,
            startup_files,
            smoke_path,
            set_close_guard,
            quit_app
        ])
        .build(tauri::generate_context!())
        .expect("error while building SlaxxOFFICE");

    app.run(|handle, event| {
        if let tauri::RunEvent::ExitRequested { api, .. } = &event {
            let state = handle.state::<AppState>();
            if *state.guard.lock().unwrap() {
                api.prevent_exit();
                let _ = handle.emit("slaxx-close-requested", ());
            }
        }
        #[cfg(any(target_os = "macos", target_os = "ios"))]
        if let tauri::RunEvent::Opened { urls } = &event {
            let files: Vec<String> = urls
                .iter()
                .filter_map(|u| u.to_file_path().ok())
                .map(|p| p.to_string_lossy().to_string())
                .collect();
            if !files.is_empty() {
                let state = handle.state::<AppState>();
                state.pending_files.lock().unwrap().extend(files.clone());
                let _ = handle.emit("slaxx-open-files", files);
            }
        }
    });
}
