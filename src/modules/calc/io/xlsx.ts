// SlaxxOFFICE – read and write .xlsx (Office Open XML spreadsheets)
import JSZip from 'jszip';
import { type Workbook, type Sheet, type Scalar, type CellStyle, type Chart, CellError, newSheet, key, parseKey, colIndex, a1, usedRange, DEFAULT_COL_W, DEFAULT_ROW_H } from '../model';
import { shiftFormula } from '../formula';
import { resolveFormat } from '../format';
import { applyWidths } from './ods';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// characters that are not allowed in XML 1.0
const xmlSafe = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

/** newer functions need a prefix inside the file */
const XLFN = ['CONCAT', 'TEXTJOIN', 'IFS', 'XLOOKUP', 'DAYS', 'XOR', 'IFNA', 'SWITCH', 'MAXIFS', 'MINIFS', 'STDEV.S', 'VAR.S', 'RANK.EQ'];
function toFileFormula(f: string): string {
  return f.replace(/\b([A-Z][A-Z0-9.]*)\(/g, (m, n) => (XLFN.includes(n) ? `_xlfn.${n}(` : m));
}
function fromFileFormula(f: string): string {
  return f.replace(/_xlfn\.|_xlws\./g, '').replace(/^=/, '').replace(/\b(TRUE|FALSE)\(\)/g, '$1');
}

const BUILTIN_FMT: Record<number, string> = {
  1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 5: '"$"#,##0', 6: '"$"#,##0', 7: '"$"#,##0.00', 8: '"$"#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00',
  12: '# ?/?', 13: '# ??/??', 14: 'DATE', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'hh:mm', 21: 'hh:mm:ss',
  22: 'DATETIME', 37: '#,##0;(#,##0)', 38: '#,##0;(#,##0)', 39: '#,##0.00;(#,##0.00)', 40: '#,##0.00;(#,##0.00)', 45: 'mm:ss', 46: '[h]:mm:ss',
  47: 'mm:ss.0', 48: '##0.0E+0', 49: '@',
};

// ================================================================== export
export async function exportXlsx(wb: Workbook, values: Map<Sheet, Map<string, Scalar>>, lang: 'de' | 'en'): Promise<Uint8Array> {
  const zip = new JSZip();
  const strings: string[] = [];
  const stringIdx = new Map<string, number>();
  const sst = (s: string) => {
    let i = stringIdx.get(s);
    if (i === undefined) { i = strings.length; strings.push(s); stringIdx.set(s, i); }
    return i;
  };
  // styles
  const fonts: string[] = ['<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>'];
  const fills: string[] = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const borders: string[] = ['<border><left/><right/><top/><bottom/><diagonal/></border>', '<border><left style="thin"><color rgb="FF9AA7BA"/></left><right style="thin"><color rgb="FF9AA7BA"/></right><top style="thin"><color rgb="FF9AA7BA"/></top><bottom style="thin"><color rgb="FF9AA7BA"/></bottom><diagonal/></border>'];
  const numFmts: { id: number; code: string }[] = [];
  const xfs: string[] = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const xfIdx = new Map<string, number>();
  const idxOf = (arr: string[], x: string) => { let i = arr.indexOf(x); if (i < 0) { i = arr.length; arr.push(x); } return i; };
  const argb = (c: string) => 'FF' + c.replace('#', '').toUpperCase();
  function styleId(s: CellStyle | undefined): number {
    if (!s || !Object.keys(s).length) return 0;
    const k = JSON.stringify(s);
    const have = xfIdx.get(k);
    if (have !== undefined) return have;
    const font = `<font>${s.b ? '<b/>' : ''}${s.i ? '<i/>' : ''}${s.s ? '<strike/>' : ''}${s.u ? '<u/>' : ''}<sz val="${s.size ?? 11}"/>${s.color ? `<color rgb="${argb(s.color)}"/>` : ''}<name val="Calibri"/><family val="2"/></font>`;
    const fontId = idxOf(fonts, font);
    const fillId = s.bg ? idxOf(fills, `<fill><patternFill patternType="solid"><fgColor rgb="${argb(s.bg)}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    let numFmtId = 0;
    const code = resolveFormat(s.fmt, lang);
    if (code === '@') numFmtId = 49;
    else if (code) {
      let nf = numFmts.find((n) => n.code === code);
      if (!nf) { nf = { id: 164 + numFmts.length, code }; numFmts.push(nf); }
      numFmtId = nf.id;
    }
    const align = s.align || s.wrap || s.valign
      ? `<alignment${s.align ? ` horizontal="${s.align}"` : ''}${s.valign ? ` vertical="${s.valign === 'middle' ? 'center' : s.valign}"` : ''}${s.wrap ? ' wrapText="1"' : ''}/>`
      : '';
    const xf = `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${s.border ? 1 : 0}" xfId="0"${numFmtId ? ' applyNumberFormat="1"' : ''}${fontId ? ' applyFont="1"' : ''}${fillId ? ' applyFill="1"' : ''}${s.border ? ' applyBorder="1"' : ''}${align ? ' applyAlignment="1">' + align + '</xf>' : '/>'}`;
    const id = xfs.length;
    xfs.push(xf);
    xfIdx.set(k, id);
    return id;
  }

  const sheetXml: string[] = [];
  const allCharts: Record<string, Chart[]> = {};
  wb.sheets.forEach((sh, si) => {
    const used = usedRange(sh);
    const res = values.get(sh);
    const rows = new Map<number, string[]>();
    const keys = [...sh.cells.keys()].map(parseKey).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [r, c] of keys) {
      const cell = sh.cells.get(key(r, c))!;
      const s = styleId(cell.s);
      const ref = a1(r, c);
      let x = '';
      const sAttr = s ? ` s="${s}"` : '';
      if (cell.f !== undefined) {
        const v = res?.get(key(r, c)) ?? null;
        const f = `<f>${esc(toFileFormula(cell.f))}</f>`;
        if (typeof v === 'number') x = `<c r="${ref}"${sAttr}>${f}<v>${v}</v></c>`;
        else if (typeof v === 'boolean') x = `<c r="${ref}"${sAttr} t="b">${f}<v>${v ? 1 : 0}</v></c>`;
        else if (v instanceof CellError) x = `<c r="${ref}"${sAttr} t="e">${f}<v>${esc(v.code === '#CYCLE!' ? '#REF!' : v.code)}</v></c>`;
        else x = `<c r="${ref}"${sAttr} t="str">${f}<v>${esc(xmlSafe(String(v ?? '')))}</v></c>`;
      } else {
        const v = cell.v;
        if (v === undefined || v === null) x = s ? `<c r="${ref}"${sAttr}/>` : '';
        else if (typeof v === 'number') x = `<c r="${ref}"${sAttr}><v>${v}</v></c>`;
        else if (typeof v === 'boolean') x = `<c r="${ref}"${sAttr} t="b"><v>${v ? 1 : 0}</v></c>`;
        else if (v instanceof CellError) x = `<c r="${ref}"${sAttr} t="e"><v>${esc(v.code)}</v></c>`;
        else x = `<c r="${ref}"${sAttr} t="s"><v>${sst(xmlSafe(v))}</v></c>`;
      }
      if (!x) continue;
      if (!rows.has(r)) rows.set(r, []);
      rows.get(r)!.push(x);
    }
    const rowNums = new Set([...rows.keys(), ...Object.keys(sh.rowH).map(Number)]);
    const rowXml = [...rowNums].sort((a, b) => a - b).map((r) => {
      const ht = sh.rowH[r];
      return `<row r="${r + 1}"${ht ? ` ht="${(ht * 0.75).toFixed(2)}" customHeight="1"` : ''}>${(rows.get(r) ?? []).join('')}</row>`;
    }).join('');
    const colEntries = Object.entries(sh.colW).map(([c, w]) => [+c, w] as [number, number]).sort((a, b) => a[0] - b[0]);
    const cols = colEntries.length ? `<cols>${colEntries.map(([c, w]) => `<col min="${c + 1}" max="${c + 1}" width="${(w / 7).toFixed(2)}" customWidth="1"/>`).join('')}</cols>` : '';
    const dim = used ? `A1:${a1(used.r2, used.c2)}` : 'A1';
    sheetXml.push(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="${dim}"/><sheetViews><sheetView workbookViewId="0"${si === wb.active ? ' tabSelected="1"' : ''}/></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${rowXml}</sheetData><pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>`);
    if (sh.charts.length) allCharts[sh.name] = sh.charts;
  });

  const n = wb.sheets.length;
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="json" ContentType="application/json"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${wb.sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`);
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  zip.file('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>SlaxxOFFICE</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  zip.file('docProps/app.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>SlaxxOFFICE</Application></Properties>`);
  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="${wb.active}"/></bookViews><sheets>${wb.sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${wb.sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId${n + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`);
  sheetXml.forEach((x, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, x));
  zip.file('xl/sharedStrings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${strings.map((s) => `<si><t${/^\s|\s$/.test(s) ? ' xml:space="preserve"' : ''}>${esc(s)}</t></si>`).join('')}</sst>`);
  zip.file('xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.map((f) => `<numFmt numFmtId="${f.id}" formatCode="${esc(f.code)}"/>`).join('')}</numFmts>` : ''}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  // SlaxxOFFICE charts (ignored by other programs)
  if (Object.keys(allCharts).length) zip.file('slaxx/charts.json', JSON.stringify(allCharts));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// ================================================================== import
type El = Element;
const kids = (el: El | null | undefined, name?: string): El[] => (el ? Array.from(el.children).filter((c) => !name || c.localName === name) : []);
const kid = (el: El | null | undefined, name: string) => kids(el, name)[0] ?? null;

function color(el: El | null): string | undefined {
  const rgb = el?.getAttribute('rgb');
  if (rgb && rgb.length >= 6) { const hex = '#' + rgb.slice(-6).toLowerCase(); return hex; }
  const indexed = el?.getAttribute('indexed');
  const IDX: Record<string, string> = { '2': '#ff0000', '3': '#00ff00', '4': '#0000ff', '5': '#ffff00', '6': '#ff00ff', '7': '#00ffff', '10': '#ff0000', '12': '#0000ff', '13': '#ffff00' };
  return indexed ? IDX[indexed] : undefined;
}

export async function importXlsx(bytes: Uint8Array, lang: 'de' | 'en'): Promise<Workbook> {
  void lang;
  const zip = await JSZip.loadAsync(bytes);
  const parser = new DOMParser();
  const xml = async (p: string) => { const f = zip.file(p); return f ? parser.parseFromString(await f.async('string'), 'application/xml') : null; };
  const wbXml = await xml('xl/workbook.xml');
  if (!wbXml) throw new Error('xl/workbook.xml fehlt / missing');
  const rels = await xml('xl/_rels/workbook.xml.rels');
  const relMap = new Map<string, string>();
  for (const r of kids(rels?.documentElement, 'Relationship')) relMap.set(r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '');

  // shared strings
  const sstXml = await xml('xl/sharedStrings.xml');
  const sst: string[] = kids(sstXml?.documentElement, 'si').map((si) => Array.from(si.getElementsByTagName('t')).filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent ?? '').join(''));

  // styles
  const stXml = await xml('xl/styles.xml');
  const root = stXml?.documentElement;
  const customFmt = new Map<number, string>();
  for (const nf of kids(kid(root, 'numFmts'), 'numFmt')) customFmt.set(+(nf.getAttribute('numFmtId') ?? 0), nf.getAttribute('formatCode') ?? '');
  const fonts = kids(kid(root, 'fonts'), 'font').map((f) => ({
    b: !!kid(f, 'b') && kid(f, 'b')!.getAttribute('val') !== '0', i: !!kid(f, 'i') && kid(f, 'i')!.getAttribute('val') !== '0',
    u: !!kid(f, 'u') && kid(f, 'u')!.getAttribute('val') !== 'none', s: !!kid(f, 'strike'), color: color(kid(f, 'color')),
    size: kid(f, 'sz') ? +kid(f, 'sz')!.getAttribute('val')! : 11,
  }));
  const fills = kids(kid(root, 'fills'), 'fill').map((f) => {
    const p = kid(f, 'patternFill');
    return p?.getAttribute('patternType') === 'solid' ? color(kid(p, 'fgColor')) : undefined;
  });
  const borders = kids(kid(root, 'borders'), 'border').map((b) => ['left', 'right', 'top', 'bottom'].some((s) => !!kid(b, s)?.getAttribute('style')));
  const xfs: CellStyle[] = kids(kid(root, 'cellXfs'), 'xf').map((xf) => {
    const s: CellStyle = {};
    const font = fonts[+(xf.getAttribute('fontId') ?? 0)];
    const base = fonts[0];
    if (font) {
      if (font.b) s.b = true; if (font.i) s.i = true; if (font.u) s.u = true; if (font.s) s.s = true;
      if (font.color && font.color !== '#000000') s.color = font.color;
      if (font.size !== base?.size && font.size) s.size = font.size;
    }
    const bg = fills[+(xf.getAttribute('fillId') ?? 0)];
    if (bg && bg !== '#ffffff') s.bg = bg;
    if (borders[+(xf.getAttribute('borderId') ?? 0)]) s.border = true;
    const id = +(xf.getAttribute('numFmtId') ?? 0);
    const code = id ? customFmt.get(id) ?? BUILTIN_FMT[id] : undefined;
    if (code && code !== 'General') s.fmt = code;
    const al = kid(xf, 'alignment');
    if (al) {
      const h = al.getAttribute('horizontal');
      if (h === 'left' || h === 'center' || h === 'right') s.align = h;
      if (h === 'centerContinuous') s.align = 'center';
      const v = al.getAttribute('vertical');
      if (v === 'top') s.valign = 'top'; else if (v === 'center') s.valign = 'middle';
      if (al.getAttribute('wrapText') === '1' || al.getAttribute('wrapText') === 'true') s.wrap = true;
    }
    return s;
  });

  const wb: Workbook = { sheets: [], active: 0 };
  const sheetEls = kids(kid(wbXml.documentElement, 'sheets'), 'sheet');
  for (const se of sheetEls) {
    const name = se.getAttribute('name') ?? `Sheet${wb.sheets.length + 1}`;
    const rid = se.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? se.getAttribute('r:id') ?? '';
    let target = relMap.get(rid) ?? '';
    target = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
    const sx = await xml(target);
    const sh = newSheet(name);
    wb.sheets.push(sh);
    if (!sx) continue;
    const ws = sx.documentElement;
    const widths: number[] = [];
    const colStyle: (number | null)[] = [];
    for (const col of kids(kid(ws, 'cols'), 'col')) {
      const w = col.getAttribute('width');
      const min = +(col.getAttribute('min') ?? 1), max = Math.min(+(col.getAttribute('max') ?? min), 1024);
      const st = col.getAttribute('style');
      for (let c = min; c <= max; c++) { if (w) widths[c - 1] = Math.round(+w * 7); if (st) colStyle[c - 1] = +st; }
    }
    applyWidths(sh.colW, widths, DEFAULT_COL_W);
    void colStyle;
    const shared = new Map<string, { f: string; r: number; c: number }>();
    let rowIdx = 0;
    for (const row of kids(kid(ws, 'sheetData'), 'row')) {
      const r = row.getAttribute('r') ? +row.getAttribute('r')! - 1 : rowIdx;
      rowIdx = r + 1;
      const ht = row.getAttribute('ht');
      if (ht && row.getAttribute('customHeight') === '1') { const px = Math.round(+ht / 0.75); if (Math.abs(px - DEFAULT_ROW_H) > 2) sh.rowH[r] = px; }
      let colIdx = 0;
      for (const c of kids(row, 'c')) {
        const ref = c.getAttribute('r');
        let col = colIdx;
        if (ref) { const m = /^([A-Z]+)(\d+)$/.exec(ref); if (m) col = colIndex(m[1]); }
        colIdx = col + 1;
        const t = c.getAttribute('t') ?? 'n';
        const s = xfs[+(c.getAttribute('s') ?? 0)];
        const vEl = kid(c, 'v');
        const fEl = kid(c, 'f');
        const cell: { v?: Scalar; f?: string; s?: CellStyle } = {};
        if (s && Object.keys(s).length) cell.s = { ...s };
        if (fEl) {
          const text = fEl.textContent ?? '';
          if (fEl.getAttribute('t') === 'shared') {
            const si = fEl.getAttribute('si') ?? '';
            if (text) shared.set(si, { f: fromFileFormula(text), r, c: col });
            const master = shared.get(si);
            if (master) cell.f = text ? master.f : shiftFormula(master.f, r - master.r, col - master.c);
          } else if (text) cell.f = fromFileFormula(text);
        }
        if (cell.f === undefined) {
          const raw = vEl?.textContent ?? null;
          if (t === 's') cell.v = raw !== null ? sst[+raw] ?? '' : null;
          else if (t === 'inlineStr') cell.v = Array.from(c.getElementsByTagName('t')).map((x) => x.textContent).join('');
          else if (t === 'b') cell.v = raw === '1';
          else if (t === 'e') cell.v = raw ? new CellError(raw) : null;
          else if (t === 'str') cell.v = raw ?? '';
          else if (raw !== null && raw !== '') cell.v = +raw;
        }
        if (cell.v === null) delete cell.v;
        if (cell.v !== undefined || cell.f !== undefined || cell.s) sh.cells.set(key(r, col), cell);
      }
    }
  }
  const active = +(kid(kid(wbXml.documentElement, 'bookViews'), 'workbookView')?.getAttribute('activeTab') ?? 0);
  wb.active = active < wb.sheets.length ? active : 0;
  if (!wb.sheets.length) wb.sheets.push(newSheet('Sheet1'));
  // SlaxxOFFICE charts
  const cj = zip.file('slaxx/charts.json');
  if (cj) {
    try {
      const data = JSON.parse(await cj.async('string')) as Record<string, Chart[]>;
      for (const sh of wb.sheets) if (data[sh.name]) sh.charts = data[sh.name];
    } catch { /* ignore */ }
  }
  void usedRange;
  return wb;
}
