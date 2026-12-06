// SlaxxOFFICE – open documents (tabs), opening and saving.
import { t } from './i18n';
import { settings, addRecent, toast } from './state.svelte';
import {
  pickFiles, pickSavePath, saveBytes, readPath, baseName, extOf, isTauri, setCloseGuard,
  type FileFilter, type LoadedFile,
} from './platform';

export type Kind = 'text' | 'word' | 'calc' | 'present';

/** Every editor module registers one of these for its document. */
export interface EditorApi {
  exec(cmd: string, arg?: unknown): boolean | void;
  serialize(targetExt: string): Promise<Uint8Array>;
  focus(): void;
}

export interface Doc {
  id: number;
  kind: Kind;
  title: string;
  path: string | null;
  ext: string;
  dirty: boolean;
  /** file content to load when the editor mounts (cleared afterwards) */
  initial: Uint8Array | null;
}

export const docs = $state<{ list: Doc[]; active: number }>({ list: [], active: 0 });

/** editor APIs, kept outside of the reactive state */
export const apis = new Map<number, EditorApi>();

let nextId = 1;
const counters: Record<Kind, number> = { text: 0, word: 0, calc: 0, present: 0 };

export const ready: Record<Kind, boolean> = { text: true, word: true, calc: false, present: false };

export const KIND_EXT: Record<Kind, string> = { text: 'txt', word: 'docx', calc: 'xlsx', present: 'pptx' };

const WORD = ['docx', 'odt'];
const CALC = ['xlsx', 'ods'];
const PRESENT = ['pptx', 'odp'];
const LEGACY: Record<string, string> = { doc: 'docx', xls: 'xlsx', ppt: 'pptx' };

export function kindForExt(ext: string): Kind {
  if (WORD.includes(ext)) return 'word';
  if (CALC.includes(ext)) return 'calc';
  if (PRESENT.includes(ext)) return 'present';
  return 'text';
}

export function filtersFor(kind: Kind | 'all'): FileFilter[] {
  const lang = settings.lang;
  const n = (de: string, en: string) => (lang === 'de' ? de : en);
  const text: FileFilter = {
    name: n('Textdateien', 'Text files'),
    extensions: ['txt', 'md', 'markdown', 'log', 'csv', 'tsv', 'ini', 'cfg', 'conf', 'json', 'xml', 'yaml', 'yml', 'toml',
      'html', 'htm', 'css', 'js', 'mjs', 'ts', 'tsx', 'jsx', 'py', 'c', 'h', 'cpp', 'hpp', 'cs', 'java', 'kt', 'rs', 'go',
      'php', 'rb', 'pl', 'lua', 'sh', 'bat', 'ps1', 'sql', 'swift', 'pas', 'asm', 's', 'a', 'a65', 'inc', 'bas', 'svelte', 'vue'],
  };
  const word: FileFilter = { name: n('Dokumente (Word, Writer)', 'Documents (Word, Writer)'), extensions: WORD };
  const calc: FileFilter = { name: n('Tabellen (Excel, Calc)', 'Spreadsheets (Excel, Calc)'), extensions: CALC };
  const present: FileFilter = { name: n('Präsentationen (PowerPoint, Impress)', 'Presentations (PowerPoint, Impress)'), extensions: PRESENT };
  const all: FileFilter = { name: n('Alle Dateien', 'All files'), extensions: ['*'] };
  if (kind === 'text') return [text, all];
  if (kind === 'word') return [word, { name: 'HTML', extensions: ['html'] }, { name: n('Nur Text', 'Plain text'), extensions: ['txt'] }, all];
  if (kind === 'calc') return [calc, all];
  if (kind === 'present') return [present, all];
  const office: FileFilter = { name: n('Alle unterstützten Dateien', 'All supported files'), extensions: [...WORD, ...CALC, ...PRESENT, ...text.extensions] };
  return [office, text, word, calc, present, all];
}

export function activeDoc(): Doc | undefined {
  return docs.list.find((d) => d.id === docs.active);
}

export function activeApi(): EditorApi | undefined {
  return apis.get(docs.active);
}

function updateGuard() {
  setCloseGuard(docs.list.some((d) => d.dirty));
}

export function markDirty(id: number, dirty: boolean) {
  const d = docs.list.find((x) => x.id === id);
  if (d && d.dirty !== dirty) {
    d.dirty = dirty;
    updateGuard();
  }
}

export function newDoc(kind: Kind): Doc | null {
  if (!ready[kind]) {
    toast(t('msg.comingSoon', { mod: t(('mod.' + kind) as 'mod.text') }));
    docs.active = -(['text', 'word', 'calc', 'present'].indexOf(kind) + 1); // show the module page
    return null;
  }
  counters[kind]++;
  const base = t(('doc.untitled.' + kind) as 'doc.untitled.text');
  const ext = KIND_EXT[kind];
  const doc: Doc = { id: nextId++, kind, title: `${base} ${counters[kind]}`, path: null, ext, dirty: false, initial: null };
  docs.list.push(doc);
  docs.active = doc.id;
  return doc;
}

export function openLoaded(f: LoadedFile) {
  const ext = extOf(f.name);
  if (LEGACY[ext]) {
    toast(t('msg.legacy', { ext, alt: LEGACY[ext] }), 'error', 5000);
    return;
  }
  const kind = kindForExt(ext);
  if (!ready[kind]) {
    toast(t('msg.comingSoon', { mod: t(('mod.' + kind) as 'mod.text') }), 'info', 4000);
    return;
  }
  // already open? -> switch to it
  if (f.path) {
    const ex = docs.list.find((d) => d.path === f.path);
    if (ex) { docs.active = ex.id; return; }
  }
  const doc: Doc = { id: nextId++, kind, title: f.name, path: f.path, ext: ext || 'txt', dirty: false, initial: f.bytes };
  // replace an untouched, empty start document
  const cur = activeDoc();
  docs.list.push(doc);
  docs.active = doc.id;
  if (cur && !cur.path && !cur.dirty && cur.kind === kind && apis.get(cur.id)?.exec('isEmpty') === true) {
    closeDoc(cur.id, true);
  }
  if (f.path) addRecent(f.path, kind);
}

