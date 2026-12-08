<p align="center"><img src="design/logo-512.png" width="160" alt="SlaxxOFFICE"></p>

<h1 align="center">SlaxxOFFICE</h1>
<p align="center"><b>Text Editor · Word Editor · Kalkulator · Presenter – alles in einer App</b><br>macOS (Apple Silicon) · Windows · Linux (tar.gz / .deb / AppImage)<br><i>Done by IT-DUMMKOPFEN</i></p>

---

## 🇩🇪 Deutsch

SlaxxOFFICE vereint die vier Grundbausteine aller gängigen Office-Pakete in **einer** schlanken App: einfach zu bedienen und auf die Basics konzentriert. Dateien aus Microsoft Office und OpenOffice/LibreOffice sollen sich öffnen und speichern lassen.

### Stand der Entwicklung

| Etappe | Inhalt | Status |
|---|---|---|
| 1 | Grundgerüst, Oberfläche, Tag/Nacht, Deutsch/English, Hilfe, Info, Geschichte, **Text Editor** | ✅ fertig |
| 2 | **Word Editor** (.docx/.odt), Rechtschreibprüfung für alle europäischen Sprachen, AutoKorrektur, PDF-Export | ✅ fertig |
| 3 | **Kalkulator** – Tabellenkalkulation (.xlsx/.ods/.csv), Formeln, Diagramme, PDF-Export | ✅ fertig |
| 4 | **Presenter** (.pptx/.odp), einfache Übergänge, Vollbild-Vortrag, Referentenansicht, PDF-Export | ✅ fertig |

