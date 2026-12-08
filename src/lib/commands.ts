// SlaxxOFFICE – menus and global shortcuts
import { t, mk } from './i18n';
import { settings, persist, dialogs } from './state.svelte';
import { docs, newDoc, openDialog, openPath, saveDoc, closeDoc, activeDoc, activeApi, cycleTab, askUser, ask } from './docs.svelte';
import { quitApp, baseName } from './platform';
import type { MenuItem } from './menu';
import { wt } from '../modules/word/i18n';
import { SPELL_LANGS } from './spell';
import { ct } from '../modules/calc/i18n';
import { pt } from '../modules/present/i18n';

/** Run a command on the active document (menus). Afterwards the keyboard goes back to the
 *  document, unless the command opened a dialog or moved the focus itself. */
export function exec(cmd: string, arg?: unknown) {
  const r = activeApi()?.exec(cmd, arg);
  setTimeout(() => {
    const a = document.activeElement as HTMLElement | null;
    if (ask.open || dialogs.open) return;
    if (!a || a === document.body || a.closest('.menubar, .menu-list, .dd')) activeApi()?.focus();
  }, 0);
  return r;
}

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
  const kind = activeDoc()?.kind;
  const pct = (v: number) => (d === 0 ? 100 : Math.max(50, Math.min(200, Math.round(v / 10) * 10 + d * 10)));
  if (kind === 'word') settings.wordZoom = pct(settings.wordZoom);
  else if (kind === 'calc') settings.calcZoom = pct(settings.calcZoom);
  else if (kind === 'present') return; // the slide always fits the window
  else settings.fontSize = d === 0 ? 14 : Math.max(8, Math.min(40, settings.fontSize + d));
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
    { label: t('menu.exportPdf'), icon: 'pdf', disabled: !doc || doc.kind === 'text', action: () => exec('pdf') },
    'sep',
    { label: t('menu.close'), icon: 'x', kbd: `${mk()}+W`, disabled: !doc, action: () => doc && closeDoc(doc.id) },
    { label: t('menu.quit'), icon: 'quit', kbd: `${mk()}+Q`, action: quit },
  ];
}