export async function openDialog(kind: Kind | 'all' = 'all') {
  const title = t('menu.open').replace(' …', '');
  try {
    const files = await pickFiles(title, filtersFor(kind));
    for (const f of files) openLoaded(f);
  } catch (e) {
    toast(t('msg.openFailed', { name: '', err: String(e) }), 'error');
  }
}

export async function openPath(path: string) {
  try {
    const bytes = await readPath(path);
    openLoaded({ name: baseName(path), path, bytes });
  } catch (e) {
    toast(t('msg.openFailed', { name: baseName(path), err: String(e) }), 'error', 5000);
    settings.recent = settings.recent.filter((r) => r.path !== path);
  }
}

export async function saveDoc(doc: Doc | undefined = activeDoc(), as = false): Promise<boolean> {
  if (!doc) return false;
  const api = apis.get(doc.id);
  if (!api) return false;
  let target = doc.path;
  let ext = doc.ext;
  if (as || !target || !isTauri) {
    const name = doc.path ? baseName(doc.path) : `${doc.title}.${ext}`;
    const p = await pickSavePath(t('menu.saveAs').replace(' …', ''), name, filtersFor(doc.kind));
    if (!p) return false;
    target = p;
    ext = extOf(p) || ext;
    if (!extOf(p)) target = `${p}.${ext}`;
  }
  try {
    const bytes = await api.serialize(ext);
    await saveBytes(target!, bytes);
    if (isTauri) {
      doc.path = target;
      doc.title = baseName(target!);
      doc.ext = ext;
      addRecent(target!, doc.kind);
    }
    doc.dirty = false;
    api.exec('markSaved');
    updateGuard();
    toast(t('msg.saved', { name: baseName(target!) }), 'ok');
    return true;
  } catch (e) {
    toast(t('msg.saveFailed', { err: String(e) }), 'error', 6000);
    return false;
  }
}

/** Ask-dialog (handled by App.svelte) */
export const ask = $state<{ open: boolean; title: string; text: string; input: string | null; buttons: { id: string; label: string; primary?: boolean; danger?: boolean }[]; resolve: ((id: string) => void) | null }>({
  open: false, title: '', text: '', input: null, buttons: [], resolve: null,
});

export function askUser(title: string, text: string, buttons: typeof ask.buttons): Promise<string> {
  return new Promise((resolve) => {
    ask.title = title; ask.text = text; ask.buttons = buttons; ask.input = null; ask.open = true;
    ask.resolve = (id) => { ask.open = false; resolve(id); };
  });
}

/** Ask for a line of text. Resolves null when cancelled. */
export function promptUser(title: string, label: string, value = ''): Promise<string | null> {
  return new Promise((resolve) => {
    ask.title = title; ask.text = label; ask.input = value; ask.open = true;
    ask.buttons = [{ id: 'cancel', label: t('dlg.cancel') }, { id: 'ok', label: t('dlg.ok'), primary: true }];
    ask.resolve = (id) => { ask.open = false; resolve(id === 'ok' ? (ask.input ?? '') : null); };
  });
}

/** Export the document in another format without changing its file name (e.g. PDF). */
export async function exportDoc(doc: Doc | undefined, ext: string, filterName: string): Promise<boolean> {
  if (!doc) return false;
  const api = apis.get(doc.id);
  if (!api) return false;
  const base = (doc.path ? baseName(doc.path) : doc.title).replace(/\.[^.]+$/, '');
  const p = await pickSavePath(t('menu.exportPdf').replace(' …', ''), `${base}.${ext}`, [{ name: filterName, extensions: [ext] }]);
  if (!p) return false;
  try {
    const target = extOf(p) ? p : `${p}.${ext}`;
    await saveBytes(target, await api.serialize(ext), ext === 'pdf' ? 'application/pdf' : undefined);
    toast(t('msg.saved', { name: baseName(target) }), 'ok');
    return true;
  } catch (e) {
    toast(t('msg.saveFailed', { err: String(e) }), 'error', 6000);
    return false;
  }
}

export async function closeDoc(id: number, force = false): Promise<boolean> {
  const i = docs.list.findIndex((d) => d.id === id);
  if (i < 0) return true;
  const doc = docs.list[i];
  if (doc.dirty && !force) {
    docs.active = id;
    const r = await askUser(t('dlg.unsavedTitle'), t('dlg.unsavedOne', { name: doc.title }), [
      { id: 'cancel', label: t('dlg.cancel') },
      { id: 'discard', label: t('dlg.dontSave'), danger: true },
      { id: 'save', label: t('dlg.save'), primary: true },
    ]);
    if (r === 'cancel') return false;
    if (r === 'save' && !(await saveDoc(doc))) return false;
  }
  const idx = docs.list.findIndex((d) => d.id === id);
  docs.list.splice(idx, 1);
  apis.delete(id);
  if (docs.active === id) {
    const next = docs.list[Math.min(idx, docs.list.length - 1)];
    docs.active = next ? next.id : 0;
  }
  updateGuard();
  return true;
}

export function cycleTab(dir: 1 | -1) {
  if (!docs.list.length) return;
  const i = docs.list.findIndex((d) => d.id === docs.active);
  const n = (i + dir + docs.list.length) % docs.list.length;
  docs.active = docs.list[n].id;
}
