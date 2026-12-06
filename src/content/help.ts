// SlaxxOFFICE – help texts (German / English). Simple HTML.
export const HELP: { id: string; icon: string; de: [string, string]; en: [string, string] }[] = [
  {
    id: 'start', icon: 'home',
    de: ['Erste Schritte', `
<p>SlaxxOFFICE vereint vier Programme in einem Fenster. Links in der Leiste wechselst du zwischen <b>Start</b>, <b>Text Editor</b>, <b>Word Editor</b>, <b>Kalkulator</b> und <b>Presenter</b>. Jedes geöffnete Dokument bekommt oben einen eigenen Reiter – auch gemischt.</p>
<ul>
<li><b>Neu:</b> Auf der Startseite eine Karte anklicken oder <kbd>Strg/⌘+N</kbd>.</li>
<li><b>Öffnen:</b> <kbd>Strg/⌘+O</kbd> oder Dateien einfach ins Fenster ziehen. SlaxxOFFICE erkennt am Dateityp, welches Modul passt.</li>
<li><b>Speichern:</b> <kbd>Strg/⌘+S</kbd>, <b>Speichern unter</b> mit <kbd>⇧+Strg/⌘+S</kbd>.</li>
<li><b>Reiter wechseln:</b> <kbd>Strg+Tab</kbd>, schließen mit <kbd>Strg/⌘+W</kbd> oder dem ✕.</li>
<li><b>Tag-/Nachtmodus</b> und <b>Sprache</b> (Deutsch/English) schaltest du oben rechts um.</li>
</ul>
<p>Geänderte Dokumente erkennst du am Punkt ● im Reiter. Beim Schließen fragt SlaxxOFFICE nach, ob gespeichert werden soll.</p>`],
    en: ['Getting started', `
<p>SlaxxOFFICE combines four programs in one window. Use the bar on the left to switch between <b>Start</b>, <b>Text Editor</b>, <b>Word Editor</b>, <b>Calculator</b> and <b>Presenter</b>. Every open document gets its own tab at the top – mixed types are fine.</p>
<ul>
<li><b>New:</b> click a card on the start page or press <kbd>Ctrl/⌘+N</kbd>.</li>
<li><b>Open:</b> <kbd>Ctrl/⌘+O</kbd> or just drag files into the window. SlaxxOFFICE picks the right module from the file type.</li>
<li><b>Save:</b> <kbd>Ctrl/⌘+S</kbd>, <b>Save as</b> with <kbd>⇧+Ctrl/⌘+S</kbd>.</li>
<li><b>Switch tabs:</b> <kbd>Ctrl+Tab</kbd>, close with <kbd>Ctrl/⌘+W</kbd> or the ✕.</li>
<li><b>Day/night mode</b> and <b>language</b> (Deutsch/English) are in the top right corner.</li>
</ul>
<p>Modified documents show a dot ● in their tab. When closing, SlaxxOFFICE asks whether to save.</p>`],
  },
  {
    id: 'text', icon: 'text',
    de: ['Text Editor', `
<p>Der Text Editor bearbeitet <b>reinen Text</b> ohne Formatierung: Notizen, README-Dateien, Konfigurationen und Quellcode.</p>
<h4>Groß- und Kleinschreibung</h4>
<p>Text markieren (ohne Markierung gilt es für das ganze Dokument) und in der Werkzeugleiste <b>AB</b>, <b>ab</b> oder <b>Ab</b> wählen. Im Menü <b>Text → Groß-/Kleinschreibung</b> gibt es außerdem <i>Satzanfang groß</i>, <i>uMKEHREN</i>, <i>camelCase</i>, <i>snake_case</i> und <i>kebab-case</i>.</p>
<h4>Zeilen</h4>
<p>Sortieren (A→Z, Z→A, numerisch), doppelte oder leere Zeilen entfernen, Leerzeichen am Zeilenende löschen, umkehren, mischen, verbinden und duplizieren.</p>
<h4>Suchen und Ersetzen</h4>
<p><kbd>Strg/⌘+F</kbd> öffnet die Suche, <kbd>Strg/⌘+H</kbd> springt direkt ins Ersetzen-Feld. Optionen: Groß/klein beachten, ganzes Wort, <b>reguläre Ausdrücke</b> (mit <code>$1</code> im Ersetzen-Feld für Gruppen). <kbd>F3</kbd> sucht weiter, <kbd>Strg/⌘+G</kbd> springt zu einer Zeile.</p>
<h4>Syntax-Hervorhebung</h4>
<p>Die Sprache wird am Dateinamen erkannt und kann rechts in der Werkzeugleiste geändert werden. Unterstützt werden über 60 Sprachen – von HTML, JavaScript, Python, C/C++, Rust und SQL bis zu Pascal, COBOL und Fortran.</p>
<p><b>C64-Assembler:</b> ACME, KickAssembler, ca65, 64tass und DASM mit allen offiziellen und illegalen 6510-Opcodes, sowie <b>C64 BASIC V2</b> (inklusive Steuercodes wie <code>{clr}</code>). Bei .asm/.a/.s erkennt SlaxxOFFICE den Assembler am Inhalt.</p>
<h4>Weitere Funktionen</h4>
<ul>
<li>Mehrere Cursor: <kbd>Alt</kbd> + Klicken, Rechteck-Auswahl mit <kbd>Alt</kbd> + Ziehen.</li>
<li>Kommentar an/aus: <kbd>Strg/⌘+/</kbd> · Datum einfügen: <kbd>F5</kbd> · Zeilenumbruch: <kbd>Alt+Z</kbd></li>
<li>Unten in der Statusleiste: Zeile/Spalte, Wörter, Zeichen, Tab-Breite, <b>Zeichenkodierung</b> (UTF-8, Windows-1252, ISO-8859-1/-15, UTF-16, Mac Roman, DOS) und <b>Zeilenende</b> (LF, CRLF, CR).</li>
<li>Bei unveränderten Dateien liest ein Wechsel der Kodierung die Datei neu ein – praktisch, wenn Umlaute falsch angezeigt werden.</li>
</ul>`],
    en: ['Text Editor', `
<p>The Text Editor edits <b>plain text</b> without formatting: notes, README files, configs and source code.</p>
<h4>Upper and lower case</h4>
<p>Select text (without a selection the whole document is used) and click <b>AB</b>, <b>ab</b> or <b>Ab</b> in the toolbar. <b>Text → Change case</b> also offers <i>Sentence case</i>, <i>tOGGLE cASE</i>, <i>camelCase</i>, <i>snake_case</i> and <i>kebab-case</i>.</p>
<h4>Lines</h4>
<p>Sort (A→Z, Z→A, numeric), remove duplicate or empty lines, trim trailing whitespace, reverse, shuffle, join and duplicate.</p>
<h4>Find and replace</h4>
<p><kbd>Ctrl/⌘+F</kbd> opens search, <kbd>Ctrl/⌘+H</kbd> jumps straight to the replace field. Options: match case, whole word, <b>regular expressions</b> (use <code>$1</code> in the replacement for groups). <kbd>F3</kbd> finds next, <kbd>Ctrl/⌘+G</kbd> goes to a line.</p>
<h4>Syntax highlighting</h4>
<p>The language is detected from the file name and can be changed on the right of the toolbar. More than 60 languages are supported – from HTML, JavaScript, Python, C/C++, Rust and SQL to Pascal, COBOL and Fortran.</p>
<p><b>C64 assemblers:</b> ACME, KickAssembler, ca65, 64tass and DASM with all official and illegal 6510 opcodes, plus <b>C64 BASIC V2</b> (including control codes like <code>{clr}</code>). For .asm/.a/.s SlaxxOFFICE detects the assembler from the content.</p>
<h4>More</h4>
<ul>
<li>Multiple cursors: <kbd>Alt</kbd> + click, rectangular selection with <kbd>Alt</kbd> + drag.</li>
<li>Toggle comment: <kbd>Ctrl/⌘+/</kbd> · insert date: <kbd>F5</kbd> · word wrap: <kbd>Alt+Z</kbd></li>
<li>Status bar: line/column, words, characters, tab width, <b>encoding</b> (UTF-8, Windows-1252, ISO-8859-1/-15, UTF-16, Mac Roman, DOS) and <b>line endings</b> (LF, CRLF, CR).</li>
<li>For unmodified files, changing the encoding re-reads the file – handy when umlauts look wrong.</li>
</ul>`],
  },
  {
    id: 'word', icon: 'word',
    de: ['Word Editor', `
<p>Der Word Editor ist für <b>formatierte Dokumente</b>: Briefe, Berichte, Bewerbungen. Er öffnet und speichert <b>.docx</b> (Microsoft Word) und <b>.odt</b> (OpenOffice/LibreOffice) und exportiert als <b>PDF</b>, HTML oder reinen Text.</p>
<h4>Formatieren</h4>
<ul>
<li>Formatvorlage (Standard, Überschrift 1–4, Zitat, Code), Schriftart und -größe, <b>A+</b>/<b>A−</b> für größer/kleiner.</li>
<li><b>Fett</b> <kbd>Strg/⌘+B</kbd>, <i>Kursiv</i> <kbd>Strg/⌘+I</kbd>, Unterstrichen <kbd>Strg/⌘+U</kbd>, Durchgestrichen, Hoch- und Tiefgestellt, Schriftfarbe, Hervorheben, Formatierung löschen.</li>
<li>Ausrichtung links, zentriert, rechts, Blocksatz, Zeilenabstand, Einzug, Aufzählungen und Nummerierungen (mit <kbd>Tab</kbd> verschachteln).</li>
<li>Groß-/Kleinschreibung umwandeln über <b>Format → Groß-/Kleinschreibung</b>.</li>
</ul>
<h4>Einfügen</h4>
<p>Bilder (auch per Einfügen oder Ziehen, Größe mit den Ecken ändern), Tabellen über das Raster (Zeilen/Spalten einfügen, löschen, Zellen verbinden per Rechtsklick), Links <kbd>Strg/⌘+K</kbd>, Trennlinie und Seitenumbruch <kbd>Strg/⌘+Enter</kbd>.</p>
<h4>Seite</h4>
<p>Über das Seiten-Symbol: Papierformat (A4, A5, US Letter, US Legal), Hoch-/Querformat, Ränder und Seitenzahlen. <b>Kopf- und Fußzeile</b> schreibst du direkt oben und unten auf das Blatt. Die gestrichelten Linien zeigen ungefähr, wo eine neue Seite beginnt.</p>
<h4>Rechtschreibprüfung</h4>
<p>Falsch geschriebene Wörter werden rot unterkringelt. <b>Rechtsklick</b> zeigt Vorschläge, „Alle ignorieren“ und „Zum Wörterbuch hinzufügen“. Rechts in der Werkzeugleiste wählst du die Sprache – beim Öffnen erkennt SlaxxOFFICE die Sprache des Dokuments automatisch.</p>
<p>Deutsch (Deutschland, Österreich, Schweiz) und Englisch (USA, Großbritannien) sind eingebaut und funktionieren offline. <b>Über 40 weitere europäische Sprachen</b> (mit ⤓ markiert) werden beim ersten Auswählen einmalig aus dem Internet geladen. Eigene Wörter verwaltest du unter <b>Extras → Benutzerwörterbuch</b>.</p>
<h4>AutoKorrektur</h4>
<p>Während du tippst: Satzanfang groß, ZWei GRoßbuchstaben, typische Tippfehler („udn“ → „und“, „teh“ → „the“), typografische Anführungszeichen („…“ bzw. “…”), (c) → ©, ... → …, -> → →, Bindestrich zwischen Wörtern → Gedankenstrich. Eine Korrektur machst du direkt danach mit <kbd>Rücktaste</kbd> rückgängig. Abschalten unter <b>Extras</b> oder unten in der Statusleiste.</p>
<h4>Suchen und Ersetzen</h4>
<p><kbd>Strg/⌘+F</kbd> öffnet die Suchleiste mit Ersetzen, Groß/klein, ganzem Wort und regulären Ausdrücken. <kbd>Enter</kbd> springt weiter, <kbd>⇧+Enter</kbd> zurück.</p>
<h4>Gut zu wissen</h4>
<p>SlaxxOFFICE konzentriert sich auf die Basics. Sehr komplexe Layouts (Textfelder, Spalten, Fußnoten, Änderungsverfolgung, Inhaltsverzeichnisse) werden vereinfacht übernommen. Die alten Binärformate .doc lassen sich nicht öffnen – in Word oder LibreOffice als .docx speichern.</p>`],
    en: ['Word Editor', `
<p>The Word Editor is for <b>formatted documents</b>: letters, reports, applications. It opens and saves <b>.docx</b> (Microsoft Word) and <b>.odt</b> (OpenOffice/LibreOffice) and exports to <b>PDF</b>, HTML or plain text.</p>
<h4>Formatting</h4>
<ul>
<li>Paragraph style (Normal, Heading 1–4, Quote, Code), font and size, <b>A+</b>/<b>A−</b> to grow/shrink.</li>
<li><b>Bold</b> <kbd>Ctrl/⌘+B</kbd>, <i>Italic</i> <kbd>Ctrl/⌘+I</kbd>, Underline <kbd>Ctrl/⌘+U</kbd>, strikethrough, super-/subscript, font colour, highlight, clear formatting.</li>
<li>Align left, center, right, justify, line spacing, indentation, bullets and numbering (nest with <kbd>Tab</kbd>).</li>
<li>Change case via <b>Format → Change case</b>.</li>
</ul>
<h4>Insert</h4>
<p>Pictures (also by pasting or dragging, resize with the corners), tables via the grid (insert/delete rows and columns, merge cells with a right click), links <kbd>Ctrl/⌘+K</kbd>, horizontal line and page break <kbd>Ctrl/⌘+Enter</kbd>.</p>
<h4>Page</h4>
<p>Use the page icon for paper size (A4, A5, US Letter, US Legal), portrait/landscape, margins and page numbers. Type the <b>header and footer</b> directly at the top and bottom of the sheet. Dashed lines show roughly where a new page starts.</p>
<h4>Spell checking</h4>
<p>Misspelled words get a red squiggle. <b>Right-click</b> shows suggestions, “Ignore all” and “Add to dictionary”. Choose the language on the right of the toolbar – when opening a file SlaxxOFFICE detects the document language automatically.</p>
<p>German (Germany, Austria, Switzerland) and English (US, UK) are built in and work offline. <b>More than 40 other European languages</b> (marked ⤓) are downloaded once when you first select them. Manage your own words under <b>Tools → Personal dictionary</b>.</p>
<h4>AutoCorrect</h4>
<p>While typing: capital letter at sentence start, TWo INitial CApitals, common typos (“teh” → “the”), typographic quotes (“…” or „…“), (c) → ©, ... → …, -> → →, hyphen between words → en dash. Undo a correction right away with <kbd>Backspace</kbd>. Switch it off under <b>Tools</b> or in the status bar.</p>
<h4>Find and replace</h4>
<p><kbd>Ctrl/⌘+F</kbd> opens the search bar with replace, match case, whole word and regular expressions. <kbd>Enter</kbd> goes to the next match, <kbd>⇧+Enter</kbd> back.</p>
<h4>Good to know</h4>
<p>SlaxxOFFICE focuses on the basics. Very complex layouts (text boxes, columns, footnotes, track changes, tables of contents) are simplified. The old binary .doc format cannot be opened – save it as .docx in Word or LibreOffice first.</p>`],
  },
  {
    id: 'calc', icon: 'calc',
    de: ['Kalkulator', '<p>Die Tabellenkalkulation (.xlsx, .ods) mit Formeln und Diagrammen folgt in einer der nächsten Etappen.</p>'],
    en: ['Calculator', '<p>The spreadsheet (.xlsx, .ods) with formulas and charts follows in one of the next stages.</p>'],
  },
  {
    id: 'present', icon: 'present',
    de: ['Presenter', '<p>Präsentationen (.pptx, .odp) mit einfachen Übergängen und Vollbild-Vortrag folgen in einer der nächsten Etappen.</p>'],
    en: ['Presenter', '<p>Presentations (.pptx, .odp) with simple transitions and a full-screen show follow in one of the next stages.</p>'],
  },
];

