// SlaxxOFFICE – system clipboard via arboard.
// The web clipboard API asks for permission on macOS (extra "Paste" button), so menus and
// context menus go through these commands instead.
use std::sync::Mutex;

use arboard::Clipboard;
use serde::Serialize;

#[derive(Default)]
pub struct ClipState(Mutex<Option<Clipboard>>);

#[derive(Serialize)]
pub struct ClipContent {
    text: Option<String>,
    html: Option<String>,
}

fn with<T>(state: &ClipState, f: impl FnOnce(&mut Clipboard) -> Result<T, String>) -> Result<T, String> {
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    if guard.is_none() {
        // on Linux the clipboard object must stay alive to keep serving copied data
        *guard = Some(Clipboard::new().map_err(|e| e.to_string())?);
    }
    f(guard.as_mut().unwrap())
}

#[tauri::command]
pub fn clip_read(state: tauri::State<'_, ClipState>) -> Result<ClipContent, String> {
    with(&state, |c| {
        let html = c.get().html().ok().filter(|h| !h.trim().is_empty());
        let text = c.get_text().ok();
        Ok(ClipContent { text, html })
    })
}

#[tauri::command]
pub fn clip_write(state: tauri::State<'_, ClipState>, text: String, html: Option<String>) -> Result<(), String> {
    with(&state, |c| match html {
        Some(h) => c.set_html(h, Some(text)).map_err(|e| e.to_string()),
        None => c.set_text(text).map_err(|e| e.to_string()),
    })
}
