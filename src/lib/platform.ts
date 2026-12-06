// SlaxxOFFICE – platform layer: Tauri when running as app, browser fallbacks for `npm run web`.
import { invoke } from '@tauri-apps/api/core';

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const modKey = isMac ? '⌘' : 'Strg';

export interface FileFilter { name: string; extensions: string[] }
export interface LoadedFile { name: string; path: string | null; bytes: Uint8Array }

export function baseName(p: string): string {
  return p.split(/[\\/]/).pop() || p;
}
export function extOf(name: string): string {
  const m = /\.([^.\\/]+)$/.exec(name);
  return m ? m[1].toLowerCase() : '';
}

export async function readPath(path: string): Promise<Uint8Array> {
  const buf = await invoke<ArrayBuffer>('read_file', { path });
  return new Uint8Array(buf);
}

export async function writePath(path: string, bytes: Uint8Array): Promise<void> {
  await invoke('write_file', bytes, { headers: { 'x-path': encodeURIComponent(path) } });
}

/** Ask the user for one or more files and load them. */
export async function pickFiles(title: string, filters: FileFilter[]): Promise<LoadedFile[]> {
  if (isTauri) {
    const paths = await invoke<string[]>('open_dialog', { title, filters });
    const out: LoadedFile[] = [];
    for (const p of paths) out.push({ name: baseName(p), path: p, bytes: await readPath(p) });
    return out;
  }
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.multiple = true;
    inp.accept = filters.flatMap((f) => f.extensions).filter((e) => e !== '*').map((e) => '.' + e).join(',');
    inp.onchange = async () => {
      const files = Array.from(inp.files || []);
      resolve(await Promise.all(files.map(async (f) => ({ name: f.name, path: null, bytes: new Uint8Array(await f.arrayBuffer()) }))));
    };
    inp.oncancel = () => resolve([]);
    inp.click();
  });
}

/** Ask for a target file name. Returns the path (Tauri) or the file name (browser), null if cancelled. */
export async function pickSavePath(title: string, fileName: string, filters: FileFilter[]): Promise<string | null> {
  if (isTauri) return (await invoke<string | null>('save_dialog', { title, fileName, filters })) ?? null;
  const n = window.prompt(title, fileName);
  return n || null;
}

/** Write bytes to a path (Tauri) or trigger a download (browser). */
export async function saveBytes(pathOrName: string, bytes: Uint8Array, mime = 'application/octet-stream'): Promise<void> {
  if (isTauri) return writePath(pathOrName, bytes);
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = baseName(pathOrName);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export async function startupFiles(): Promise<string[]> {
  if (!isTauri) return [];
  try { return await invoke<string[]>('startup_files'); } catch { return []; }
}

export async function setCloseGuard(on: boolean) {
  if (isTauri) try { await invoke('set_close_guard', { on }); } catch { /* ignore */ }
}

export async function quitApp() {
  if (isTauri) await invoke('quit_app');
  else window.close();
}

export async function smokePath(): Promise<string | null> {
  if (!isTauri) return null;
  try { return await invoke<string | null>('smoke_path'); } catch { return null; }
}

export async function onTauriEvent<T>(name: string, cb: (payload: T) => void) {
  if (!isTauri) return;
  const { listen } = await import('@tauri-apps/api/event');
  await listen<T>(name, (e) => cb(e.payload));
}

export async function onFileDrop(cb: (paths: string[]) => void) {
  if (!isTauri) return;
  const { getCurrentWebview } = await import('@tauri-apps/api/webview');
  await getCurrentWebview().onDragDropEvent((e) => {
    if (e.payload.type === 'drop') cb(e.payload.paths);
  });
}

export async function openExternal(url: string) {
  if (isTauri) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
  } else window.open(url, '_blank');
}
