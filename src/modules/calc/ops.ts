// SlaxxOFFICE – Kalkulator: workbook operations
import { type Workbook, type Sheet, type Cell, type CellStyle, type Rect, type Scalar, key, parseKey, newSheet, usedRange } from './model';
import { shiftFormula, adjustFormula, renameSheetInFormula } from './formula';

// ------------------------------------------------------------------ undo snapshots
export function cloneSheet(sh: Sheet): Sheet {
  const cells = new Map<string, Cell>();
  for (const [k, c] of sh.cells) cells.set(k, { ...c, s: c.s ? { ...c.s } : undefined });
  return {
    ...sh, cells, colW: { ...sh.colW }, rowH: { ...sh.rowH }, charts: sh.charts.map((c) => ({ ...c })),
    hidden: new Set(sh.hidden), filter: sh.filter ? { ...sh.filter, values: [...sh.filter.values] } : null,
  };
}
export function cloneWorkbook(wb: Workbook): Workbook {
  return { sheets: wb.sheets.map(cloneSheet), active: wb.active };
}

export class History {
  private undoStack: Workbook[] = [];
  private redoStack: Workbook[] = [];
  push(wb: Workbook) {
    this.undoStack.push(cloneWorkbook(wb));
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack = [];
  }
  undo(current: Workbook): Workbook | null {
    const prev = this.undoStack.pop();
    if (!prev) return null;
    this.redoStack.push(cloneWorkbook(current));
    return prev;
  }
  redo(current: Workbook): Workbook | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push(cloneWorkbook(current));
    return next;
  }
}

// ------------------------------------------------------------------ cells
export function setCell(sh: Sheet, r: number, c: number, patch: Partial<Cell> | null) {
  const k = key(r, c);
  if (patch === null) { sh.cells.delete(k); return; }
  const cur = sh.cells.get(k) ?? {};
  const next: Cell = { ...cur, ...patch };
  if ('f' in patch && patch.f !== undefined) delete next.v;
  if ('v' in patch && !('f' in patch)) delete next.f;
  if (next.v === null) delete next.v;
  if (next.s && !Object.values(next.s).some((x) => x !== undefined && x !== false)) delete next.s;
  if (next.v === undefined && next.f === undefined && !next.s) sh.cells.delete(k);
  else sh.cells.set(k, next);
}

export function forRect(rect: Rect, fn: (r: number, c: number) => void) {
  for (let r = rect.r1; r <= rect.r2; r++) for (let c = rect.c1; c <= rect.c2; c++) fn(r, c);
}

export function clearRect(sh: Sheet, rect: Rect, what: 'content' | 'format' | 'all') {
  const keys = [...sh.cells.keys()];
  for (const k of keys) {
    const [r, c] = parseKey(k);
    if (r < rect.r1 || r > rect.r2 || c < rect.c1 || c > rect.c2) continue;
    const cell = sh.cells.get(k)!;
    if (what === 'all') sh.cells.delete(k);
    else if (what === 'content') setCell(sh, r, c, { v: undefined, f: undefined });
    else { const n = { ...cell }; delete n.s; if (n.v === undefined && n.f === undefined) sh.cells.delete(k); else sh.cells.set(k, n); }
  }
}

export function styleRect(sh: Sheet, rect: Rect, patch: Partial<CellStyle>) {
  forRect(rect, (r, c) => {
    const cur = sh.cells.get(key(r, c));
    setCell(sh, r, c, { s: { ...(cur?.s ?? {}), ...patch } });
  });
}

// ------------------------------------------------------------------ rows / columns
function moveCells(sh: Sheet, axis: 'row' | 'col', at: number, count: number) {
  const next = new Map<string, Cell>();
  for (const [k, cell] of sh.cells) {
    let [r, c] = parseKey(k);
    const v = axis === 'row' ? r : c;
    if (count < 0 && v >= at && v < at - count) continue; // deleted
    if (v >= at) { if (axis === 'row') r += count; else c += count; }
    next.set(key(r, c), cell);
  }
  sh.cells = next;
  const sizes = axis === 'row' ? sh.rowH : sh.colW;
  const moved: Record<number, number> = {};
  for (const [i, s] of Object.entries(sizes)) {
    const n = +i;
    if (count < 0 && n >= at && n < at - count) continue;
    moved[n >= at ? n + count : n] = s;
  }
  if (axis === 'row') sh.rowH = moved; else sh.colW = moved;
}

export function insertDelete(wb: Workbook, sheetIdx: number, axis: 'row' | 'col', at: number, count: number) {
  const target = wb.sheets[sheetIdx];
  moveCells(target, axis, at, count);
  for (const sh of wb.sheets) {
    for (const cell of sh.cells.values()) if (cell.f) cell.f = adjustFormula(cell.f, sh.name, target.name, axis, at, count);
    for (const ch of sh.charts) {
      // keep charts simple: only shift ranges on the same sheet
      if (sh !== target) continue;
      const shifted = adjustFormula(ch.range, sh.name, target.name, axis, at, count);
      if (!shifted.includes('#REF!')) ch.range = shifted;
    }
  }
  target.hidden.clear();
}

