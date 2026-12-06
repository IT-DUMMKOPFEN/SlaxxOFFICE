// SlaxxOFFICE – read and write .ods (OpenDocument spreadsheets)
import JSZip from 'jszip';
import { type Workbook, type Sheet, type Scalar, type CellStyle, type Chart, CellError, newSheet, key, parseKey, usedRange, colIndex, colName, dateToSerial, serialToDate, DEFAULT_COL_W, DEFAULT_ROW_H } from '../model';
import { tokenize, type Tok } from '../formula';
import { resolveFormat, isDateFormat } from '../format';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ------------------------------------------------------------------ formula conversion
/** canonical (Excel syntax) -> OpenFormula "of:=…" */
export function toOpenFormula(f: string): string {
  let toks: Tok[];
  try { toks = tokenize(f); } catch { return 'of:=' + f; }
  let out = '';
  const refPart = (t: Extract<Tok, { t: 'ref' }>, withSheet: boolean) => {
    const sh = withSheet && t.sheet !== undefined ? `$'${t.sheet.replace(/'/g, "''")}'` : '';
    const col = (t.absC ? '$' : '') + colName(t.c);
    return `${sh}.${t.col ? col : col + (t.absR ? '$' : '') + (t.r + 1)}`;
  };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t === 'ref') {
      if (toks[i + 1]?.t === ':' && toks[i + 2]?.t === 'ref') {
        out += `[${refPart(t, true)}:${refPart(toks[i + 2] as Extract<Tok, { t: 'ref' }>, false)}]`;
        i += 2;
      } else out += `[${refPart(t, true)}]`;
      continue;
    }
    switch (t.t) {
      case 'num': out += String(t.v); break;
      case 'str': out += '"' + t.v.replace(/"/g, '""') + '"'; break;
      case 'bool': out += t.v ? 'TRUE()' : 'FALSE()'; break;
      case 'err': out += t.v; break;
      case 'fn': out += t.v.toUpperCase() === 'CONCAT' ? 'COM.MICROSOFT.CONCAT' : t.v.toUpperCase() === 'TEXTJOIN' ? 'COM.MICROSOFT.TEXTJOIN' : t.v.toUpperCase() === 'IFS' ? 'COM.MICROSOFT.IFS' : t.v.toUpperCase(); break;
      case 'name': out += t.v; break;
      case 'op': out += t.v; break;
      case '(': out += '('; break;
      case ')': out += ')'; break;
      case ',': out += ';'; break;
      case ':': out += ':'; break;
      case 'ws': out += t.v; break;
    }
  }
  return 'of:=' + out;
}

/** OpenFormula -> canonical */
export function fromOpenFormula(f: string): string {
  let s = f.replace(/^(of|oooc|msoxl):/, '').replace(/^=/, '');
  // [$'Sheet 1'.$A$1:.B2] / [.A1]
  s = s.replace(/\[([^\]]*)\]/g, (_m, inner: string) => {
    return inner.split(':').map((part, i) => {
      const m = /^(?:\$?'((?:[^']|'')*)'|\$?([^.']*))?\.(\$?[A-Z]+\$?\d*)$/.exec(part.trim());
      if (!m) return part;
      const sheet = m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2];
      const ref = m[3];
      if (i === 0 && sheet) return (/^[A-Za-z_][\w.]*$/.test(sheet) ? sheet : `'${sheet.replace(/'/g, "''")}'`) + '!' + ref;
      return ref;
    }).join(':');
  });
  // separators outside of strings
  let out = '', q = false;
  for (const ch of s) {
    if (ch === '"') q = !q;
    out += !q && ch === ';' ? ',' : ch;
  }
  return out.replace(/COM\.MICROSOFT\./g, '').replace(/\bTRUE\(\)/g, 'TRUE').replace(/\bFALSE\(\)/g, 'FALSE');
}

