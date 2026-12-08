// SlaxxOFFICE – Done by IT-DUMMKOPFEN – GPL-3.0-or-later
// The Rust side stays small: native file dialogs, reading/writing files,
// files passed on start (or opened via Finder/Explorer) and the close guard.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod clip;
mod spell;

use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;

#[derive(Default)]
struct AppState {
    guard: Mutex<bool>,
    pending_files: Mutex<Vec<String>>,
}

#[derive(Default)]
struct SpellState {
    dicts: Mutex<HashMap<String, Arc<spell::Dictionary>>>,
    personal: Mutex<Option<HashSet<String>>>,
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

// ------------------------------------------------------------------ spell checking

fn valid_lang(code: &str) -> bool {
    !code.is_empty() && code.len() < 16 && code.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

fn user_dict_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("dictionaries");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn bundled_dict_dir(app: &AppHandle) -> Option<PathBuf> {
    app.path().resource_dir().ok().map(|d| d.join("dictionaries"))
}

/// Folder that contains index.aff/index.dic for a language (user download wins over bundled).
fn dict_folder(app: &AppHandle, lang: &str) -> Option<PathBuf> {
    let mut cands = Vec::new();
    if let Ok(u) = user_dict_dir(app) {
        cands.push(u.join(lang));
    }
    if let Some(b) = bundled_dict_dir(app) {
        cands.push(b.join(lang));
    }
    cands.into_iter().find(|d| d.join("index.aff").is_file() && d.join("index.dic").is_file())
}

fn get_dict(app: &AppHandle, state: &SpellState, lang: &str) -> Result<Arc<spell::Dictionary>, String> {
    if !valid_lang(lang) {
        return Err("invalid language".into());
    }
    if let Some(d) = state.dicts.lock().unwrap().get(lang) {
        return Ok(d.clone());
    }
    let folder = dict_folder(app, lang).ok_or_else(|| format!("dictionary {} not installed", lang))?;
    let aff = std::fs::read_to_string(folder.join("index.aff")).map_err(|e| e.to_string())?;
    let dic = std::fs::read_to_string(folder.join("index.dic")).map_err(|e| e.to_string())?;
    let d = Arc::new(spell::load(&aff, &dic)?);
    state.dicts.lock().unwrap().insert(lang.to_string(), d.clone());
    Ok(d)
}

fn personal_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("personal-dictionary.txt"))
}

fn with_personal<R>(app: &AppHandle, state: &SpellState, f: impl FnOnce(&mut HashSet<String>) -> R) -> R {
    let mut guard = state.personal.lock().unwrap();
    if guard.is_none() {
        let set: HashSet<String> = personal_path(app)
            .ok()
            .and_then(|p| std::fs::read_to_string(p).ok())
            .map(|s| s.lines().map(|l| l.trim().to_string()).filter(|l| !l.is_empty()).collect())
            .unwrap_or_default();
        *guard = Some(set);
    }
    f(guard.as_mut().unwrap())
}

fn save_personal(app: &AppHandle, words: &HashSet<String>) -> Result<(), String> {
    let p = personal_path(app)?;
    if let Some(dir) = p.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let mut list: Vec<&String> = words.iter().collect();
    list.sort();
    let text: Vec<&str> = list.iter().map(|s| s.as_str()).collect();
    std::fs::write(p, text.join("\n")).map_err(|e| e.to_string())
}

/// Installed languages: (code, bundled)
#[tauri::command]
async fn spell_installed(app: AppHandle) -> Vec<(String, bool)> {
    let mut out: Vec<(String, bool)> = Vec::new();
    let scan = |dir: Option<PathBuf>, bundled: bool, out: &mut Vec<(String, bool)>| {
        if let Some(Ok(rd)) = dir.map(std::fs::read_dir) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                if e.path().join("index.dic").is_file() && !out.iter().any(|(c, _)| c == &name) {
                    out.push((name, bundled));
                }
            }
        }
    };
    scan(bundled_dict_dir(&app), true, &mut out);
    scan(user_dict_dir(&app).ok(), false, &mut out);
    out
}