// ------------------------------------------------------------------ sheets
export function addSheet(wb: Workbook, base: string): number {
  let i = wb.sheets.length + 1;
  while (wb.sheets.some((s) => s.name === `${base}${i}`)) i++;
  wb.sheets.push(newSheet(`${base}${i}`));
  return wb.sheets.length - 1;
}
export function renameSheet(wb: Workbook, idx: number, name: string): boolean {
  name = name.trim().replace(/[\\/?*[\]:]/g, '');
  if (!name || name.length > 31 || wb.sheets.some((s, i) => i !== idx && s.name.toLowerCase() === name.toLowerCase())) return false;
  const old = wb.sheets[idx].name;
  wb.sheets[idx].name = name;
  for (const sh of wb.sheets) for (const cell of sh.cells.values()) if (cell.f) cell.f = renameSheetInFormula(cell.f, old, name);
  return true;
}

// ------------------------------------------------------------------ clipboard
export interface Clip { cells: (Cell | null)[][]; r: number; c: number; cut: boolean; sheet: number; text: string }

export function copyRect(sh: Sheet, rect: Rect, displayed: (r: number, c: number) => string, sheetIdx: number, cut: boolean): Clip {
  const cells: (Cell | null)[][] = [];
  const lines: string[] = [];
  for (let r = rect.r1; r <= rect.r2; r++) {
    const row: (Cell | null)[] = [];
    const txt: string[] = [];
    for (let c = rect.c1; c <= rect.c2; c++) {
      const cell = sh.cells.get(key(r, c));
      row.push(cell ? { ...cell, s: cell.s ? { ...cell.s } : undefined } : null);
      const d = displayed(r, c);
      txt.push(/[\t\n"]/.test(d) ? '"' + d.replace(/"/g, '""') + '"' : d);
    }
    cells.push(row);
    lines.push(txt.join('\t'));
  }
  return { cells, r: rect.r1, c: rect.c1, cut, sheet: sheetIdx, text: lines.join('\n') };
}

/** paste internal clip at (r,c); returns the pasted rect */
export function pasteClip(wb: Workbook, sheetIdx: number, clip: Clip, r: number, c: number, target?: Rect): Rect {
  const sh = wb.sheets[sheetIdx];
  const h = clip.cells.length, w = clip.cells[0]?.length ?? 0;
  // repeat the clip over a larger selection that is a multiple of its size
  let rh = h, rw = w;
  if (target && (target.r2 - target.r1 + 1) % h === 0 && (target.c2 - target.c1 + 1) % w === 0) { rh = target.r2 - target.r1 + 1; rw = target.c2 - target.c1 + 1; }
  if (clip.cut) {
    const src = wb.sheets[clip.sheet];
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) src.cells.delete(key(clip.r + i, clip.c + j));
  }
  for (let i = 0; i < rh; i++) {
    for (let j = 0; j < rw; j++) {
      const src = clip.cells[i % h][j % w];
      const tr = r + i, tc = c + j;
      if (!src) { sh.cells.delete(key(tr, tc)); continue; }
      const cell: Cell = { ...src, s: src.s ? { ...src.s } : undefined };
      if (cell.f && !clip.cut) cell.f = shiftFormula(cell.f, tr - (clip.r + (i % h)), tc - (clip.c + (j % w)));
      sh.cells.set(key(tr, tc), cell);
    }
  }
  return { r1: r, c1: c, r2: r + rh - 1, c2: c + rw - 1 };
}

/** parse tab separated text (from other apps) */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  const t = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch;
    } else if (ch === '"' && cur === '') q = true;
    else if (ch === '\t') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  row.push(cur);
  rows.push(row);
  return rows;
}

// ------------------------------------------------------------------ fill (drag handle, Ctrl+D/R)
export function fill(sh: Sheet, src: Rect, dst: Rect) {
  const down = dst.r2 > src.r2 || dst.r1 < src.r1;
  const len = down ? src.r2 - src.r1 + 1 : src.c2 - src.c1 + 1;
  const lines = down ? src.c2 - src.c1 + 1 : src.r2 - src.r1 + 1;
  for (let l = 0; l < lines; l++) {
    const srcCells: (Cell | undefined)[] = [];
    for (let i = 0; i < len; i++) srcCells.push(sh.cells.get(down ? key(src.r1 + i, src.c1 + l) : key(src.r1 + l, src.c1 + i)));
    // linear series when all source cells are plain numbers (and more than one)
    const numsOnly = len > 1 && srcCells.every((c) => c && c.f === undefined && typeof c.v === 'number');
    const step = numsOnly ? ((srcCells[len - 1]!.v as number) - (srcCells[0]!.v as number)) / (len - 1) : 0;
    const from = down ? dst.r1 : dst.c1, to = down ? dst.r2 : dst.c2;
    const s0 = down ? src.r1 : src.c1;
    for (let p = from; p <= to; p++) {
      if (p >= s0 && p < s0 + len) continue;
      const off = p - s0;
      const idx = ((off % len) + len) % len;
      const base = srcCells[idx];
      const r = down ? p : src.r1 + l, c = down ? src.c1 + l : p;
      if (!base) { sh.cells.delete(key(r, c)); continue; }
      const cell: Cell = { ...base, s: base.s ? { ...base.s } : undefined };
      if (numsOnly) cell.v = (srcCells[0]!.v as number) + step * off;
      else if (cell.f) cell.f = shiftFormula(cell.f, down ? off - idx : 0, down ? 0 : off - idx);
      else if (typeof cell.v === 'string' && len === 1) {
        // "Item 1" -> "Item 2"
        const m = /^(.*?)(\d+)$/.exec(cell.v);
        if (m) cell.v = m[1] + (parseInt(m[2], 10) + off);
      }
      sh.cells.set(key(r, c), cell);
    }
  }
}

