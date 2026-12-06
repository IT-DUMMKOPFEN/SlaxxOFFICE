// SlaxxOFFICE – menus and global shortcuts
import { t, mk } from './i18n';
import { settings, persist, dialogs } from './state.svelte';
import { docs, newDoc, openDialog, openPath, saveDoc, closeDoc, activeDoc, activeApi, cycleTab, askUser } from './docs.svelte';
import { quitApp, baseName } from './platform';
import type { MenuItem } from './menu';

export const exec = (cmd: string, arg?: unknown) => activeApi()?.exec(cmd, arg);

export function setTheme(theme: 'dark' | 'light') {
  settings.theme = theme;
  persist();
}
export function toggleTheme() {
  setTheme(settings.theme === 'dark' ? 'light' : 'dark');
}
export function setLang(lang: 'de' | 'en') {
  settings.lang = lang;
  document.documentElement.lang = lang;
  persist();
}
export function zoom(d: number) {
  settings.fontSize = d === 0 ? 14 : Math.max(8, Math.min(40, settings.fontSize + d));
  persist();
}

export async function quit() {
  if (docs.list.some((d) => d.dirty)) {
    const r = await askUser(t('dlg.unsavedTitle'), t('dlg.unsavedQuit'), [
      { id: 'cancel', label: t('dlg.cancel') },
      { id: 'quit', label: t('dlg.quit'), danger: true },
    ]);
    if (r !== 'quit') return;
  }
  await quitApp();
}

export function newMenu(): MenuItem[] {
  return [
    { label: t('menu.newText'), icon: 'text', kbd: `${mk()}+N`, action: () => newDoc('text') },
    { label: t('menu.newWord'), icon: 'word', action: () => newDoc('word') },
    { label: t('menu.newCalc'), icon: 'calc', action: () => newDoc('calc') },
    { label: t('menu.newPresent'), icon: 'present', action: () => newDoc('present') },
  ];
}

export function fileMenu(): MenuItem[] {
  const doc = activeDoc();
  return [
    { label: t('menu.new'), icon: 'plus', sub: newMenu() },
    { label: t('menu.open'), icon: 'open', kbd: `${mk()}+O`, action: () => openDialog() },
    {
      label: t('menu.recent'), icon: 'history', sub: settings.recent.length
        ? [
            ...settings.recent.map((r) => ({ label: baseName(r.path), hint: r.path, icon: r.kind, action: () => openPath(r.path) })),
            'sep' as const,
            { label: t('menu.recentClear'), action: () => { settings.recent = []; persist(); } },
          ]
        : [{ label: t('menu.recentEmpty'), disabled: true }],
    },
    'sep',
    { label: t('menu.save'), icon: 'save', kbd: `${mk()}+S`, disabled: !doc, action: () => saveDoc() },
    { label: t('menu.saveAs'), kbd: `⇧+${mk()}+S`, disabled: !doc, action: () => saveDoc(undefined, true) },
    'sep',
    { label: t('menu.close'), icon: 'x', kbd: `${mk()}+W`, disabled: !doc, action: () => doc && closeDoc(doc.id) },
    { label: t('menu.quit'), icon: 'quit', kbd: `${mk()}+Q`, action: quit },
  ];
}

export function editMenu(): MenuItem[] {
  const has = !!activeDoc();
  return [
    { label: t('menu.undo'), icon: 'undo', kbd: `${mk()}+Z`, disabled: !has, action: () => exec('undo') },
    { label: t('menu.redo'), icon: 'redo', kbd: `${mk()}+Y`, disabled: !has, action: () => exec('redo') },
    'sep',
    { label: t('menu.cut'), icon: 'cut', kbd: `${mk()}+X`, disabled: !has, action: () => exec('cut') },
    { label: t('menu.copy'), icon: 'copy', kbd: `${mk()}+C`, disabled: !has, action: () => exec('copy') },
    { label: t('menu.paste'), icon: 'paste', kbd: `${mk()}+V`, disabled: !has, action: () => exec('paste') },
    { label: t('menu.selectAll'), kbd: `${mk()}+A`, disabled: !has, action: () => exec('selectAll') },
    'sep',
    { label: t('menu.find'), icon: 'search', kbd: `${mk()}+F`, disabled: !has, action: () => exec('find') },
    { label: t('menu.replace'), icon: 'replace', kbd: `${mk()}+H`, disabled: !has, action: () => exec('replace') },
    { label: t('menu.findNext'), kbd: 'F3', disabled: !has, action: () => exec('findNext') },
    { label: t('menu.findPrev'), kbd: '⇧+F3', disabled: !has, action: () => exec('findPrev') },
    { label: t('menu.gotoLine'), icon: 'goto', kbd: `${mk()}+G`, disabled: !has, action: () => exec('gotoLine') },
  ];
}

export function caseMenu(): MenuItem[] {
  return [
    { label: t('menu.upper'), icon: 'upper', kbd: `${mk()}+⇧+U`, action: () => exec('case', 'upper') },
    { label: t('menu.lower'), icon: 'lower', kbd: `${mk()}+⇧+L`, action: () => exec('case', 'lower') },
    { label: t('menu.sentence'), action: () => exec('case', 'sentence') },
    { label: t('menu.title'), action: () => exec('case', 'title') },
    { label: t('menu.toggle'), action: () => exec('case', 'toggle') },
    'sep',
    { label: t('menu.camel'), action: () => exec('case', 'camel') },
    { label: t('menu.snake'), action: () => exec('case', 'snake') },
    { label: t('menu.kebab'), action: () => exec('case', 'kebab') },
  ];
}