### Download
Die fertigen Programme liegen unter **[Releases](https://github.com/IT-DUMMKOPFEN/SlaxxOFFICE/releases)**, Zwischenstände als *Artifacts* bei den [Actions](https://github.com/IT-DUMMKOPFEN/SlaxxOFFICE/actions).

| System | Datei |
|---|---|
| macOS (Apple Silicon M1–M4) | `SlaxxOFFICE-x.y.z-macOS-AppleSilicon.dmg` |
| Windows 10/11 | `SlaxxOFFICE-x.y.z-Windows-Setup.exe` (Installer) oder `…-Portable.exe` |
| Linux | `SlaxxOFFICE-x.y.z-Linux-x86_64.tar.gz` (normale App), `…-Linux-amd64.deb` oder `…-Linux-x86_64.AppImage` |

**macOS:** DMG öffnen, SlaxxOFFICE in „Programme“ ziehen. Weil die App nicht von Apple notarisiert ist, einmalig im Terminal:
```
xattr -cr /Applications/SlaxxOFFICE.app
```

**Linux (normale App):** entpacken und installieren – danach steht SlaxxOFFICE im Startmenü unter „Büro“ und lässt sich mit „Öffnen mit“ für Office-Dateien verwenden:
```
tar xzf SlaxxOFFICE-x.y.z-Linux-x86_64.tar.gz
cd SlaxxOFFICE-x.y.z-Linux-x86_64
./install.sh                 # nur für dich, nach ~/.local (ohne sudo)
sudo ./install.sh --system   # oder für alle Benutzer nach /usr/local
```
Ohne Installation geht auch `./slaxxoffice`, entfernen mit `./uninstall.sh`. Voraussetzung ist `libwebkit2gtk-4.1` (bei Linux Mint 21/22 und Ubuntu 22.04+ meist vorhanden).

### Funktionen
- **Eine App, vier Module** mit Modulleiste, Startseite (Neu, Öffnen, zuletzt geöffnet) und Reitern – auch gemischt (Text, Dokument, Tabelle, Präsentation nebeneinander)
- **Tag- und Nachtmodus**, **Deutsch & Englisch** jederzeit umschaltbar
- **Text Editor**
  - Groß/Klein: GROSS, klein, Satzanfang groß, Jedes Wort Groß, uMKEHREN, camelCase, snake_case, kebab-case
  - Zeilen: sortieren (A→Z, Z→A, numerisch), Duplikate/leere Zeilen entfernen, trimmen, umkehren, mischen, verbinden, duplizieren
  - Suchen & Ersetzen mit Groß/klein, ganzem Wort und regulären Ausdrücken, Gehe zu Zeile
  - **Syntax-Hervorhebung für über 60 Sprachen**, darunter **ACME, KickAssembler, ca65, 64tass, DASM** (inkl. illegaler 6510-Opcodes) und **C64 BASIC V2**; der Assembler wird am Inhalt erkannt
  - Mehrere Cursor, Rechteck-Auswahl, Klammer-Hervorhebung, Einklappen, Kommentar an/aus, Datum einfügen
  - Zeichenkodierungen UTF-8 (mit/ohne BOM), UTF-16, Windows-1252, ISO-8859-1/-15, Mac Roman, DOS-CP850 · Zeilenenden LF/CRLF/CR
  - Statusleiste mit Zeile/Spalte, Wörtern, Zeichen, Zeilen
- **Word Editor**
  - Öffnen und Speichern von **.docx** (Microsoft Word) und **.odt** (OpenOffice/LibreOffice), Export als **PDF**, HTML und Text
  - Formatvorlagen (Standard, Überschrift 1–4, Zitat, Code), Schriftart/-größe, fett, kursiv, unterstrichen, durchgestrichen, hoch/tief, Schriftfarbe, Hervorheben
  - Ausrichtung, Zeilenabstand, Einzug, Aufzählungen und Nummerierungen, Tabellen (Raster-Auswahl, Zeilen/Spalten, Zellen verbinden), Bilder (einfügen, ziehen, Größe ändern), Links, Trennlinie, Seitenumbruch
  - Seitenansicht mit Papierformat (A4, A5, Letter, Legal), Hoch-/Querformat, Ränder, Kopf-/Fußzeile, Seitenzahlen
  - **Rechtschreibprüfung** mit Vorschlägen per Rechtsklick und Benutzerwörterbuch: Deutsch (DE/AT/CH) und Englisch (US/UK) eingebaut, **über 40 weitere europäische Sprachen** werden bei Bedarf einmalig geladen; die Sprache eines Dokuments wird automatisch erkannt
  - **AutoKorrektur** (Satzanfang, ZWei GRoßbuchstaben, Tippfehler, „…“-Anführungszeichen, ©, …, →, Gedankenstrich) – mit Rücktaste rückgängig
  - Suchen & Ersetzen mit Regex, Wort- und Zeichenzähler, Zoom
- **Kalkulator**
  - Öffnen und Speichern von **.xlsx** (Excel), **.ods** (OpenOffice/LibreOffice), **.csv/.tsv**, Export als **PDF**
  - Eigene Formel-Engine mit rund **100 Funktionen** – auf Deutsch mit deutschen Namen (SUMME, WENN, SVERWEIS, ZÄHLENWENN …) und `;`, auf Englisch im Excel-Stil; Bezüge per Mausklick, Blattbezüge, absolute Bezüge, Zirkelbezug-Erkennung
  - Zahlenformate (Zahl, Währung €/$/£/CHF, Prozent, Datum, Uhrzeit), Eingabe von „12 €“, „19 %“ oder „24.12.2026“ wird erkannt
  - Ausfüllkästchen mit Reihen, Kopieren/Einfügen mit Excel und LibreOffice, Zeilen/Spalten einfügen und löschen, Breite per Doppelklick anpassen, mehrere Blätter
  - Sortieren, Filter, AutoSumme, Summe/Mittelwert/Anzahl in der Statusleiste
  - **Diagramme**: Säulen, Balken, Linie, Fläche, Kreis – verschieben, Größe ändern, live aktualisiert
- **Presenter**
  - Öffnen und Speichern von **.pptx** (PowerPoint) und **.odp** (Impress), Export als **PDF**; beim Import werden Folienmaster, Layouts, Designfarben und Notizen berücksichtigt
  - Folien-Layouts (Titel, Titel+Inhalt, Zwei Inhalte, Abschnitt, Nur Titel, Leer), 16:9 oder 4:3, Folien per Ziehen sortieren
  - Textfelder mit Formatierung und Aufzählungen, Bilder, Formen (Rechteck, abgerundet, Ellipse, Dreieck, Raute, Pfeil, Stern, Linie), Füllung/Rahmen, Einrasten an der Folienmitte
  - **Einfache Übergänge**: Überblenden, Schieben, Wischen, Zoom – werden auch in PowerPoint/Impress übernommen
  - **Vollbild-Vortrag** (F5) mit Schwarzbild (B) und **Referentenansicht** (P) mit nächster Folie, Notizen und Vortragszeit
- **Hilfe**, Tastenkürzel, **Geschichte der Office-Programme** (von der Schreibmaschine über VisiCalc, WordStar, GEOS auf dem C64 und StarWriter bis heute), Info-Seite mit Lizenzen
- Dateien per Drag & Drop öffnen, Nachfrage bei ungespeicherten Änderungen

### Selbst bauen
Benötigt Rust, Node.js 22 und unter Linux die WebKitGTK-Pakete (siehe Workflow).
```
npm install
npm run dev          # App im Entwicklungsmodus starten
npm run build        # App bauen
npm run web          # nur die Oberfläche im Browser (http://localhost:5173)
npm run check        # Typprüfung
npm test             # Tests (Text Editor, Formel-Engine, Zahlenformate)
```
Die GitHub-Action `.github/workflows/build.yml` baut bei jedem Push alle drei Versionen und bei einem Tag `v*` ein Release.

Technik: **Tauri 2** (Rust) + **Svelte 5** + TypeScript · Text Editor: **CodeMirror 6** · Word Editor: **Tiptap/ProseMirror**, eigene DOCX/ODT-Leser, `docx` und `pdfmake` zum Schreiben · Kalkulator: eigene Formel-Engine und eigene XLSX/ODS-Leser und -Schreiber · Presenter: eigener PPTX/ODP-Leser, **PptxGenJS** und eigener ODP-Schreiber · Rechtschreibung: **spellbook** (Hunspell-kompatibel, in Rust) mit Wörterbüchern aus [wooorm/dictionaries](https://github.com/wooorm/dictionaries) (jeweils eigene Lizenz, siehe `src-tauri/dictionaries`).

---

## 🇬🇧 English

SlaxxOFFICE combines the four building blocks of every office suite in **one** lean app – easy to use and focused on the basics. Files from Microsoft Office and OpenOffice/LibreOffice can be opened and saved.

### Roadmap
1. ✅ Shell, UI, day/night mode, German/English, help, about, history, **Text Editor**
2. ✅ **Word Editor** (.docx/.odt), spell checking for all European languages, AutoCorrect, PDF export
3. ✅ **Calculator** – spreadsheet (.xlsx/.ods/.csv), formulas, charts, PDF export
4. ✅ **Presenter** (.pptx/.odp), simple transitions, full-screen show, presenter view, PDF export

### Download
Get the ready-to-run programs from **[Releases](https://github.com/IT-DUMMKOPFEN/SlaxxOFFICE/releases)** (macOS Apple Silicon DMG, Windows installer/portable EXE, Linux tar.gz/.deb/AppImage). The Linux tar.gz is the normal app: unpack, run `./install.sh`, done.
**macOS:** the app is not notarized – run once: `xattr -cr /Applications/SlaxxOFFICE.app`

### Features
One app with four modules, start page, mixed tabs · day/night mode, German/English · **Text Editor** with case conversion (UPPER, lower, Sentence, Title, tOGGLE, camelCase, snake_case, kebab-case), line tools (sort, unique, remove empty, trim, reverse, shuffle, join), find & replace with regex, go to line, syntax highlighting for 60+ languages including **ACME, KickAssembler, ca65, 64tass, DASM** and **C64 BASIC V2**, multiple cursors, encodings (UTF-8/16, Windows-1252, ISO-8859-1/15, Mac Roman, CP850) and line endings (LF/CRLF/CR) · **Word Editor**: open/save .docx and .odt, export PDF/HTML/text, styles, fonts, colours, alignment, line spacing, lists, tables, pictures, links, page breaks, page setup with header/footer and page numbers, find & replace · **spell checking** with suggestions and a personal dictionary – German and English built in, 40+ further European languages downloaded on demand, document language detected automatically · **AutoCorrect** · **Calculator**: open/save .xlsx, .ods, .csv/.tsv, export PDF, own formula engine with ~100 functions (German function names in German mode), click-to-reference, number formats, fill handle, sort, filter, AutoSum, column/bar/line/area/pie charts · **Presenter**: open/save .pptx and .odp, export PDF, slide layouts, 16:9/4:3, text boxes, pictures, shapes, simple transitions (fade, push, wipe, zoom), full-screen show with black screen and presenter view (notes, next slide, elapsed time) · built-in help, shortcuts, **history of office software** and license page.

### Build
```
npm install
npm run dev
npm run build
```

### License
GPL-3.0-or-later – see [LICENSE](LICENSE).
