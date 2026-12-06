// SlaxxOFFICE – Word Editor texts
import { settings } from '../../lib/state.svelte';

const de = {
  placeholder: 'Hier schreiben …', alignMenu: 'Ausrichtung', styleMenu: 'Formatvorlage',
  styleNormal: 'Standard', h1: 'Überschrift 1', h2: 'Überschrift 2', h3: 'Überschrift 3', h4: 'Überschrift 4', quote: 'Zitat', code: 'Code',
  font: 'Schriftart', size: 'Schriftgröße', bold: 'Fett', italic: 'Kursiv', underline: 'Unterstrichen', strike: 'Durchgestrichen',
  sup: 'Hochgestellt', sub: 'Tiefgestellt', color: 'Schriftfarbe', highlight: 'Hervorheben', clear: 'Formatierung löschen',
  left: 'Linksbündig', center: 'Zentriert', right: 'Rechtsbündig', justify: 'Blocksatz', bullets: 'Aufzählung', numbers: 'Nummerierung',
  indent: 'Einzug vergrößern', outdent: 'Einzug verkleinern', lineHeight: 'Zeilenabstand', link: 'Link', image: 'Bild', table: 'Tabelle',
  hr: 'Trennlinie', pageBreak: 'Seitenumbruch', find: 'Suchen und Ersetzen', pdf: 'Als PDF exportieren', auto: 'Automatisch', none: 'Keine',
  custom: 'Eigene Farbe …', insertTable: 'Tabelle einfügen', rowAbove: 'Zeile oberhalb einfügen', rowBelow: 'Zeile unterhalb einfügen',
  colLeft: 'Spalte links einfügen', colRight: 'Spalte rechts einfügen', delRow: 'Zeile löschen', delCol: 'Spalte löschen', delTable: 'Tabelle löschen',
  merge: 'Zellen verbinden', split: 'Zelle teilen', headerRow: 'Kopfzeile an/aus', linkUrl: 'Adresse (URL)', linkTitle: 'Link einfügen',
  removeLink: 'Link entfernen', page: 'Seite', pages: 'Seiten', pageSetup: 'Seite einrichten', portrait: 'Hochformat', landscape: 'Querformat',
  margins: 'Ränder', mNormal: 'Normal (2,5 cm)', mNarrow: 'Schmal (1,27 cm)', mWide: 'Breit (3,5 cm)', header: 'Kopfzeile', footer: 'Fußzeile',
  pageNumbers: 'Seitenzahlen', headerPh: 'Kopfzeile (leer lassen für keine)', footerPh: 'Fußzeile', spell: 'Rechtschreibprüfung',
  spellOn: 'Rechtschreibung prüfen', autocorrect: 'AutoKorrektur', spellLang: 'Sprache der Rechtschreibprüfung', addWord: 'Zum Wörterbuch hinzufügen',
  ignore: 'Ignorieren', ignoreAll: 'Alle ignorieren', noSuggestions: '(keine Vorschläge)', downloading: 'Wörterbuch „{lang}“ wird geladen …',
  downloaded: 'Wörterbuch „{lang}“ installiert.', dlFailed: 'Wörterbuch „{lang}“ konnte nicht geladen werden: {err}', bundled: 'enthalten',
  download: 'wird geladen', spellWeb: 'Die Rechtschreibprüfung gibt es nur in der Desktop-App.', personal: 'Benutzerwörterbuch …',
  personalTitle: 'Benutzerwörterbuch', personalEmpty: 'Noch keine eigenen Wörter.', remove: 'Entfernen', words: 'Wörter', chars: 'Zeichen',
  format: 'Format', insert: 'Einfügen', tools: 'Extras', zoom: 'Zoom', replaceWith: 'Ersetzen durch', matchCase: 'Groß/klein',
  wholeWord: 'Ganzes Wort', regex: 'Regex', next: 'Weiter', prev: 'Zurück', replace: 'Ersetzen', replaceAll: 'Alle ersetzen',
  hits: '{n} Treffer', noHits: 'Keine Treffer', imageFilter: 'Bilder', caseMenu: 'Groß-/Kleinschreibung', openFailed: 'Dokument konnte nicht gelesen werden: {err}',
  wordCount: 'Wörter', a4: 'A4', a5: 'A5', letter: 'US Letter', legal: 'US Legal', paperSize: 'Papierformat', tableSize: '{c} × {r} Tabelle',
};