// ------------------------------------------------------------------ number styles
function numberStyleXml(name: string, code: string): string {
  const N = 'number';
  const date = isDateFormat(code);
  if (date) {
    const parts: string[] = [];
    const toks = code.match(/"[^"]*"|yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s|am\/pm|./gi) ?? [];
    const hasTime = /h/i.test(code);
    toks.forEach((tk, i) => {
      const l = tk.toLowerCase();
      const prev = toks.slice(0, i).reverse().find((x) => /[a-z]/i.test(x))?.toLowerCase() ?? '';
      const isMin = (l === 'm' || l === 'mm') && (prev.startsWith('h') || hasTime && toks.slice(i + 1).some((x) => /^s/i.test(x)));
      if (l === 'yyyy') parts.push(`<${N}:year ${N}:style="long"/>`);
      else if (l === 'yy') parts.push(`<${N}:year/>`);
      else if (l === 'mmmm') parts.push(`<${N}:month ${N}:style="long" ${N}:textual="true"/>`);
      else if (l === 'mmm') parts.push(`<${N}:month ${N}:textual="true"/>`);
      else if (l === 'mm') parts.push(isMin ? `<${N}:minutes ${N}:style="long"/>` : `<${N}:month ${N}:style="long"/>`);
      else if (l === 'm') parts.push(isMin ? `<${N}:minutes/>` : `<${N}:month/>`);
      else if (l === 'dddd') parts.push(`<${N}:day-of-week ${N}:style="long"/>`);
      else if (l === 'ddd') parts.push(`<${N}:day-of-week/>`);
      else if (l === 'dd') parts.push(`<${N}:day ${N}:style="long"/>`);
      else if (l === 'd') parts.push(`<${N}:day/>`);
      else if (l === 'hh') parts.push(`<${N}:hours ${N}:style="long"/>`);
      else if (l === 'h') parts.push(`<${N}:hours/>`);
      else if (l === 'ss') parts.push(`<${N}:seconds ${N}:style="long"/>`);
      else if (l === 's') parts.push(`<${N}:seconds/>`);
      else if (l === 'am/pm') parts.push(`<${N}:am-pm/>`);
      else parts.push(`<${N}:text>${esc(tk.replace(/"/g, ''))}</${N}:text>`);
    });
    const onlyTime = !/[dy]/i.test(code.replace(/"[^"]*"/g, '')) && !/m{3,}/i.test(code);
    return `<${N}:${onlyTime ? 'time' : 'date'}-style style:name="${name}">${parts.join('')}</${N}:${onlyTime ? 'time' : 'date'}-style>`;
  }
  const sec = code.split(';')[0];
  const dm = /\.(0+)/.exec(sec);
  const dec = dm ? dm[1].length : 0;
  const grouping = /#,##0|0,0/.test(sec);
  const numEl = `<${N}:number ${N}:decimal-places="${dec}" ${N}:min-decimal-places="${dec}" ${N}:min-integer-digits="1"${grouping ? ` ${N}:grouping="true"` : ''}/>`;
  if (sec.includes('%')) return `<${N}:percentage-style style:name="${name}">${numEl}<${N}:text>%</${N}:text></${N}:percentage-style>`;
  if (/E\+/i.test(sec)) return `<${N}:number-style style:name="${name}"><${N}:scientific-number ${N}:decimal-places="${dec}" ${N}:min-integer-digits="1" ${N}:min-exponent-digits="2"/></${N}:number-style>`;
  const cur = /"([^"]*[€$£]|CHF ?)"|([€$£])/.exec(sec);
  if (cur) {
    const sym = (cur[1] ?? cur[2]).trim();
    const before = sec.indexOf(cur[0]) < sec.search(/[#0]/);
    const symEl = `<${N}:currency-symbol>${esc(sym)}</${N}:currency-symbol>`;
    return `<${N}:currency-style style:name="${name}">${before ? symEl + (cur[1]?.endsWith(' ') ? `<${N}:text> </${N}:text>` : '') : ''}${numEl}${before ? '' : `<${N}:text> </${N}:text>` + symEl}</${N}:currency-style>`;
  }
  return `<${N}:number-style style:name="${name}">${numEl}</${N}:number-style>`;
}

function readNumberStyle(el: Element): string | undefined {
  const kind = el.localName;
  const parts = Array.from(el.children);
  if (kind === 'date-style' || kind === 'time-style') {
    let out = '';
    for (const p of parts) {
      const long = p.getAttribute('number:style') === 'long';
      switch (p.localName) {
        case 'year': out += long ? 'yyyy' : 'yy'; break;
        case 'month': out += p.getAttribute('number:textual') === 'true' ? (long ? 'mmmm' : 'mmm') : long ? 'mm' : 'm'; break;
        case 'day': out += long ? 'dd' : 'd'; break;
        case 'day-of-week': out += long ? 'dddd' : 'ddd'; break;
        case 'hours': out += long ? 'hh' : 'h'; break;
        case 'minutes': out += long ? 'mm' : 'm'; break;
        case 'seconds': out += long ? 'ss' : 's'; break;
        case 'am-pm': out += 'AM/PM'; break;
        case 'text': out += /^[\s.:/,-]*$/.test(p.textContent ?? '') ? p.textContent : `"${p.textContent}"`; break;
      }
    }
    return out || undefined;
  }
  const num = parts.find((p) => p.localName === 'number' || p.localName === 'scientific-number');
  if (!num) return kind === 'text-style' ? '@' : undefined;
  const dec = +(num.getAttribute('number:decimal-places') ?? 0);
  const base = (num.getAttribute('number:grouping') === 'true' ? '#,##0' : '0') + (dec ? '.' + '0'.repeat(dec) : '');
  if (num.localName === 'scientific-number') return '0' + (dec ? '.' + '0'.repeat(dec) : '') + 'E+00';
  if (kind === 'percentage-style') return base + '%';
  if (kind === 'currency-style') {
    const sym = parts.find((p) => p.localName === 'currency-symbol')?.textContent ?? '€';
    const before = parts.findIndex((p) => p.localName === 'currency-symbol') < parts.indexOf(num);
    return before ? `"${sym}"${base}` : `${base} "${sym}"`;
  }
  // no decimal places given and no grouping = "General"
  const idx = parts.indexOf(num);
  const txt = (list: Element[]) => list.filter((p) => p.localName === 'text').map((p) => p.textContent ?? '').join('');
  const pre = txt(parts.slice(0, idx)), post = txt(parts.slice(idx + 1));
  if (kind === 'number-style' && !num.hasAttribute('number:decimal-places') && num.getAttribute('number:grouping') !== 'true' && !pre && !post) return undefined;
  return (pre ? `"${pre}"` : '') + base + (post ? `"${post}"` : '');
}

// ------------------------------------------------------------------ export
export async function exportOds(wb: Workbook, values: Map<Sheet, Map<string, Scalar>>, lang: 'de' | 'en'): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/vnd.oasis.opendocument.spreadsheet', { compression: 'STORE' });
  const auto: string[] = [];
  const numStyles = new Map<string, string>();
  const cellStyles = new Map<string, string>();
  const colStyles = new Map<number, string>();
  const rowStyles = new Map<number, string>();

  function dataStyle(fmt: string | undefined): string | null {
    const code = resolveFormat(fmt, lang);
    if (!code || code === '@') return null;
    let n = numStyles.get(code);
    if (!n) { n = `N${numStyles.size + 100}`; numStyles.set(code, n); auto.push(numberStyleXml(n, code)); }
    return n;
  }
  function cellStyle(s: CellStyle | undefined): string | null {
    if (!s || !Object.keys(s).length) return null;
    const k = JSON.stringify(s);
    let n = cellStyles.get(k);
    if (n) return n;
    n = `ce${cellStyles.size + 1}`;
    cellStyles.set(k, n);
    const ds = dataStyle(s.fmt);
    const cellProps = [s.align ? 'style:text-align-source="fix"' : '', s.bg ? `fo:background-color="${s.bg}"` : '', s.wrap ? 'fo:wrap-option="wrap"' : '', s.border ? 'fo:border="0.06pt solid #9aa7ba"' : '', s.valign ? `style:vertical-align="${s.valign}"` : ''].filter(Boolean).join(' ');
    const textProps = [
      s.b ? 'fo:font-weight="bold" style:font-weight-asian="bold" style:font-weight-complex="bold"' : '', s.i ? 'fo:font-style="italic"' : '',
      s.u ? 'style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"' : '', s.s ? 'style:text-line-through-style="solid"' : '',
      s.color ? `fo:color="${s.color}"` : '', s.size ? `fo:font-size="${s.size}pt"` : '',
    ].filter(Boolean).join(' ');
    auto.push(`<style:style style:name="${n}" style:family="table-cell" style:parent-style-name="Default"${ds ? ` style:data-style-name="${ds}"` : ''}>${cellProps ? `<style:table-cell-properties ${cellProps}/>` : ''}${s.align ? `<style:paragraph-properties fo:text-align="${s.align === 'left' ? 'start' : s.align === 'right' ? 'end' : 'center'}"/>` : ''}${textProps ? `<style:text-properties ${textProps}/>` : ''}</style:style>`);
    return n;
  }
  const colStyle = (w: number) => { let n = colStyles.get(w); if (!n) { n = `co${colStyles.size + 1}`; colStyles.set(w, n); auto.push(`<style:style style:name="${n}" style:family="table-column"><style:table-column-properties fo:break-before="auto" style:column-width="${(w * 0.2646).toFixed(2)}mm"/></style:style>`); } return n; };
  const rowStyle = (h: number) => { let n = rowStyles.get(h); if (!n) { n = `ro${rowStyles.size + 1}`; rowStyles.set(h, n); auto.push(`<style:style style:name="${n}" style:family="table-row"><style:table-row-properties style:row-height="${(h * 0.2646).toFixed(2)}mm" fo:break-before="auto" style:use-optimal-row-height="false"/></style:style>`); } return n; };
  const defCol = colStyle(DEFAULT_COL_W);
  const defRow = rowStyle(DEFAULT_ROW_H);

  const tables: string[] = [];
  const allCharts: Record<string, Chart[]> = {};
  for (const sh of wb.sheets) {
    const used = usedRange(sh);
    const maxR = used?.r2 ?? 0, maxC = used?.c2 ?? 0;
    const res = values.get(sh);
    let cols = '';
    for (let c = 0; c <= maxC; c++) cols += `<table:table-column table:style-name="${sh.colW[c] ? colStyle(sh.colW[c]) : defCol}" table:default-cell-style-name="Default"/>`;
    let rows = '';
    const byRow = new Map<number, number[]>();
    for (const k of sh.cells.keys()) { const [r, c] = parseKey(k); if (!byRow.has(r)) byRow.set(r, []); byRow.get(r)!.push(c); }
    for (let r = 0; r <= maxR; r++) {
      const cs = (byRow.get(r) ?? []).sort((a, b) => a - b);
      let row = '';
      let c = 0;
      for (const cc of cs) {
        if (cc > c) row += `<table:table-cell${cc - c > 1 ? ` table:number-columns-repeated="${cc - c}"` : ''}/>`;
        const cell = sh.cells.get(key(r, cc))!;
        const st = cellStyle(cell.s);
        const sAttr = st ? ` table:style-name="${st}"` : '';
        const v: Scalar = cell.f !== undefined ? res?.get(key(r, cc)) ?? null : cell.v ?? null;
        const fAttr = cell.f !== undefined ? ` table:formula="${esc(toOpenFormula(cell.f))}"` : '';
        const fmt = resolveFormat(cell.s?.fmt, lang);
        if (typeof v === 'number') {
          if (isDateFormat(fmt)) {
            const d = serialToDate(v);
            const iso = d.toISOString().slice(0, 19);
            const timeOnly = v < 1 && fmt && !/[dy]/i.test(fmt);
            if (timeOnly) {
              const secs = Math.round(v * 86400);
              row += `<table:table-cell${sAttr}${fAttr} office:value-type="time" office:time-value="PT${Math.floor(secs / 3600)}H${Math.floor((secs % 3600) / 60)}M${secs % 60}S" calcext:value-type="time"><text:p/></table:table-cell>`;
            } else row += `<table:table-cell${sAttr}${fAttr} office:value-type="date" office:date-value="${iso}" calcext:value-type="date"><text:p/></table:table-cell>`;
          } else if (fmt && fmt.includes('%')) row += `<table:table-cell${sAttr}${fAttr} office:value-type="percentage" office:value="${v}" calcext:value-type="percentage"><text:p/></table:table-cell>`;
          else row += `<table:table-cell${sAttr}${fAttr} office:value-type="float" office:value="${v}" calcext:value-type="float"><text:p>${v}</text:p></table:table-cell>`;
        } else if (typeof v === 'boolean') row += `<table:table-cell${sAttr}${fAttr} office:value-type="boolean" office:boolean-value="${v}" calcext:value-type="boolean"><text:p>${v ? 'TRUE' : 'FALSE'}</text:p></table:table-cell>`;
        else if (v instanceof CellError) row += `<table:table-cell${sAttr}${fAttr} office:value-type="string" calcext:value-type="error"><text:p>${esc(v.code)}</text:p></table:table-cell>`;
        else if (v !== null && v !== '') row += `<table:table-cell${sAttr}${fAttr} office:value-type="string" calcext:value-type="string">${String(v).split('\n').map((l) => `<text:p>${esc(l)}</text:p>`).join('')}</table:table-cell>`;
        else row += `<table:table-cell${sAttr}${fAttr}/>`;
        c = cc + 1;
      }
      if (c <= maxC) row += `<table:table-cell${maxC + 1 - c > 1 ? ` table:number-columns-repeated="${maxC + 1 - c}"` : ''}/>`;
      rows += `<table:table-row table:style-name="${sh.rowH[r] ? rowStyle(sh.rowH[r]) : defRow}">${row}</table:table-row>`;
    }
    tables.push(`<table:table table:name="${esc(sh.name)}">${cols}${rows}</table:table>`);
    if (sh.charts.length) allCharts[sh.name] = sh.charts;
  }

  const NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:number="urn:oasis:names:tc:opendocument:xmlns:datastyle:1.0" xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2" xmlns:calcext="urn:org:documentfoundation:names:experimental:calc:xmlns:calcext:1.0" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.3"';
  zip.file('content.xml', `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS}><office:automatic-styles>${auto.join('')}</office:automatic-styles><office:body><office:spreadsheet>${tables.join('')}</office:spreadsheet></office:body></office:document-content>`);
  zip.file('styles.xml', `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles ${NS}><office:styles><style:default-style style:family="table-cell"><style:text-properties style:font-name="Calibri" fo:font-family="Calibri, Carlito, sans-serif" fo:font-size="11pt"/></style:default-style><style:style style:name="Default" style:family="table-cell"/></office:styles></office:document-styles>`);
  zip.file('meta.xml', `<?xml version="1.0" encoding="UTF-8"?><office:document-meta ${NS}><office:meta><meta:generator>SlaxxOFFICE</meta:generator></office:meta></office:document-meta>`);
  if (Object.keys(allCharts).length) zip.file('Slaxx/charts.json', JSON.stringify(allCharts));
  zip.file('META-INF/manifest.xml', `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3"><manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>${Object.keys(allCharts).length ? '<manifest:file-entry manifest:full-path="Slaxx/charts.json" manifest:media-type="application/json"/>' : ''}</manifest:manifest>`);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', mimeType: 'application/vnd.oasis.opendocument.spreadsheet' });
}