export function editMenu(): MenuItem[] {
  const kind = activeDoc()?.kind;
  const has = !!kind;
  const items: MenuItem[] = [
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
  // only what the active module can do
  if (kind === 'present') return items.slice(0, 7);
  if (kind === 'word' || kind === 'calc') return items.slice(0, -1);
  return items;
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
  const kind = activeDoc()?.kind;
  const toggle = (k: 'wrap' | 'lineNumbers' | 'showWhitespace') => () => { settings[k] = !settings[k]; persist(); };
  const items: MenuItem[] = [
    { label: t('menu.day'), icon: 'sun', checked: settings.theme === 'light', action: () => setTheme('light') },
    { label: t('menu.night'), icon: 'moon', checked: settings.theme === 'dark', action: () => setTheme('dark') },
    {
      label: t('menu.language'), icon: 'globe', sub: [
        { label: 'Deutsch', checked: settings.lang === 'de', action: () => setLang('de') },
        { label: 'English', checked: settings.lang === 'en', action: () => setLang('en') },
      ],
    },
  ];
  if (kind === 'text') items.push(
    'sep',
    { label: t('menu.wrap'), icon: 'wrap', kbd: 'Alt+Z', checked: settings.wrap, action: toggle('wrap') },
    { label: t('menu.lineNumbers'), icon: 'lines', checked: settings.lineNumbers, action: toggle('lineNumbers') },
    { label: t('menu.whitespace'), icon: 'whitespace', checked: settings.showWhitespace, action: toggle('showWhitespace') },
  );
  // the presenter slide always fits the window – no zoom there
  if (kind !== 'present') items.push(
    'sep',
    { label: t('menu.zoomIn'), icon: 'zoomIn', kbd: `${mk()}++`, action: () => zoom(1) },
    { label: t('menu.zoomOut'), icon: 'zoomOut', kbd: `${mk()}+-`, action: () => zoom(-1) },
    { label: t('menu.zoomReset'), kbd: `${mk()}+0`, action: () => zoom(0) },
  );
  return items;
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
  if (ask.open) {
    // question/input dialog: Esc cancels, other shortcuts wait until it is closed
    if (e.key === 'Escape') { e.preventDefault(); ask.resolve?.(ask.buttons.find((b) => b.id === 'cancel')?.id ?? ask.buttons[0]?.id ?? 'cancel'); }
    return;
  }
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

// ------------------------------------------------------------------ Word Editor menus
export function wordInsertMenu(): MenuItem[] {
  return [
    { label: wt('image') + ' …', icon: 'image', action: () => exec('image') },
    { label: wt('table'), icon: 'table', action: () => exec('table') },
    { label: wt('link') + ' …', icon: 'link', kbd: `${mk()}+K`, action: () => exec('link') },
    { label: wt('hr'), icon: 'hr', action: () => exec('hr') },
    { label: wt('pageBreak'), icon: 'pageBreak', kbd: `${mk()}+Enter`, action: () => exec('pageBreak') },
    'sep',
    { label: t('menu.insertDate'), icon: 'clock', action: () => exec('insertDate') },
  ];
}

export function wordFormatMenu(): MenuItem[] {
  return [
    { label: wt('bold'), icon: 'bold', kbd: `${mk()}+B`, action: () => exec('bold') },
    { label: wt('italic'), icon: 'italic', kbd: `${mk()}+I`, action: () => exec('italic') },
    { label: wt('underline'), icon: 'underline', kbd: `${mk()}+U`, action: () => exec('underline') },
    { label: wt('strike'), icon: 'strike', action: () => exec('strike') },
    { label: wt('sup'), icon: 'sup', action: () => exec('sup') },
    { label: wt('sub'), icon: 'sub', action: () => exec('sub') },
    {
      label: wt('caseMenu'), icon: 'case', sub: [
        { label: t('menu.upper'), action: () => exec('case', 'upper') },
        { label: t('menu.lower'), action: () => exec('case', 'lower') },
        { label: t('menu.sentence'), action: () => exec('case', 'sentence') },
        { label: t('menu.title'), action: () => exec('case', 'title') },
        { label: t('menu.toggle'), action: () => exec('case', 'toggle') },
      ],
    },
    { label: wt('clear'), icon: 'eraser', action: () => exec('clear') },
    'sep',
    {
      label: wt('styleMenu'), icon: 'text', sub: [
        { label: wt('styleNormal'), kbd: `${mk()}+Alt+0`, action: () => exec('style', 'p') },
        { label: wt('h1'), kbd: `${mk()}+Alt+1`, action: () => exec('style', 'h1') },
        { label: wt('h2'), kbd: `${mk()}+Alt+2`, action: () => exec('style', 'h2') },
        { label: wt('h3'), kbd: `${mk()}+Alt+3`, action: () => exec('style', 'h3') },
        { label: wt('h4'), action: () => exec('style', 'h4') },
        { label: wt('quote'), icon: 'quote', action: () => exec('style', 'quote') },
        { label: wt('code'), icon: 'code', action: () => exec('style', 'code') },
      ],
    },
    {
      label: wt('alignMenu'), icon: 'alignLeft', sub: [
        { label: wt('left'), icon: 'alignLeft', kbd: `${mk()}+⇧+L`, action: () => exec('align', 'left') },
        { label: wt('center'), icon: 'alignCenter', kbd: `${mk()}+⇧+E`, action: () => exec('align', 'center') },
        { label: wt('right'), icon: 'alignRight', kbd: `${mk()}+⇧+R`, action: () => exec('align', 'right') },
        { label: wt('justify'), icon: 'alignJustify', kbd: `${mk()}+⇧+J`, action: () => exec('align', 'justify') },
      ],
    },
    { label: wt('bullets'), icon: 'listBullet', kbd: `${mk()}+⇧+8`, action: () => exec('bullets') },
    { label: wt('numbers'), icon: 'listOrdered', kbd: `${mk()}+⇧+7`, action: () => exec('numbers') },
    { label: wt('indent'), icon: 'indent', kbd: 'Tab', action: () => exec('indent') },
    { label: wt('outdent'), icon: 'outdent', kbd: '⇧+Tab', action: () => exec('outdent') },
    {
      label: wt('lineHeight'), icon: 'lineHeight', sub: ['1', '1.15', '1.5', '2', '2.5', '3'].map((v) => ({
        label: settings.lang === 'de' ? v.replace('.', ',') : v, action: () => exec('lineHeight', v === '1.15' ? null : v),
      })),
    },
    'sep',
    {
      label: wt('pageSetup'), icon: 'page', sub: [
        { label: 'A4', action: () => exec('pageSize', 'A4') },
        { label: 'A5', action: () => exec('pageSize', 'A5') },
        { label: 'US Letter', action: () => exec('pageSize', 'Letter') },
        { label: 'US Legal', action: () => exec('pageSize', 'Legal') },
        'sep',
        { label: wt('portrait'), action: () => exec('landscape', false) },
        { label: wt('landscape'), action: () => exec('landscape', true) },
        'sep',
        { label: wt('mNormal'), action: () => exec('margins', 25) },
        { label: wt('mNarrow'), action: () => exec('margins', 13) },
        { label: wt('mWide'), action: () => exec('margins', 35) },
        'sep',
        { label: wt('pageNumbers'), action: () => exec('pageNumbers') },
      ],
    },
  ];
}

export function wordToolsMenu(): MenuItem[] {
  const langs = [...SPELL_LANGS].sort((a, b) => a[settings.lang].localeCompare(b[settings.lang], settings.lang));
  return [
    { label: wt('spellOn'), icon: 'spell', checked: settings.spellCheck, action: () => exec('spellToggle') },
    { label: wt('spellLang'), icon: 'globe', sub: langs.map((l) => ({ label: `${l[settings.lang]}`, hint: l.native, checked: settings.spellLang === l.code, action: () => exec('spellLang', l.code) })) },
    { label: wt('personal'), icon: 'lines', action: () => exec('personal') },
    'sep',
    { label: wt('autocorrect'), icon: 'check', checked: settings.autoCorrect, action: () => exec('autocorrect') },
    'sep',
    { label: wt('find') + ' …', icon: 'search', kbd: `${mk()}+F`, action: () => exec('find') },
    { label: wt('pdf') + ' …', icon: 'pdf', action: () => exec('pdf') },
  ];
}

// ------------------------------------------------------------------ Kalkulator menus
export function calcInsertMenu(): MenuItem[] {
  return [
    { label: ct('insRowAbove'), action: () => exec('rowcol', 'rowAbove') },
    { label: ct('insRowBelow'), action: () => exec('rowcol', 'rowBelow') },
    { label: ct('insColLeft'), action: () => exec('rowcol', 'colLeft') },
    { label: ct('insColRight'), action: () => exec('rowcol', 'colRight') },
    'sep',
    { label: ct('delRow'), action: () => exec('rowcol', 'delRow') },
    { label: ct('delCol'), action: () => exec('rowcol', 'delCol') },
    'sep',
    { label: ct('addSheet'), icon: 'plus', action: () => exec('newSheet') },
    {
      label: ct('insertChart'), icon: 'present', sub: (['column', 'bar', 'line', 'area', 'pie'] as const).map((ty) => ({ label: ct(ty), action: () => exec('chart', ty) })),
    },
    {
      label: ct('autosum'), sub: [
        { label: ct('sum'), kbd: 'Σ', action: () => exec('autosum', 'SUM') },
        { label: ct('average'), action: () => exec('autosum', 'AVERAGE') },
        { label: ct('count'), action: () => exec('autosum', 'COUNT') },
        { label: ct('min'), action: () => exec('autosum', 'MIN') },
        { label: ct('max'), action: () => exec('autosum', 'MAX') },
      ],
    },
  ];
}

export function calcDataMenu(): MenuItem[] {
  return [
    { label: ct('sortAsc'), icon: 'sort', action: () => exec('sort', true) },
    { label: ct('sortDesc'), action: () => exec('sort', false) },
    { label: ct('filter') + ' / ' + ct('filterOff'), action: () => exec('filter') },
    'sep',
    { label: ct('fillDown'), kbd: `${mk()}+D`, action: () => exec('fillDown') },
    { label: ct('fillRight'), kbd: `${mk()}+R`, action: () => exec('fillRight') },
    'sep',
    { label: 'CSV …', action: () => exec('csv') },
    { label: t('menu.exportPdf'), icon: 'pdf', action: () => exec('pdf') },
  ];
}

// ------------------------------------------------------------------ Presenter menus
export function presentInsertMenu(): MenuItem[] {
  return [
    { label: pt('textbox'), icon: 'text', action: () => exec('textbox') },
    { label: pt('image') + ' …', icon: 'image', action: () => exec('image') },
    {
      label: pt('shape'), icon: 'present', sub: (['rect', 'roundRect', 'ellipse', 'triangle', 'diamond', 'arrow', 'star', 'line'] as const).map((s) => ({ label: pt(s), action: () => exec('shape', s) })),
    },
  ];
}
export function presentSlideMenu(): MenuItem[] {
  return [
    {
      label: pt('newSlide'), icon: 'plus', sub: ([['title', 'lTitle'], ['titleContent', 'lTitleContent'], ['twoContent', 'lTwo'], ['section', 'lSection'], ['titleOnly', 'lTitleOnly'], ['blank', 'lBlank']] as const)
        .map(([l, k]) => ({ label: pt(k), action: () => exec('newSlide', l) })),
    },
    { label: pt('duplicate'), icon: 'copy', action: () => exec('duplicateSlide') },
    { label: pt('deleteSlide'), icon: 'x', action: () => exec('deleteSlide') },
    'sep',
    {
      label: pt('transition'), sub: ([['none', 'tNone'], ['fade', 'tFade'], ['push', 'tPush'], ['wipe', 'tWipe'], ['zoom', 'tZoom']] as const).map(([v, k]) => ({ label: pt(k), action: () => exec('transition', v) })),
    },
    { label: pt('ratio'), sub: [{ label: '16:9', action: () => exec('ratio', '16:9') }, { label: '4:3', action: () => exec('ratio', '4:3') }] },
    'sep',
    { label: pt('fromStart'), kbd: 'F5', action: () => exec('present', 0) },
    { label: t('menu.exportPdf'), icon: 'pdf', action: () => exec('pdf') },
  ];
}
