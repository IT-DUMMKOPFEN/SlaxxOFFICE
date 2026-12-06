// SlaxxOFFICE – Kalkulator: workbook model
export class CellError {
  constructor(public code: string) {}
  toString() { return this.code; }
}
export const ERR = {
  div0: () => new CellError('#DIV/0!'),
  value: () => new CellError('#VALUE!'),
  ref: () => new CellError('#REF!'),
  name: () => new CellError('#NAME?'),
  na: () => new CellError('#N/A'),
  num: () => new CellError('#NUM!'),
  cycle: () => new CellError('#CYCLE!'),
};

export type Scalar = number | string | boolean | null | CellError;

export interface CellStyle {
  b?: boolean; i?: boolean; u?: boolean; s?: boolean;
  color?: string; bg?: string;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'middle' | 'bottom';
  fmt?: string;
  size?: number;
  wrap?: boolean;
  border?: boolean;
}

export interface Cell {
  /** literal value (when no formula) */
  v?: Scalar;
  /** canonical formula without "=", English function names, "," separators, "." decimals */
  f?: string;
  s?: CellStyle;
}

export type ChartType = 'bar' | 'column' | 'line' | 'pie' | 'area';
export interface Chart {
  id: string;
  type: ChartType;
  /** A1 range, first row/column may contain labels */
  range: string;
  title: string;
  x: number; y: number; w: number; h: number;
  /** series in columns (default) or rows */
  byRow?: boolean;
}

export interface Sheet {
  name: string;
  cells: Map<string, Cell>;
  colW: Record<number, number>;
  rowH: Record<number, number>;
  charts: Chart[];
  /** rows hidden by a filter */
  hidden: Set<number>;
  filter?: { row: number; col: number; values: string[] } | null;
  freeze?: { rows: number; cols: number };
}

export interface Workbook { sheets: Sheet[]; active: number }

export const key = (r: number, c: number) => `${r}:${c}`;
export const parseKey = (k: string): [number, number] => {
  const i = k.indexOf(':');
  return [+k.slice(0, i), +k.slice(i + 1)];
};

export const DEFAULT_COL_W = 92;
export const DEFAULT_ROW_H = 24;

export function newSheet(name: string): Sheet {
  return { name, cells: new Map(), colW: {}, rowH: {}, charts: [], hidden: new Set(), filter: null };
}
export function newWorkbook(firstName = 'Tabelle1'): Workbook {
  return { sheets: [newSheet(firstName)], active: 0 };
}

// ------------------------------------------------------------------ A1 helpers
export function colName(c: number): string {
  let s = '';
  c++;
  while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); }
  return s;
}
export function colIndex(name: string): number {
  let n = 0;
  for (const ch of name.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
export const a1 = (r: number, c: number) => colName(c) + (r + 1);

export interface Rect { r1: number; c1: number; r2: number; c2: number }
export function parseA1Range(s: string): (Rect & { sheet?: string }) | null {
  const m = /^(?:(?:'((?:[^']|'')+)'|([^!:'"]+))!)?\$?([A-Za-z]{1,3})\$?(\d+)(?::\$?([A-Za-z]{1,3})\$?(\d+))?$/.exec(s.trim());
  if (!m) return null;
  const sheet = m[1] ? m[1].replace(/''/g, "'") : m[2];
  const r1 = +m[4] - 1, c1 = colIndex(m[3]);
  const r2 = m[6] ? +m[6] - 1 : r1, c2 = m[5] ? colIndex(m[5]) : c1;
  return { sheet, r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2) };
}
export function rectToA1(r: Rect): string {
  const a = a1(r.r1, r.c1), b = a1(r.r2, r.c2);
  return a === b ? a : `${a}:${b}`;
}
export function quoteSheet(name: string): string {
  return /^[A-Za-z_][A-Za-z0-9_.]*$/.test(name) && !/^[A-Za-z]{1,3}\d+$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`;
}

/** used area of a sheet */
export function usedRange(sh: Sheet): Rect | null {
  let r2 = -1, c2 = -1;
  for (const [k, cell] of sh.cells) {
    if (cell.v === undefined && cell.f === undefined && !cell.s) continue;
    const [r, c] = parseKey(k);
    if (r > r2) r2 = r;
    if (c > c2) c2 = c;
  }
  return r2 < 0 ? null : { r1: 0, c1: 0, r2, c2 };
}

// ------------------------------------------------------------------ dates (Excel 1900 system, serial 1 = 1900-01-01)
const EPOCH = Date.UTC(1899, 11, 30);
export function dateToSerial(y: number, m: number, d: number, hh = 0, mm = 0, ss = 0): number {
  return (Date.UTC(y, m - 1, d, hh, mm, ss) - EPOCH) / 86400000;
}
export function serialToDate(serial: number): Date {
  return new Date(EPOCH + Math.round(serial * 86400000));
}
