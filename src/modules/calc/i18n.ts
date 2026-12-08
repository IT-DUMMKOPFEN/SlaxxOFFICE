// SlaxxOFFICE – Kalkulator texts
import { settings } from '../../lib/state.svelte';

const de = {
  sheet: 'Tabelle', addSheet: 'Neues Blatt', rename: 'Umbenennen …', deleteSheet: 'Blatt löschen', moveLeft: 'Nach links', moveRight: 'Nach rechts',
  renameTitle: 'Blatt umbenennen', sheetName: 'Name des Blatts', deleteSheetQ: 'Blatt „{name}“ wirklich löschen?', delete: 'Löschen',
  bold: 'Fett', italic: 'Kursiv', underline: 'Unterstrichen', strike: 'Durchgestrichen', color: 'Schriftfarbe', fill: 'Füllfarbe',
  left: 'Links', center: 'Zentriert', right: 'Rechts', wrap: 'Zeilenumbruch', format: 'Zahlenformat', decMore: 'Mehr Nachkommastellen',
  decLess: 'Weniger Nachkommastellen', percent: 'Prozent', currency: 'Währung', border: 'Rahmen', insRowAbove: 'Zeile oberhalb einfügen',
  insRowBelow: 'Zeile unterhalb einfügen', insColLeft: 'Spalte links einfügen', insColRight: 'Spalte rechts einfügen', delRow: 'Zeile(n) löschen',
  delCol: 'Spalte(n) löschen', rows: 'Zeilen', cols: 'Spalten', sortAsc: 'Aufsteigend sortieren', sortDesc: 'Absteigend sortieren', filter: 'Filter',
  filterOff: 'Filter entfernen', filterAll: '(Alle)', filterEmpty: '(Leer)', apply: 'Anwenden', chart: 'Diagramm', insertChart: 'Diagramm einfügen',
  bar: 'Balken', column: 'Säulen', line: 'Linie', pie: 'Torte', area: 'Fläche', chartTitle: 'Diagrammtitel', deleteChart: 'Diagramm löschen',
  chartType: 'Diagrammtyp', seriesRows: 'Reihen in Zeilen', autosum: 'AutoSumme', functions: 'Funktion einfügen', sum: 'Summe', average: 'Mittelwert',
  count: 'Anzahl', min: 'Minimum', max: 'Maximum', fillDown: 'Nach unten ausfüllen', fillRight: 'Nach rechts ausfüllen', clear: 'Inhalt löschen',
  clearFormat: 'Formatierung löschen', freeze: 'Fenster fixieren', unfreeze: 'Fixierung aufheben', selectData: 'Bitte zuerst Daten markieren.',
  csvSep: 'Trennzeichen', fontSize: 'Schriftgröße', zoom: 'Zoom', copyDown: 'Kopieren', valign: 'Vertikal', autofit: 'Optimale Spaltenbreite',
  findTitle: 'Suchen', notFound: '„{q}“ nicht gefunden.', replaceTitle: 'Ersetzen', replaceWith: 'Ersetzen durch', replaced: '{n} Zelle(n) ersetzt.', insertFn: 'Funktion', search: 'Suchen …',
};
type Key = keyof typeof de;
const en: Record<Key, string> = {
  sheet: 'Sheet', addSheet: 'New sheet', rename: 'Rename …', deleteSheet: 'Delete sheet', moveLeft: 'Move left', moveRight: 'Move right',
  renameTitle: 'Rename sheet', sheetName: 'Sheet name', deleteSheetQ: 'Really delete sheet “{name}”?', delete: 'Delete',
  bold: 'Bold', italic: 'Italic', underline: 'Underline', strike: 'Strikethrough', color: 'Font colour', fill: 'Fill colour',
  left: 'Left', center: 'Center', right: 'Right', wrap: 'Wrap text', format: 'Number format', decMore: 'Increase decimals',
  decLess: 'Decrease decimals', percent: 'Percent', currency: 'Currency', border: 'Borders', insRowAbove: 'Insert row above',
  insRowBelow: 'Insert row below', insColLeft: 'Insert column left', insColRight: 'Insert column right', delRow: 'Delete row(s)',
  delCol: 'Delete column(s)', rows: 'Rows', cols: 'Columns', sortAsc: 'Sort ascending', sortDesc: 'Sort descending', filter: 'Filter',
  filterOff: 'Remove filter', filterAll: '(All)', filterEmpty: '(Blank)', apply: 'Apply', chart: 'Chart', insertChart: 'Insert chart',
  bar: 'Bar', column: 'Column', line: 'Line', pie: 'Pie', area: 'Area', chartTitle: 'Chart title', deleteChart: 'Delete chart',
  chartType: 'Chart type', seriesRows: 'Series in rows', autosum: 'AutoSum', functions: 'Insert function', sum: 'Sum', average: 'Average',
  count: 'Count', min: 'Minimum', max: 'Maximum', fillDown: 'Fill down', fillRight: 'Fill right', clear: 'Clear contents',
  clearFormat: 'Clear formatting', freeze: 'Freeze panes', unfreeze: 'Unfreeze panes', selectData: 'Please select data first.',
  csvSep: 'Separator', fontSize: 'Font size', zoom: 'Zoom', copyDown: 'Copy', valign: 'Vertical', autofit: 'Autofit column width',
  findTitle: 'Find', notFound: '“{q}” not found.', replaceTitle: 'Replace', replaceWith: 'Replace with', replaced: '{n} cell(s) replaced.', insertFn: 'Function', search: 'Search …',
};

export function ct(k: Key, p?: Record<string, string | number>): string {
  let s = (settings.lang === 'de' ? de : en)[k] ?? de[k];
  if (p) for (const [a, b] of Object.entries(p)) s = s.replaceAll('{' + a + '}', String(b));
  return s;
}
