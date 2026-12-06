// SlaxxOFFICE – CSV import/export
import { type Workbook, type Sheet, type Scalar, newWorkbook, key, usedRange, CellError } from '../model';
import { parseInput, formatValue, isDateFormat } from '../format';
import { setCell } from '../ops';
import { decode } from '../../text/encoding';

export function detectDelimiter(text: string): string {
  const sample = text.split('\n').slice(0, 20).join('\n');
  const counts = [';', ',', '\t', '|'].map((d) => ({ d, n: (sample.match(new RegExp(d === '|' ? '\\|' : d, 'g')) || []).length }));
  counts.sort((a, b) => b.n - a.n);
  return counts[0].n ? counts[0].d : ',';
}

export function parseCsv(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch;
    } else if (ch === '"' && cur === '') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (ch !== '\r') cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

export function importCsv(bytes: Uint8Array, ext: string, lang: 'de' | 'en'): Workbook {
  const { text } = decode(bytes);
  const delim = ext === 'tsv' ? '\t' : detectDelimiter(text);
  // German CSV files use ";" with decimal commas, English ones "," with decimal points
  const numLang: 'de' | 'en' = delim === ';' ? 'de' : delim === ',' ? 'en' : lang;
  const wb = newWorkbook(lang === 'de' ? 'Tabelle1' : 'Sheet1');
  const sh = wb.sheets[0];
  parseCsv(text, delim).forEach((row, r) => row.forEach((txt, c) => {
    if (txt === '') return;
    const p = parseInput(txt, numLang);
    if (p.f !== undefined) setCell(sh, r, c, { v: txt });
    else setCell(sh, r, c, { v: p.v ?? null, ...(p.fmt ? { s: { fmt: p.fmt } } : {}) });
  }));
  return wb;
}

export function exportCsv(wb: Workbook, values: Map<Sheet, Map<string, Scalar>>, lang: 'de' | 'en', delimiter?: string): Uint8Array {
  const sh = wb.sheets[wb.active];
  const delim = delimiter ?? (lang === 'de' ? ';' : ',');
  const used = usedRange(sh);
  const lines: string[] = [];
  if (used) {
    for (let r = 0; r <= used.r2; r++) {
      const cols: string[] = [];
      for (let c = 0; c <= used.c2; c++) {
        const cell = sh.cells.get(key(r, c));
        let v: Scalar = cell ? (cell.f !== undefined ? values.get(sh)?.get(key(r, c)) ?? null : cell.v ?? null) : null;
        let s: string;
        if (typeof v === 'number' && !isDateFormat(cell?.s?.fmt) && !(cell?.s?.fmt ?? '').includes('%')) s = String(v).replace('.', lang === 'de' ? ',' : '.');
        else if (v instanceof CellError) s = v.code;
        else s = formatValue(v, cell?.s?.fmt, lang);
        if (s.includes(delim) || /["\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
        cols.push(s);
      }
      lines.push(cols.join(delim));
    }
  }
  const body = new TextEncoder().encode(lines.join('\r\n') + '\r\n');
  const out = new Uint8Array(body.length + 3);
  out.set([0xef, 0xbb, 0xbf]);
  out.set(body, 3);
  return out;
}