export function linesMenu(): MenuItem[] {
  return [
    { label: t('menu.sortAsc'), icon: 'sort', action: () => exec('lines', 'sortAsc') },
    { label: t('menu.sortDesc'), action: () => exec('lines', 'sortDesc') },
    { label: t('menu.sortNum'), action: () => exec('lines', 'sortNum') },
    'sep',
    { label: t('menu.uniq'), action: () => exec('lines', 'uniq') },
    { label: t('menu.removeEmpty'), action: () => exec('lines', 'removeEmpty') },
    { label: t('menu.trimTrailing'), action: () => exec('lines', 'trimTrailing') },
    { label: t('menu.trim'), action: () => exec('lines', 'trim') },
    'sep',
    { label: t('menu.reverse'), action: () => exec('lines', 'reverse') },
    { label: t('menu.shuffle'), icon: 'dice', action: () => exec('lines', 'shuffle') },
    { label: t('menu.join'), action: () => exec('lines', 'join') },
    { label: t('menu.duplicate'), kbd: `⇧+Alt+↓`, action: () => exec('duplicate') },
  ];
}

export function textMenu(): MenuItem[] {
  return [
    { label: t('menu.case'), icon: 'case', sub: caseMenu() },
    { label: t('menu.lines'), icon: 'lines', sub: linesMenu() },
    {
      label: t('menu.indent'), icon: 'indent', sub: [
        { label: t('menu.tabsToSpaces'), action: () => exec('tabsToSpaces') },
        { label: t('menu.spacesToTabs'), action: () => exec('spacesToTabs') },
      ],
    },
    { label: t('menu.comment'), icon: 'comment', kbd: `${mk()}+/`, action: () => exec('comment') },
    { label: t('menu.insertDate'), icon: 'clock', kbd: 'F5', action: () => exec('insertDate') },
  ];
}

export function viewMenu(): MenuItem[] {
  const textActive = activeDoc()?.kind === 'text';
  const toggle = (k: 'wrap' | 'lineNumbers' | 'showWhitespace') => () => { settings[k] = !settings[k]; persist(); };
  return [
    { label: t('menu.day'), icon: 'sun', checked: settings.theme === 'light', action: () => setTheme('light') },
    { label: t('menu.night'), icon: 'moon', checked: settings.theme === 'dark', action: () => setTheme('dark') },
    {
      label: t('menu.language'), icon: 'globe', sub: [
        { label: 'Deutsch', checked: settings.lang === 'de', action: () => setLang('de') },
        { label: 'English', checked: settings.lang === 'en', action: () => setLang('en') },
      ],
    },
    'sep',
    { label: t('menu.wrap'), icon: 'wrap', kbd: 'Alt+Z', checked: settings.wrap, disabled: !textActive, action: toggle('wrap') },
    { label: t('menu.lineNumbers'), icon: 'lines', checked: settings.lineNumbers, disabled: !textActive, action: toggle('lineNumbers') },
    { label: t('menu.whitespace'), icon: 'whitespace', checked: settings.showWhitespace, disabled: !textActive, action: toggle('showWhitespace') },
    'sep',
    { label: t('menu.zoomIn'), icon: 'zoomIn', kbd: `${mk()}++`, action: () => zoom(1) },
    { label: t('menu.zoomOut'), icon: 'zoomOut', kbd: `${mk()}+-`, action: () => zoom(-1) },
    { label: t('menu.zoomReset'), kbd: `${mk()}+0`, action: () => zoom(0) },
  ];
}

export function helpMenu(): MenuItem[] {
  return [
    { label: t('menu.helpTopics'), icon: 'help', kbd: 'F1', action: () => (dialogs.open = 'help') },
    { label: t('menu.shortcuts'), icon: 'keyboard', action: () => (dialogs.open = 'shortcuts') },
    { label: t('menu.history'), icon: 'history', action: () => (dialogs.open = 'history') },
    'sep',
    { label: t('menu.about'), icon: 'info', action: () => (dialogs.open = 'info') },
  ];
}

/** Global shortcuts that work everywhere (editors handle their own keys first). */
export function handleGlobalKey(e: KeyboardEvent) {
  const mod = e.metaKey || e.ctrlKey;
  const k = e.key.toLowerCase();
  if (e.key === 'F1') { e.preventDefault(); dialogs.open = 'help'; return; }
  if (e.key === 'Escape' && dialogs.open) { dialogs.open = null; return; }
  if (!mod) return;
  if (k === 'n' && !e.shiftKey) { e.preventDefault(); newDoc(activeDoc()?.kind ?? 'text'); }
  else if (k === 'o') { e.preventDefault(); openDialog(); }
  else if (k === 's') { e.preventDefault(); saveDoc(undefined, e.shiftKey); }
  else if (k === 'w') { e.preventDefault(); const d = activeDoc(); if (d) closeDoc(d.id); }
  else if (k === 'q') { e.preventDefault(); quit(); }
  else if (k === 'tab') { e.preventDefault(); cycleTab(e.shiftKey ? -1 : 1); }
  else if (k === '+' || k === '=') { e.preventDefault(); zoom(1); }
  else if (k === '-') { e.preventDefault(); zoom(-1); }
  else if (k === '0') { e.preventDefault(); zoom(0); }
}