export const SHORTCUTS: { de: string; en: string; keys: string }[] = [
  { de: 'Neues Dokument', en: 'New document', keys: 'Mod+N' },
  { de: 'Öffnen', en: 'Open', keys: 'Mod+O' },
  { de: 'Speichern', en: 'Save', keys: 'Mod+S' },
  { de: 'Speichern unter', en: 'Save as', keys: '⇧+Mod+S' },
  { de: 'Reiter schließen', en: 'Close tab', keys: 'Mod+W' },
  { de: 'Nächster / vorheriger Reiter', en: 'Next / previous tab', keys: 'Ctrl+Tab / ⇧+Ctrl+Tab' },
  { de: 'Beenden', en: 'Quit', keys: 'Mod+Q' },
  { de: 'Hilfe', en: 'Help', keys: 'F1' },
  { de: 'Vergrößern / Verkleinern / 100 %', en: 'Zoom in / out / 100 %', keys: 'Mod++ / Mod+- / Mod+0' },
  { de: 'Rückgängig / Wiederholen', en: 'Undo / redo', keys: 'Mod+Z / Mod+Y (⇧+Mod+Z)' },
  { de: 'Suchen', en: 'Find', keys: 'Mod+F' },
  { de: 'Ersetzen', en: 'Replace', keys: 'Mod+H' },
  { de: 'Weitersuchen / rückwärts', en: 'Find next / previous', keys: 'F3 / ⇧+F3' },
  { de: 'Gehe zu Zeile', en: 'Go to line', keys: 'Mod+G' },
  { de: 'GROSSBUCHSTABEN', en: 'UPPERCASE', keys: '⇧+Mod+U' },
  { de: 'kleinbuchstaben', en: 'lowercase', keys: '⇧+Mod+L' },
  { de: 'Kommentar an/aus', en: 'Toggle comment', keys: 'Mod+/' },
  { de: 'Zeile duplizieren', en: 'Duplicate line', keys: '⇧+Alt+↓' },
  { de: 'Zeile verschieben', en: 'Move line', keys: 'Alt+↑ / Alt+↓' },
  { de: 'Datum/Uhrzeit einfügen', en: 'Insert date/time', keys: 'F5' },
  { de: 'Zeilenumbruch an/aus', en: 'Toggle word wrap', keys: 'Alt+Z' },
  { de: 'Weiterer Cursor', en: 'Add cursor', keys: 'Alt+Klick / Alt+click' },
  { de: 'Word: Fett / Kursiv / Unterstrichen', en: 'Word: bold / italic / underline', keys: 'Mod+B / Mod+I / Mod+U' },
  { de: 'Word: Link einfügen', en: 'Word: insert link', keys: 'Mod+K' },
  { de: 'Word: Überschrift 1–3 / Standard', en: 'Word: heading 1–3 / normal', keys: 'Mod+Alt+1…3 / Mod+Alt+0' },
  { de: 'Word: Zentriert / Blocksatz', en: 'Word: center / justify', keys: '⇧+Mod+E / ⇧+Mod+J' },
  { de: 'Word: Aufzählung / Nummerierung', en: 'Word: bullets / numbering', keys: '⇧+Mod+8 / ⇧+Mod+7' },
  { de: 'Word: Seitenumbruch', en: 'Word: page break', keys: 'Mod+Enter' },
];