// ------------------------------------------------------------------ sort & data region
export function dataRegion(sh: Sheet, r: number, c: number): Rect {
  const filled = (rr: number, cc: number) => { const x = sh.cells.get(key(rr, cc)); return !!x && (x.v !== undefined || x.f !== undefined); };
  let rect: Rect = { r1: r, c1: c, r2: r, c2: c };
  for (let changed = true; changed;) {
    changed = false;
    const rowHas = (rr: number) => { for (let cc = rect.c1; cc <= rect.c2; cc++) if (filled(rr, cc)) return true; return false; };
    const colHas = (cc: number) => { for (let rr = rect.r1; rr <= rect.r2; rr++) if (filled(rr, cc)) return true; return false; };
    if (rect.r1 > 0 && rowHas(rect.r1 - 1)) { rect = { ...rect, r1: rect.r1 - 1 }; changed = true; }
    if (rowHas(rect.r2 + 1)) { rect = { ...rect, r2: rect.r2 + 1 }; changed = true; }
    if (rect.c1 > 0 && colHas(rect.c1 - 1)) { rect = { ...rect, c1: rect.c1 - 1 }; changed = true; }
    if (colHas(rect.c2 + 1)) { rect = { ...rect, c2: rect.c2 + 1 }; changed = true; }
    if (rect.r2 - rect.r1 > 100000) break;
  }
  return rect;
}

export function hasHeader(sh: Sheet, rect: Rect, value: (r: number, c: number) => Scalar): boolean {
  if (rect.r2 <= rect.r1) return false;
  let textTop = true;
  for (let c = rect.c1; c <= rect.c2; c++) { const v = value(rect.r1, c); if (v !== null && typeof v !== 'string') textTop = false; }
  if (!textTop) return false;
  for (let c = rect.c1; c <= rect.c2; c++) { const v = value(rect.r1 + 1, c); if (typeof v === 'number') return true; }
  // bold first row counts as header too
  return [...Array(rect.c2 - rect.c1 + 1).keys()].some((i) => sh.cells.get(key(rect.r1, rect.c1 + i))?.s?.b);
}

export function sortRect(sh: Sheet, rect: Rect, byCol: number, asc: boolean, value: (r: number, c: number) => Scalar) {
  const rows: { r: number; v: Scalar; cells: (Cell | undefined)[] }[] = [];
  for (let r = rect.r1; r <= rect.r2; r++) {
    const cells: (Cell | undefined)[] = [];
    for (let c = rect.c1; c <= rect.c2; c++) cells.push(sh.cells.get(key(r, c)));
    rows.push({ r, v: value(r, byCol), cells });
  }
  const rank = (v: Scalar) => (v === null || v === '' ? 3 : typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2);
  rows.sort((a, b) => {
    const ra = rank(a.v), rb = rank(b.v);
    if (ra !== rb) return ra - rb; // blanks always last
    let d = 0;
    if (typeof a.v === 'number' && typeof b.v === 'number') d = a.v - b.v;
    else d = String(a.v ?? '').localeCompare(String(b.v ?? ''), undefined, { numeric: true, sensitivity: 'base' });
    return asc ? d : -d;
  });
  rows.forEach((row, i) => {
    const r = rect.r1 + i;
    row.cells.forEach((cell, j) => {
      const c = rect.c1 + j;
      if (!cell) { sh.cells.delete(key(r, c)); return; }
      const n: Cell = { ...cell };
      if (n.f) n.f = shiftFormula(n.f, r - row.r, 0);
      sh.cells.set(key(r, c), n);
    });
  });
}

export function applyFilter(sh: Sheet, headerRow: number, col: number, values: string[] | null, display: (r: number, c: number) => string) {
  sh.hidden.clear();
  if (!values) { sh.filter = null; return; }
  sh.filter = { row: headerRow, col, values };
  const used = usedRange(sh);
  if (!used) return;
  const allowed = new Set(values);
  for (let r = headerRow + 1; r <= used.r2; r++) if (!allowed.has(display(r, col))) sh.hidden.add(r);
}
