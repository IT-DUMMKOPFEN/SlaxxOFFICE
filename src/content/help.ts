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
    de: ['Kalkulator', `
<p>Der Kalkulator ist die <b>Tabellenkalkulation</b> von SlaxxOFFICE. Er öffnet und speichert <b>.xlsx</b> (Microsoft Excel), <b>.ods</b> (OpenOffice/LibreOffice) und <b>.csv</b>/<b>.tsv</b> und exportiert als <b>PDF</b>.</p>
<h4>Eingeben</h4>
<ul>
<li>Zelle anklicken und lostippen – <kbd>Enter</kbd> geht nach unten, <kbd>Tab</kbd> nach rechts, <kbd>Esc</kbd> bricht ab. <kbd>F2</kbd> oder Doppelklick bearbeitet den vorhandenen Inhalt.</li>
<li>Nach einer Reihe mit <kbd>Tab</kbd> springt <kbd>Enter</kbd> zurück in die Anfangsspalte der nächsten Zeile.</li>
<li>Zahlen mit Komma (<code>3,5</code>), Prozent (<code>19%</code>), Währung (<code>12 €</code>) und Datum (<code>24.12.2026</code>) werden erkannt. <kbd>Strg/⌘+;</kbd> fügt das heutige Datum ein.</li>
<li><kbd>Strg/⌘+Pfeil</kbd> springt an den Rand des Datenblocks, <kbd>⇧</kbd> erweitert die Auswahl.</li>
</ul>
<h4>Formeln</h4>
<p>Eine Formel beginnt mit <code>=</code>, z. B. <code>=SUMME(A1:A10)</code> oder <code>=WENN(B2&gt;100;"viel";"wenig")</code>. Während der Eingabe kannst du Zellen und Bereiche <b>mit der Maus anklicken</b>, um sie einzufügen. Argumente werden auf Deutsch mit <code>;</code> getrennt, auf Englisch mit <code>,</code>. Gespeichert wird immer im Excel-Format – die Datei funktioniert also in Excel und LibreOffice in jeder Sprache.</p>
<p>Rund 100 Funktionen sind dabei, mit deutschen Namen: SUMME, MITTELWERT, ANZAHL, MIN, MAX, RUNDEN, WENN, UND, ODER, SVERWEIS, WVERWEIS, INDEX, VERGLEICH, SUMMEWENN, ZÄHLENWENN, VERKETTEN, LINKS, RECHTS, TEIL, LÄNGE, TEXT, HEUTE, JETZT, DATUM, JAHR, MONAT, TAG und viele mehr. Die vollständige Liste öffnest du mit der <b>fx</b>-Schaltfläche neben der Formelzeile. Bezüge auf andere Blätter: <code>=Tabelle2!A1</code>, feste Bezüge mit <code>$A$1</code>.</p>
<p>Fehler werden wie in Excel angezeigt: <code>#DIV/0!</code>, <code>#NAME?</code>, <code>#REF!</code>, <code>#VALUE!</code>, <code>#N/A</code> und <code>#CYCLE!</code> bei Zirkelbezügen.</p>
<h4>Bearbeiten</h4>
<ul>
<li><b>Ausfüllkästchen</b>: das kleine Quadrat unten rechts an der Auswahl ziehen – Zahlen- und Datumsreihen werden fortgesetzt, Formeln passen ihre Bezüge an. <kbd>Strg/⌘+D</kbd> füllt nach unten, <kbd>Strg/⌘+R</kbd> nach rechts.</li>
<li>Kopieren, Ausschneiden und Einfügen funktioniert auch mit Excel, LibreOffice und dem Word Editor.</li>
<li><b>Suchen</b> mit <kbd>Strg/⌘+F</kbd>, weitersuchen mit <kbd>F3</kbd> (rückwärts <kbd>⇧+F3</kbd>), <b>Ersetzen</b> mit <kbd>Strg/⌘+H</kbd> – ersetzt im aktuellen Blatt in allen Textzellen.</li>
<li>Spaltenbreite und Zeilenhöhe an der Kopfzeile ziehen, <b>Doppelklick</b> passt die Breite automatisch an.</li>
<li>Rechtsklick auf Zellen, Zeilen- oder Spaltenköpfe zum Einfügen und Löschen. Neue Blätter mit <b>+</b> unten, Rechtsklick auf einen Blattreiter zum Umbenennen, Löschen oder Verschieben.</li>
</ul>
<h4>Formatieren</h4>
<p>Fett, kursiv, unterstrichen, Schrift- und Hintergrundfarbe, Ausrichtung, Rahmen und <b>Zahlenformate</b>: Zahl, Ganzzahl, Währung (€, $, £, CHF), Prozent, Datum, Datum lang, ISO-Datum, Uhrzeit und mehr. Eigene Zahlenformate aus Excel- und LibreOffice-Dateien bleiben erhalten.</p>
<h4>Daten</h4>
<p><b>Sortieren</b> auf- oder absteigend nach der aktuellen Spalte – eine Kopfzeile wird erkannt und bleibt oben. <b>Filter</b> blendet Zeilen nach den Werten einer Spalte aus. <b>AutoSumme</b> (Σ) setzt SUMME, MITTELWERT, ANZAHL, MIN oder MAX unter oder neben die markierten Zahlen. In der Statusleiste siehst du Summe, Mittelwert und Anzahl der Auswahl.</p>
<h4>Diagramme</h4>
<p>Bereich markieren (erste Zeile/Spalte als Beschriftung) und <b>Einfügen → Diagramm</b>: Säulen, Balken, Linie, Fläche oder Kreis. Das Diagramm lässt sich verschieben und an den Ecken in der Größe ändern; es aktualisiert sich bei jeder Änderung. Es wird in .xlsx/.ods mitgespeichert und im PDF ausgegeben – Excel und LibreOffice zeigen es allerdings nicht an.</p>
<h4>Gut zu wissen</h4>
<p>Makros, Pivot-Tabellen, bedingte Formatierung und verbundene Zellen werden nicht unterstützt; Werte und Formeln bleiben aber erhalten. Die alten Binärformate .xls lassen sich nicht öffnen – in Excel oder LibreOffice als .xlsx speichern.</p>`],
    en: ['Calculator', `
<p>The Calculator is SlaxxOFFICE's <b>spreadsheet</b>. It opens and saves <b>.xlsx</b> (Microsoft Excel), <b>.ods</b> (OpenOffice/LibreOffice) and <b>.csv</b>/<b>.tsv</b> and exports to <b>PDF</b>.</p>
<h4>Entering data</h4>
<ul>
<li>Click a cell and start typing – <kbd>Enter</kbd> moves down, <kbd>Tab</kbd> right, <kbd>Esc</kbd> cancels. <kbd>F2</kbd> or a double click edits the existing content.</li>
<li>After a row typed with <kbd>Tab</kbd>, <kbd>Enter</kbd> returns to the starting column of the next row.</li>
<li>Numbers, percentages (<code>19%</code>), currency (<code>$12</code>) and dates are recognised. <kbd>Ctrl/⌘+;</kbd> inserts today's date.</li>
<li><kbd>Ctrl/⌘+arrow</kbd> jumps to the edge of the data block, <kbd>⇧</kbd> extends the selection.</li>
</ul>
<h4>Formulas</h4>
<p>A formula starts with <code>=</code>, e.g. <code>=SUM(A1:A10)</code> or <code>=IF(B2&gt;100,"high","low")</code>. While typing you can <b>click cells and ranges</b> to insert them. In German mode the function names are German and arguments are separated by <code>;</code>. Files are always saved in Excel syntax, so they work in Excel and LibreOffice in any language.</p>
<p>About 100 functions are included: SUM, AVERAGE, COUNT, MIN, MAX, ROUND, IF, AND, OR, VLOOKUP, HLOOKUP, INDEX, MATCH, SUMIF, COUNTIF, CONCATENATE, LEFT, RIGHT, MID, LEN, TEXT, TODAY, NOW, DATE, YEAR, MONTH, DAY and many more. Open the full list with the <b>fx</b> button next to the formula bar. References to other sheets: <code>=Sheet2!A1</code>, absolute references with <code>$A$1</code>.</p>
<p>Errors are shown as in Excel: <code>#DIV/0!</code>, <code>#NAME?</code>, <code>#REF!</code>, <code>#VALUE!</code>, <code>#N/A</code> and <code>#CYCLE!</code> for circular references.</p>
<h4>Editing</h4>
<ul>
<li><b>Fill handle</b>: drag the small square at the bottom right of the selection – number and date series continue, formulas adjust their references. <kbd>Ctrl/⌘+D</kbd> fills down, <kbd>Ctrl/⌘+R</kbd> right.</li>
<li>Copy, cut and paste also work with Excel, LibreOffice and the Word Editor.</li>
<li><b>Find</b> with <kbd>Ctrl/⌘+F</kbd>, find next with <kbd>F3</kbd> (previous <kbd>⇧+F3</kbd>), <b>Replace</b> with <kbd>Ctrl/⌘+H</kbd> – replaces in all text cells of the current sheet.</li>
<li>Drag the header edges to resize columns and rows, <b>double-click</b> to auto-fit the width.</li>
<li>Right-click cells, row or column headers to insert and delete. Add sheets with <b>+</b> at the bottom, right-click a sheet tab to rename, delete or move it.</li>
</ul>
<h4>Formatting</h4>
<p>Bold, italic, underline, text and fill colour, alignment, borders and <b>number formats</b>: number, integer, currency (€, $, £, CHF), percent, date, long date, ISO date, time and more. Custom number formats from Excel and LibreOffice files are preserved.</p>
<h4>Data</h4>
<p><b>Sort</b> ascending or descending by the current column – a header row is detected and stays on top. <b>Filter</b> hides rows by the values of a column. <b>AutoSum</b> (Σ) puts SUM, AVERAGE, COUNT, MIN or MAX below or next to the selected numbers. The status bar shows sum, average and count of the selection.</p>
<h4>Charts</h4>
<p>Select a range (first row/column as labels) and choose <b>Insert → Chart</b>: column, bar, line, area or pie. Move the chart and resize it at the corners; it updates with every change. It is saved inside .xlsx/.ods and printed to PDF – Excel and LibreOffice will not show it, though.</p>
<h4>Good to know</h4>
<p>Macros, pivot tables, conditional formatting and merged cells are not supported; values and formulas are kept. The old binary .xls format cannot be opened – save it as .xlsx in Excel or LibreOffice first.</p>`],
  },
  {
    id: 'present', icon: 'present',
    de: ['Presenter', `
<p>Mit dem Presenter baust du <b>Präsentationen</b> und führst sie im Vollbild vor. Er öffnet und speichert <b>.pptx</b> (PowerPoint) und <b>.odp</b> (OpenOffice/LibreOffice Impress) und exportiert als <b>PDF</b> (eine Folie pro Seite).</p>
<h4>Folien</h4>
<ul>
<li>Links siehst du alle Folien. <b>Ziehen</b> ändert die Reihenfolge, Rechtsklick dupliziert oder löscht.</li>
<li><b>Neue Folie</b> mit Layout: Titel, Titel und Inhalt, Zwei Inhalte, Abschnitt, Nur Titel, Leer.</li>
<li>Seitenverhältnis 16:9 oder 4:3, Hintergrundfarbe pro Folie (Hintergrundbilder aus PowerPoint-Dateien bleiben erhalten).</li>
<li>Unter der Folie stehen die <b>Notizen</b> – die siehst nur du in der Referentenansicht.</li>
</ul>
<h4>Inhalte</h4>
<ul>
<li><b>Doppelklick</b> (oder <kbd>Enter</kbd>) auf ein Textfeld oder eine Form bearbeitet den Text: fett, kursiv, unterstrichen, Farbe, Größe, Schrift, Ausrichtung und Aufzählung.</li>
<li>Einfügen: Textfeld, Bild und Formen – Rechteck, abgerundet, Ellipse, Dreieck, Raute, Pfeil, Stern, Linie. Füllung, Rahmenfarbe und -stärke stellst du in der Werkzeugleiste ein.</li>
<li>Verschieben mit der Maus oder den Pfeiltasten (<kbd>⇧</kbd> = 10 pt), Größe an den Griffen. Elemente rasten an der Folienmitte und am Folienrand ein.</li>
<li><b>Anordnen</b>: ganz nach vorn oder ganz nach hinten. <kbd>Strg/⌘+D</kbd> dupliziert, <kbd>Entf</kbd> löscht.</li>
<li><b>Rechtsklick</b> auf ein Element: Ausschneiden, Kopieren, Einfügen, Duplizieren, Anordnen, Löschen. Text aus einem anderen Programm wird als neues Textfeld eingefügt; beim Bearbeiten eines Textes wird er ohne fremde Formatierung übernommen.</li>
</ul>
<h4>Übergänge</h4>
<p>Bewusst einfach gehalten: <b>Keiner</b>, <b>Überblenden</b>, <b>Schieben</b>, <b>Wischen</b> und <b>Zoom</b>. „Für alle Folien“ übernimmt den Übergang überall. Die Übergänge werden in .pptx und .odp gespeichert und funktionieren auch in PowerPoint und Impress.</p>
<h4>Vorführen</h4>
<p><kbd>F5</kbd> startet die Präsentation von vorn, <kbd>⇧+F5</kbd> ab der aktuellen Folie.</p>
<ul>
<li>Weiter: <kbd>→</kbd>, <kbd>↓</kbd>, <kbd>Leertaste</kbd>, <kbd>Enter</kbd>, <kbd>Bild↓</kbd> oder Mausklick.</li>
<li>Zurück: <kbd>←</kbd>, <kbd>↑</kbd>, <kbd>Rücktaste</kbd>, <kbd>Bild↑</kbd> oder Rechtsklick.</li>
<li><kbd>Pos1</kbd>/<kbd>Ende</kbd>: erste/letzte Folie · <kbd>B</kbd>: Bildschirm schwarz · <kbd>Esc</kbd>: beenden.</li>
<li><kbd>P</kbd> schaltet die <b>Referentenansicht</b> ein: aktuelle und nächste Folie, deine Notizen und die laufende Vortragszeit.</li>
</ul>
<h4>Gut zu wissen</h4>
<p>Animationen einzelner Elemente, Videos, Tabellen und SmartArt werden nicht unterstützt. Beim Öffnen von PowerPoint-Dateien werden Texte, Bilder, Formen, Farben und Notizen aus Folienmaster und Layout übernommen. Die alten Binärformate .ppt lassen sich nicht öffnen – in PowerPoint oder LibreOffice als .pptx speichern.</p>`],
    en: ['Presenter', `
<p>Use the Presenter to build <b>presentations</b> and show them full screen. It opens and saves <b>.pptx</b> (PowerPoint) and <b>.odp</b> (OpenOffice/LibreOffice Impress) and exports to <b>PDF</b> (one slide per page).</p>
<h4>Slides</h4>
<ul>
<li>All slides are listed on the left. <b>Drag</b> to reorder, right-click to duplicate or delete.</li>
<li><b>New slide</b> with a layout: Title, Title and content, Two contents, Section, Title only, Blank.</li>
<li>Aspect ratio 16:9 or 4:3, background colour per slide (background pictures from PowerPoint files are kept).</li>
<li>The <b>notes</b> go below the slide – only you see them in presenter view.</li>
</ul>
<h4>Content</h4>
<ul>
<li><b>Double-click</b> (or <kbd>Enter</kbd>) a text box or shape to edit its text: bold, italic, underline, colour, size, font, alignment and bullets.</li>
<li>Insert a text box, a picture and shapes – rectangle, rounded, ellipse, triangle, diamond, arrow, star, line. Set fill, line colour and width in the toolbar.</li>
<li>Move with the mouse or the arrow keys (<kbd>⇧</kbd> = 10 pt), resize with the handles. Elements snap to the slide centre and edges.</li>
<li><b>Arrange</b>: bring to front or send to back. <kbd>Ctrl/⌘+D</kbd> duplicates, <kbd>Del</kbd> deletes.</li>
<li><b>Right-click</b> an element: cut, copy, paste, duplicate, arrange, delete. Text from another program is pasted as a new text box; while editing text it is inserted without foreign formatting.</li>
</ul>
<h4>Transitions</h4>
<p>Kept simple on purpose: <b>None</b>, <b>Fade</b>, <b>Push</b>, <b>Wipe</b> and <b>Zoom</b>. “Apply to all slides” uses the transition everywhere. Transitions are saved in .pptx and .odp and also work in PowerPoint and Impress.</p>
<h4>Presenting</h4>
<p><kbd>F5</kbd> starts from the beginning, <kbd>⇧+F5</kbd> from the current slide.</p>
<ul>
<li>Next: <kbd>→</kbd>, <kbd>↓</kbd>, <kbd>Space</kbd>, <kbd>Enter</kbd>, <kbd>PgDn</kbd> or mouse click.</li>
<li>Back: <kbd>←</kbd>, <kbd>↑</kbd>, <kbd>Backspace</kbd>, <kbd>PgUp</kbd> or right click.</li>
<li><kbd>Home</kbd>/<kbd>End</kbd>: first/last slide · <kbd>B</kbd>: black screen · <kbd>Esc</kbd>: end show.</li>
<li><kbd>P</kbd> toggles the <b>presenter view</b>: current and next slide, your notes and the elapsed time.</li>
</ul>
<h4>Good to know</h4>
<p>Element animations, videos, tables and SmartArt are not supported. When opening PowerPoint files, text, pictures, shapes, colours and notes are taken over including slide master and layout placeholders. The old binary .ppt format cannot be opened – save it as .pptx in PowerPoint or LibreOffice first.</p>`],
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
  { de: 'Kalkulator: Zelle bearbeiten', en: 'Calculator: edit cell', keys: 'F2' },
  { de: 'Kalkulator: Nach unten / rechts ausfüllen', en: 'Calculator: fill down / right', keys: 'Mod+D / Mod+R' },
  { de: 'Kalkulator: Ersetzen / Weitersuchen', en: 'Calculator: replace / find next', keys: 'Mod+H / F3' },
  { de: 'Kalkulator: Heutiges Datum', en: 'Calculator: today\'s date', keys: 'Mod+;' },
  { de: 'Kalkulator: An Datenrand springen', en: 'Calculator: jump to data edge', keys: 'Mod+Pfeil / Mod+arrow' },
  { de: 'Presenter: Vorführen von vorn / ab hier', en: 'Presenter: show from start / from here', keys: 'F5 / ⇧+F5' },
  { de: 'Presenter: Element duplizieren', en: 'Presenter: duplicate element', keys: 'Mod+D' },
  { de: 'Presenter: Schwarzbild / Referentenansicht', en: 'Presenter: black screen / presenter view', keys: 'B / P' },
];