type Key = keyof typeof de;

const en: Record<Key, string> = {
  placeholder: 'Start writing …', alignMenu: 'Alignment', styleMenu: 'Paragraph style',
  styleNormal: 'Normal', h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', h4: 'Heading 4', quote: 'Quote', code: 'Code',
  font: 'Font', size: 'Font size', bold: 'Bold', italic: 'Italic', underline: 'Underline', strike: 'Strikethrough',
  sup: 'Superscript', sub: 'Subscript', color: 'Font colour', highlight: 'Highlight', clear: 'Clear formatting',
  left: 'Align left', center: 'Center', right: 'Align right', justify: 'Justify', bullets: 'Bullets', numbers: 'Numbering',
  indent: 'Increase indent', outdent: 'Decrease indent', lineHeight: 'Line spacing', link: 'Link', image: 'Picture', table: 'Table',
  hr: 'Horizontal line', pageBreak: 'Page break', find: 'Find and replace', pdf: 'Export as PDF', auto: 'Automatic', none: 'None',
  custom: 'Custom colour …', insertTable: 'Insert table', rowAbove: 'Insert row above', rowBelow: 'Insert row below',
  colLeft: 'Insert column left', colRight: 'Insert column right', delRow: 'Delete row', delCol: 'Delete column', delTable: 'Delete table',
  merge: 'Merge cells', split: 'Split cell', headerRow: 'Toggle header row', linkUrl: 'Address (URL)', linkTitle: 'Insert link',
  removeLink: 'Remove link', page: 'Page', pages: 'Pages', pageSetup: 'Page setup', portrait: 'Portrait', landscape: 'Landscape',
  margins: 'Margins', mNormal: 'Normal (2.5 cm)', mNarrow: 'Narrow (1.27 cm)', mWide: 'Wide (3.5 cm)', header: 'Header', footer: 'Footer',
  pageNumbers: 'Page numbers', headerPh: 'Header (leave empty for none)', footerPh: 'Footer', spell: 'Spell check',
  spellOn: 'Check spelling', autocorrect: 'AutoCorrect', spellLang: 'Spell check language', addWord: 'Add to dictionary',
  ignore: 'Ignore', ignoreAll: 'Ignore all', noSuggestions: '(no suggestions)', downloading: 'Downloading dictionary “{lang}” …',
  downloaded: 'Dictionary “{lang}” installed.', dlFailed: 'Could not download dictionary “{lang}”: {err}', bundled: 'included',
  download: 'download', spellWeb: 'Spell checking is only available in the desktop app.', personal: 'Personal dictionary …',
  personalTitle: 'Personal dictionary', personalEmpty: 'No words yet.', remove: 'Remove', words: 'words', chars: 'characters',
  format: 'Format', insert: 'Insert', tools: 'Tools', zoom: 'Zoom', replaceWith: 'Replace with', matchCase: 'Match case',
  wholeWord: 'Whole word', regex: 'Regex', next: 'Next', prev: 'Previous', replace: 'Replace', replaceAll: 'Replace all',
  hits: '{n} matches', noHits: 'No matches', imageFilter: 'Pictures', caseMenu: 'Change case', openFailed: 'Could not read the document: {err}',
  wordCount: 'Words', a4: 'A4', a5: 'A5', letter: 'US Letter', legal: 'US Legal', paperSize: 'Paper size', tableSize: '{c} × {r} table',
};

export function wt(key: Key, params?: Record<string, string | number>): string {
  let s = (settings.lang === 'de' ? de : en)[key] ?? de[key];
  if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll('{' + k + '}', String(v));
  return s;
}