/// Store a downloaded dictionary file (header x-lang, x-name = index.aff | index.dic | license)
#[tauri::command]
async fn spell_install_file(app: AppHandle, state: State<'_, SpellState>, request: Request<'_>) -> Result<(), String> {
    let lang = header(&request, "x-lang").ok_or("missing lang")?;
    let name = header(&request, "x-name").ok_or("missing name")?;
    if !valid_lang(&lang) || !["index.aff", "index.dic", "license"].contains(&name.as_str()) {
        return Err("invalid file".into());
    }
    let data = match request.body() {
        InvokeBody::Raw(data) => data.clone(),
        _ => return Err("expected binary body".into()),
    };
    let dir = user_dict_dir(&app)?.join(&lang);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    std::fs::write(dir.join(&name), data).map_err(|e| e.to_string())?;
    state.dicts.lock().unwrap().remove(&lang);
    Ok(())
}

/// Returns the misspelled words of the list.
#[tauri::command]
async fn spell_check(app: AppHandle, state: State<'_, SpellState>, lang: String, words: Vec<String>) -> Result<Vec<String>, String> {
    let dict = get_dict(&app, &state, &lang)?;
    let personal: HashSet<String> = with_personal(&app, &state, |p| p.clone());
    Ok(words
        .into_iter()
        .filter(|w| !personal.contains(w) && !spell::check(&dict, w))
        .collect())
}

#[tauri::command]
async fn spell_suggest(app: AppHandle, state: State<'_, SpellState>, lang: String, word: String) -> Result<Vec<String>, String> {
    let dict = get_dict(&app, &state, &lang)?;
    let mut s = spell::suggest(&dict, &word);
    s.truncate(8);
    Ok(s)
}

#[tauri::command]
async fn spell_personal(app: AppHandle, state: State<'_, SpellState>, add: Option<String>, remove: Option<String>) -> Result<Vec<String>, String> {
    with_personal(&app, &state, |p| {
        let mut changed = false;
        if let Some(w) = add {
            changed |= p.insert(w.trim().to_string());
        }
        if let Some(w) = remove {
            changed |= p.remove(w.trim());
        }
        if changed {
            save_personal(&app, p)?;
        }
        let mut v: Vec<String> = p.iter().cloned().collect();
        v.sort();
        Ok(v)
    })
}

fn main() {
    let builder = tauri::Builder::default();
    // our own shortcuts (Cmd+Z, Cmd+F, …) must reach the web view, so no default macOS menu
    #[cfg(target_os = "macos")]
    let builder = builder.enable_macos_default_menu(false);
    let app = builder
        .setup(|_app| {
            // macOS: WKWebView needs a native Edit menu, otherwise Cmd+C/V/X/A do nothing.
            // Only clipboard items + app items – undo, find etc. stay with the web view.
            #[cfg(target_os = "macos")]
            {
                use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
                let app: &tauri::App = _app;
                let quit = MenuItemBuilder::with_id("slaxx-quit", "Quit SlaxxOFFICE").accelerator("CmdOrCtrl+Q").build(app)?;
                let app_menu = SubmenuBuilder::new(app, "SlaxxOFFICE")
                    .item(&PredefinedMenuItem::hide(app, None)?)
                    .item(&PredefinedMenuItem::hide_others(app, None)?)
                    .item(&PredefinedMenuItem::show_all(app, None)?)
                    .separator()
                    .item(&quit)
                    .build()?;
                let edit_menu = SubmenuBuilder::new(app, "Edit")
                    .item(&PredefinedMenuItem::cut(app, None)?)
                    .item(&PredefinedMenuItem::copy(app, None)?)
                    .item(&PredefinedMenuItem::paste(app, None)?)
                    .item(&PredefinedMenuItem::select_all(app, None)?)
                    .build()?;
                let window_menu = SubmenuBuilder::new(app, "Window")
                    .item(&PredefinedMenuItem::minimize(app, None)?)
                    .item(&PredefinedMenuItem::fullscreen(app, None)?)
                    .build()?;
                let menu = MenuBuilder::new(app).items(&[&app_menu, &edit_menu, &window_menu]).build()?;
                app.set_menu(menu)?;
                app.on_menu_event(|handle, ev| {
                    if ev.id() == "slaxx-quit" {
                        let _ = handle.emit("slaxx-close-requested", ());
                    }
                });
            }
            Ok(())
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .manage(SpellState::default())
        .manage(clip::ClipState::default())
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
            quit_app,
            spell_installed,
            spell_install_file,
            spell_check,
            spell_suggest,
            spell_personal,
            clip::clip_read,
            clip::clip_write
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