// ------------------------------------------------------------------ import
/** store only sizes that differ from the most common one (the document's default) */
export function applyWidths(target: Record<number, number>, sizes: number[], def: number) {
  const count = new Map<number, number>();
  for (const s of sizes) if (s) count.set(s, (count.get(s) ?? 0) + 1);
  let common = def, best = 0;
  for (const [s, n] of count) if (n > best) { best = n; common = s; }
  if (best < 2) common = def;
  sizes.forEach((s, i) => { if (s && i < 300 && Math.abs(s - common) > 2 && Math.abs(s - def) > 2) target[i] = s; });
}
const MM_PX = 1 / 0.2646;
function lenPx(v: string | null): number | null {
  if (!v) return null;
  const n = parseFloat(v);
  if (isNaN(n)) return null;
  if (v.endsWith('cm')) return n * 10 * MM_PX;
  if (v.endsWith('mm')) return n * MM_PX;
  if (v.endsWith('in')) return n * 96;
  if (v.endsWith('pt')) return n * 96 / 72;
  return n;
}

export async function importOds(bytes: Uint8Array, lang: 'de' | 'en'): Promise<Workbook> {
  void lang;
  const zip = await JSZip.loadAsync(bytes);
  const parser = new DOMParser();
  const read = async (p: string) => { const f = zip.file(p); return f ? parser.parseFromString(await f.async('string'), 'application/xml') : null; };
  const content = await read('content.xml');
  if (!content) throw new Error('content.xml fehlt / missing');
  const stylesXml = await read('styles.xml');

  const numFmt = new Map<string, string | undefined>();
  const cellStyle = new Map<string, CellStyle>();
  const colW = new Map<string, number>();
  const rowH = new Map<string, number>();
  for (const doc of [stylesXml, content]) {
    if (!doc) continue;
    for (const el of Array.from(doc.getElementsByTagName('*'))) {
      if (el.namespaceURI === 'urn:oasis:names:tc:opendocument:xmlns:datastyle:1.0' && /-style$/.test(el.localName)) {
        numFmt.set(el.getAttribute('style:name') ?? '', readNumberStyle(el));
      }
    }
    for (const el of Array.from(doc.getElementsByTagName('style:style'))) {
      const name = el.getAttribute('style:name') ?? '';
      const fam = el.getAttribute('style:family');
      if (fam === 'table-column') { const w = lenPx(el.getElementsByTagName('style:table-column-properties')[0]?.getAttribute('style:column-width')); if (w) colW.set(name, Math.round(w)); }
      else if (fam === 'table-row') { const h = lenPx(el.getElementsByTagName('style:table-row-properties')[0]?.getAttribute('style:row-height')); if (h) rowH.set(name, Math.round(h)); }
      else if (fam === 'table-cell') {
        const s: CellStyle = {};
        const ds = el.getAttribute('style:data-style-name');
        if (ds) { const f = numFmt.get(ds); if (f) s.fmt = f; }
        const tp = el.getElementsByTagName('style:text-properties')[0];
        if (tp) {
          if (tp.getAttribute('fo:font-weight') === 'bold') s.b = true;
          if (tp.getAttribute('fo:font-style') === 'italic') s.i = true;
          const u = tp.getAttribute('style:text-underline-style'); if (u && u !== 'none') s.u = true;
          const lt = tp.getAttribute('style:text-line-through-style'); if (lt && lt !== 'none') s.s = true;
          const col = tp.getAttribute('fo:color'); if (col && col !== '#000000') s.color = col;
          const fs = tp.getAttribute('fo:font-size'); if (fs && fs.endsWith('pt') && parseFloat(fs) !== 10 && parseFloat(fs) !== 11) s.size = parseFloat(fs);
        }
        const cp = el.getElementsByTagName('style:table-cell-properties')[0];
        if (cp) {
          const bg = cp.getAttribute('fo:background-color'); if (bg && bg !== 'transparent' && bg !== '#ffffff') s.bg = bg;
          if (cp.getAttribute('fo:wrap-option') === 'wrap') s.wrap = true;
          const b = cp.getAttribute('fo:border') ?? cp.getAttribute('fo:border-bottom'); if (b && b !== 'none') s.border = true;
          const va = cp.getAttribute('style:vertical-align'); if (va === 'top' || va === 'middle') s.valign = va;
        }
        const pp = el.getElementsByTagName('style:paragraph-properties')[0];
        const ta = pp?.getAttribute('fo:text-align');
        if (ta) s.align = ta === 'center' ? 'center' : ta === 'end' || ta === 'right' ? 'right' : 'left';
        cellStyle.set(name, s);
      }
    }
  }
  // resolve data styles that were defined after their cell styles
  for (const doc of [stylesXml, content]) {
    if (!doc) continue;
    for (const el of Array.from(doc.getElementsByTagName('style:style'))) {
      const ds = el.getAttribute('style:data-style-name');
      const s = cellStyle.get(el.getAttribute('style:name') ?? '');
      if (ds && s && !s.fmt) { const f = numFmt.get(ds); if (f) s.fmt = f; }
    }
  }

  const wb: Workbook = { sheets: [], active: 0 };
  for (const table of Array.from(content.getElementsByTagName('table:table'))) {
    if (table.parentElement?.localName !== 'spreadsheet') continue;
    const sh = newSheet(table.getAttribute('table:name') ?? `Sheet${wb.sheets.length + 1}`);
    wb.sheets.push(sh);
    let c0 = 0;
    const colDefault: (string | null)[] = [];
    const widths: number[] = [];
    for (const col of Array.from(table.getElementsByTagName('table:table-column'))) {
      const rep = Math.min(+(col.getAttribute('table:number-columns-repeated') ?? 1), 1024);
      const w = colW.get(col.getAttribute('table:style-name') ?? '');
      const ds = col.getAttribute('table:default-cell-style-name');
      for (let i = 0; i < rep && c0 < 1024; i++) { widths[c0] = w ?? 0; colDefault[c0] = ds && ds !== 'Default' ? ds : null; c0++; }
    }
    applyWidths(sh.colW, widths, DEFAULT_COL_W);
    let r = 0;
    const heights: number[] = [];
    for (const row of Array.from(table.getElementsByTagName('table:table-row'))) {
      const rrep = +(row.getAttribute('table:number-rows-repeated') ?? 1);
      const h = rowH.get(row.getAttribute('table:style-name') ?? '');
      const cells = Array.from(row.children).filter((x) => x.localName === 'table-cell' || x.localName === 'covered-table-cell');
      const rowHasContent = cells.some((x) => x.children.length || x.getAttribute('office:value-type'));
      const reps = rowHasContent ? Math.min(rrep, 500) : 1;
      for (let k = 0; k < reps; k++) {
        if (h && rowHasContent) heights[r] = h;
        let c = 0;
        for (const cell of cells) {
          const crep = +(cell.getAttribute('table:number-columns-repeated') ?? 1);
          const type = cell.getAttribute('office:value-type');
          const formula = cell.getAttribute('table:formula');
          const st = cellStyle.get(cell.getAttribute('table:style-name') ?? colDefault[c] ?? '');
          const hasData = !!type || !!formula;
          const n = hasData ? Math.min(crep, 256) : (st && Object.keys(st).length ? Math.min(crep, 64) : crep);
          for (let i = 0; i < n; i++) {
            if (hasData || (st && Object.keys(st).length && crep < 64)) {
              const out: { v?: Scalar; f?: string; s?: CellStyle } = {};
              if (st && Object.keys(st).length) out.s = { ...st };
              if (formula) out.f = fromOpenFormula(formula);
              else if (type === 'float' || type === 'percentage' || type === 'currency') out.v = +(cell.getAttribute('office:value') ?? 0);
              else if (type === 'boolean') out.v = cell.getAttribute('office:boolean-value') === 'true';
              else if (type === 'date') {
                const d = cell.getAttribute('office:date-value') ?? '';
                const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2}))?/.exec(d);
                if (m) out.v = dateToSerial(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
                if (!out.s?.fmt) out.s = { ...(out.s ?? {}), fmt: m?.[4] ? 'DATETIME' : 'DATE' };
              } else if (type === 'time') {
                const m = /PT(\d+)H(\d+)M(\d+(?:\.\d+)?)S/.exec(cell.getAttribute('office:time-value') ?? '');
                if (m) out.v = (+m[1] * 3600 + +m[2] * 60 + +m[3]) / 86400;
                if (!out.s?.fmt) out.s = { ...(out.s ?? {}), fmt: 'hh:mm' };
              } else if (type === 'string' || type) {
                out.v = Array.from(cell.getElementsByTagName('text:p')).map((p) => {
                  let t = '';
                  p.childNodes.forEach(function walk(nd: ChildNode) {
                    if (nd.nodeType === 3) t += nd.textContent;
                    else if ((nd as Element).localName === 's') t += ' '.repeat(+((nd as Element).getAttribute('text:c') ?? 1));
                    else if ((nd as Element).localName === 'tab') t += '\t';
                    else nd.childNodes.forEach(walk);
                  });
                  return t;
                }).join('\n');
              }
              if (out.v !== undefined || out.f !== undefined || out.s) sh.cells.set(key(r, c), out);
            }
            c++;
          }
          if (n < crep) c += crep - n;
        }
        r++;
      }
      if (!rowHasContent) r += rrep - 1;
      if (r > 1048576) break;
    }
    applyWidths(sh.rowH, heights, DEFAULT_ROW_H);
  }
  if (!wb.sheets.length) wb.sheets.push(newSheet('Sheet1'));
  const cj = zip.file('Slaxx/charts.json');
  if (cj) {
    try {
      const data = JSON.parse(await cj.async('string')) as Record<string, Chart[]>;
      for (const sh of wb.sheets) if (data[sh.name]) sh.charts = data[sh.name];
    } catch { /* ignore */ }
  }
  void colIndex;
  return wb;
}
