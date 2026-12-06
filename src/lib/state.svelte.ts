// SlaxxOFFICE – global UI state (theme, language, view options) with persistence.

export type Lang = 'de' | 'en';
export type Theme = 'dark' | 'light';

interface Settings {
  lang: Lang;
  theme: Theme;
  wrap: boolean;
  lineNumbers: boolean;
  showWhitespace: boolean;
  fontSize: number;
  tabSize: number;
  spellCheck: boolean;
  autoCorrect: boolean;
  spellLang: string;
  wordZoom: number;
  calcZoom: number;
  recent: { path: string; kind: string }[];
}

const KEY = 'slaxxoffice.settings.v1';

function load(): Settings {
  const sysLang: Lang = (navigator.language || 'de').toLowerCase().startsWith('de') ? 'de' : 'en';
  const def: Settings = {
    lang: sysLang, theme: 'dark', wrap: false, lineNumbers: true, showWhitespace: false,
    fontSize: 14, tabSize: 4, recent: [],
    spellCheck: true, autoCorrect: true, spellLang: '', wordZoom: 100, calcZoom: 100,
  };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...def, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return def;
}

export const settings = $state<Settings>(load());

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignore */ }
}

export function addRecent(path: string, kind: string) {
  settings.recent = [{ path, kind }, ...settings.recent.filter((r) => r.path !== path)].slice(0, 12);
  persist();
}

/** Toasts */
export interface Toast { id: number; text: string; kind: 'info' | 'ok' | 'error' }
export const toasts = $state<Toast[]>([]);
let toastId = 0;
export function toast(text: string, kind: Toast['kind'] = 'info', ms = 3200) {
  const id = ++toastId;
  toasts.push({ id, text, kind });
  setTimeout(() => {
    const i = toasts.findIndex((t) => t.id === id);
    if (i >= 0) toasts.splice(i, 1);
  }, ms);
}

/** Which info dialog is open */
export const dialogs = $state<{ open: null | 'help' | 'info' | 'history' | 'shortcuts' }>({ open: null });
