// SlaxxOFFICE – Kalkulator: formula tokenizer, parser, evaluator and functions
import {
  type Workbook, type Sheet, type Scalar, CellError, ERR, key, colIndex, colName, quoteSheet, dateToSerial, serialToDate,
} from './model';

// ================================================================== tokens
export type Tok =
  | { t: 'num'; v: number; raw: string }
  | { t: 'str'; v: string }
  | { t: 'bool'; v: boolean }
  | { t: 'err'; v: string }
  | { t: 'ref'; sheet?: string; c: number; r: number; absC: boolean; absR: boolean; col?: boolean; row?: boolean }
  | { t: 'fn'; v: string }
  | { t: 'name'; v: string }
  | { t: 'op'; v: string }
  | { t: '(' } | { t: ')' } | { t: ',' } | { t: ':' } | { t: 'ws'; v: string };

interface Locale { dec: string; sep: string }
const LOC_EN: Locale = { dec: '.', sep: ',' };
const LOC_DE: Locale = { dec: ',', sep: ';' };

const ERRORS = ['#DIV/0!', '#VALUE!', '#REF!', '#NAME?', '#N/A', '#NUM!', '#NULL!', '#CYCLE!'];

export function tokenize(src: string, loc: Locale = LOC_EN): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const s = src;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { let j = i; while (j < s.length && /\s/.test(s[j])) j++; out.push({ t: 'ws', v: s.slice(i, j) }); i = j; continue; }
    if (ch === '"') {
      let j = i + 1, v = '';
      while (j < s.length) { if (s[j] === '"') { if (s[j + 1] === '"') { v += '"'; j += 2; continue; } break; } v += s[j++]; }
      out.push({ t: 'str', v }); i = j + 1; continue;
    }
    if (ch === '#') {
      const e = ERRORS.find((x) => s.startsWith(x, i));
      if (e) { out.push({ t: 'err', v: e }); i += e.length; continue; }
    }
    // sheet-qualified reference: 'Name'!A1 or Name!A1
    let sheet: string | undefined;
    let j = i;
    if (ch === "'") {
      let k = i + 1, name = '';
      while (k < s.length) { if (s[k] === "'") { if (s[k + 1] === "'") { name += "'"; k += 2; continue; } break; } name += s[k++]; }
      if (s[k + 1] === '!') { sheet = name; j = k + 2; }
    } else {
      const m = /^([A-Za-zÀ-ž_][\wÀ-ž.]*)!/.exec(s.slice(i));
      if (m) { sheet = m[1]; j = i + m[0].length; }
    }
    const refM = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?![\w(])/.exec(s.slice(j));
    if (refM) {
      out.push({ t: 'ref', sheet, absC: !!refM[1], c: colIndex(refM[2]), absR: !!refM[3], r: +refM[4] - 1 });
      i = j + refM[0].length; continue;
    }
    // whole column (A:A) or row (1:1) parts
    const colM = /^(\$?)([A-Za-z]{1,3})(?=:\$?[A-Za-z]{1,3}(?![\w(]))/.exec(s.slice(j)) ?? (out.length && out[out.length - 1].t === ':' ? /^(\$?)([A-Za-z]{1,3})(?![\w(\d])/.exec(s.slice(j)) : null);
    if (colM && (sheet || true) && /^[A-Za-z]{1,3}$/.test(colM[2]) && !/^(TRUE|FALSE)$/i.test(colM[2])) {
      const prevColon = out.length && out[out.length - 1].t === ':';
      const nextColon = s[j + colM[0].length] === ':';
      if (prevColon || nextColon) {
        out.push({ t: 'ref', sheet, absC: !!colM[1], c: colIndex(colM[2]), absR: false, r: 0, col: true });
        i = j + colM[0].length; continue;
      }
    }
    if (sheet !== undefined) { out.push({ t: 'name', v: sheet }); i = j; continue; }
    // numbers
    const numRe = loc.dec === ',' ? /^(\d+(?:,\d*)?|,\d+)(?:[eE][-+]?\d+)?/ : /^(\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?/;
    const nm = numRe.exec(s.slice(i));
    if (nm) {
      out.push({ t: 'num', v: parseFloat(nm[0].replace(',', '.')), raw: nm[0] });
      i += nm[0].length; continue;
    }
    const idM = /^[A-Za-zÀ-ž_][\wÀ-ž.]*/.exec(s.slice(i));
    if (idM) {
      const id = idM[0];
      let k = i + id.length;
      while (s[k] === ' ') k++;
      if (s[k] === '(') { out.push({ t: 'fn', v: id }); i += id.length; continue; }
      const up = id.toUpperCase();
      if (up === 'TRUE' || up === 'WAHR') { out.push({ t: 'bool', v: true }); i += id.length; continue; }
      if (up === 'FALSE' || up === 'FALSCH') { out.push({ t: 'bool', v: false }); i += id.length; continue; }
      out.push({ t: 'name', v: id }); i += id.length; continue;
    }
    if (ch === '(') { out.push({ t: '(' }); i++; continue; }
    if (ch === ')') { out.push({ t: ')' }); i++; continue; }
    if (ch === ':') { out.push({ t: ':' }); i++; continue; }
    if (ch === loc.sep || ch === ';' || (loc.sep === ',' && ch === ',')) { out.push({ t: ',' }); i++; continue; }
    const two = s.slice(i, i + 2);
    if (two === '<>' || two === '<=' || two === '>=') { out.push({ t: 'op', v: two }); i += 2; continue; }
    if ('+-*/^&=<>%'.includes(ch)) { out.push({ t: 'op', v: ch }); i++; continue; }
    throw new Error('unexpected "' + ch + '"');
  }
  return out;
}

// ================================================================== localisation of function names
export const FN_DE: Record<string, string> = {
  SUM: 'SUMME', AVERAGE: 'MITTELWERT', MIN: 'MIN', MAX: 'MAX', COUNT: 'ANZAHL', COUNTA: 'ANZAHL2', COUNTBLANK: 'ANZAHLLEEREZELLEN',
  COUNTIF: 'ZÄHLENWENN', COUNTIFS: 'ZÄHLENWENNS', SUMIF: 'SUMMEWENN', SUMIFS: 'SUMMEWENNS', AVERAGEIF: 'MITTELWERTWENN', IF: 'WENN',
  IFERROR: 'WENNFEHLER', IFS: 'WENNS', AND: 'UND', OR: 'ODER', NOT: 'NICHT', XOR: 'XODER', ROUND: 'RUNDEN', ROUNDUP: 'AUFRUNDEN',
  ROUNDDOWN: 'ABRUNDEN', INT: 'GANZZAHL', TRUNC: 'KÜRZEN', ABS: 'ABS', SQRT: 'WURZEL', POWER: 'POTENZ', MOD: 'REST', PRODUCT: 'PRODUKT',
  PI: 'PI', RAND: 'ZUFALLSZAHL', RANDBETWEEN: 'ZUFALLSBEREICH', MEDIAN: 'MEDIAN', MODE: 'MODALWERT', STDEV: 'STABW', VAR: 'VARIANZ',
  LARGE: 'KGRÖSSTE', SMALL: 'KKLEINSTE', RANK: 'RANG', VLOOKUP: 'SVERWEIS', HLOOKUP: 'WVERWEIS', XLOOKUP: 'XVERWEIS', INDEX: 'INDEX',
  MATCH: 'VERGLEICH', CHOOSE: 'WAHL', CONCAT: 'TEXTKETTE', CONCATENATE: 'VERKETTEN', TEXTJOIN: 'TEXTVERKETTEN', LEFT: 'LINKS',
  RIGHT: 'RECHTS', MID: 'TEIL', LEN: 'LÄNGE', UPPER: 'GROSS', LOWER: 'KLEIN', PROPER: 'GROSS2', TRIM: 'GLÄTTEN', SUBSTITUTE: 'WECHSELN',
  REPLACE: 'ERSETZEN', FIND: 'FINDEN', SEARCH: 'SUCHEN', REPT: 'WIEDERHOLEN', TEXT: 'TEXT', VALUE: 'WERT', EXACT: 'IDENTISCH',
  TODAY: 'HEUTE', NOW: 'JETZT', DATE: 'DATUM', TIME: 'ZEIT', YEAR: 'JAHR', MONTH: 'MONAT', DAY: 'TAG', HOUR: 'STUNDE', MINUTE: 'MINUTE',
  SECOND: 'SEKUNDE', WEEKDAY: 'WOCHENTAG', WEEKNUM: 'KALENDERWOCHE', DAYS: 'TAGE', EDATE: 'EDATUM', EOMONTH: 'MONATSENDE',
  NETWORKDAYS: 'NETTOARBEITSTAGE', ISBLANK: 'ISTLEER', ISNUMBER: 'ISTZAHL', ISTEXT: 'ISTTEXT', ISERROR: 'ISTFEHLER', ISNA: 'ISTNV',
  NA: 'NV', CEILING: 'OBERGRENZE', FLOOR: 'UNTERGRENZE', SIGN: 'VORZEICHEN', EXP: 'EXP', LN: 'LN', LOG: 'LOG', LOG10: 'LOG10',
  SIN: 'SIN', COS: 'COS', TAN: 'TAN', PMT: 'RMZ', FV: 'ZW', PV: 'BW', SUMPRODUCT: 'SUMMENPRODUKT', TRUE: 'WAHR', FALSE: 'FALSCH',
  ROWS: 'ZEILEN', COLUMNS: 'SPALTEN', ROW: 'ZEILE', COLUMN: 'SPALTE', CHAR: 'ZEICHEN', CODE: 'CODE', DOLLAR: 'DM', FIXED: 'FEST',
};
const FN_EN_FROM_DE: Record<string, string> = Object.fromEntries(Object.entries(FN_DE).map(([en, de]) => [de, en]));

function refText(t: Extract<Tok, { t: 'ref' }>): string {
  const sh = t.sheet !== undefined ? quoteSheet(t.sheet) + '!' : '';
  if (t.col) return sh + (t.absC ? '$' : '') + colName(t.c);
  return sh + (t.absC ? '$' : '') + colName(t.c) + (t.absR ? '$' : '') + (t.r + 1);
}

function emit(tokens: Tok[], loc: Locale, fnMap?: (n: string) => string): string {
  let out = '';
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    switch (t.t) {
      case 'num': out += loc.dec === ',' ? String(t.v).replace('.', ',').replace(/e\+?/i, 'E') : String(t.v); break;
      case 'str': out += '"' + t.v.replace(/"/g, '""') + '"'; break;
      case 'bool': out += fnMap ? fnMap(t.v ? 'TRUE' : 'FALSE') : t.v ? 'TRUE' : 'FALSE'; break;
      case 'err': out += t.v; break;
      case 'ref': {
        // second part of a range must not repeat the sheet
        const prev = tokens[i - 1];
        out += prev && prev.t === ':' ? refText({ ...t, sheet: undefined }) : refText(t);
        break;
      }
      case 'fn': out += fnMap ? fnMap(t.v.toUpperCase()) : t.v.toUpperCase(); break;
      case 'name': out += t.v; break;
      case 'op': out += t.v; break;
      case '(': out += '('; break;
      case ')': out += ')'; break;
      case ',': out += loc.sep; break;
      case ':': out += ':'; break;
      case 'ws': out += t.v; break;
    }
  }
  return out;
}

/** canonical -> what the user sees/edits */
export function localizeFormula(canonical: string, lang: 'de' | 'en'): string {
  if (lang === 'en') return canonical;
  try {
    return emit(tokenize(canonical, LOC_EN), LOC_DE, (n) => FN_DE[n] ?? n);
  } catch { return canonical; }
}

/** user input (without "=") -> canonical */
export function canonicalFormula(input: string, lang: 'de' | 'en'): string {
  const loc = lang === 'de' ? LOC_DE : LOC_EN;
  const toks = tokenize(input, loc);
  return emit(toks, LOC_EN, (n) => FN_EN_FROM_DE[n] ?? n);
}

// ================================================================== reference transformations
/** shift relative references (copy/paste, fill) */
export function shiftFormula(f: string, dr: number, dc: number): string {
  try {
    const toks = tokenize(f).map((t) => {
      if (t.t !== 'ref') return t;
      const r = t.absR || t.col ? t.r : t.r + dr;
      const c = t.absC ? t.c : t.c + dc;
      if (r < 0 || c < 0) return { t: 'err', v: '#REF!' } as Tok;
      return { ...t, r, c };
    });
    return emit(toks, LOC_EN);
  } catch { return f; }
}

/** insert (count > 0) or delete (count < 0) rows/cols at index on sheet `sheetName` */
export function adjustFormula(f: string, formulaSheet: string, targetSheet: string, axis: 'row' | 'col', at: number, count: number): string {
  try {
    const toks = tokenize(f).map((t) => {
      if (t.t !== 'ref') return t;
      const sh = t.sheet ?? formulaSheet;
      if (sh !== targetSheet) return t;
      const v = axis === 'row' ? t.r : t.c;
      if ((axis === 'row' && t.col)) return t;
      if (v < at) return t;
      if (count < 0 && v < at - count) return { t: 'err', v: '#REF!' } as Tok;
      return axis === 'row' ? { ...t, r: t.r + count } : { ...t, c: t.c + count };
    });
    return emit(toks, LOC_EN);
  } catch { return f; }
}

export function renameSheetInFormula(f: string, from: string, to: string): string {
  try { return emit(tokenize(f).map((t) => (t.t === 'ref' && t.sheet === from ? { ...t, sheet: to } : t)), LOC_EN); } catch { return f; }
}

// ================================================================== parser
type Node =
  | { k: 'lit'; v: Scalar }
  | { k: 'ref'; sheet?: string; r: number; c: number }
  | { k: 'range'; sheet?: string; r1: number; c1: number; r2: number; c2: number }
  | { k: 'fn'; name: string; args: Node[] }
  | { k: 'bin'; op: string; a: Node; b: Node }
  | { k: 'un'; op: string; a: Node }
  | { k: 'name'; v: string };

const PREC: Record<string, number> = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 };

export function parse(f: string): Node {
  const toks = tokenize(f).filter((t) => t.t !== 'ws');
  let p = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];

  function primary(): Node {
    const t = next();
    if (!t) throw new Error('unexpected end');
    switch (t.t) {
      case 'num': return { k: 'lit', v: t.v };
      case 'str': return { k: 'lit', v: t.v };
      case 'bool': return { k: 'lit', v: t.v };
      case 'err': return { k: 'lit', v: new CellError(t.v) };
      case 'ref': {
        if (peek()?.t === ':' && toks[p + 1]?.t === 'ref') {
          p++;
          const b = next() as Extract<Tok, { t: 'ref' }>;
          const whole = t.col || b.col;
          return { k: 'range', sheet: t.sheet, r1: whole ? 0 : Math.min(t.r, b.r), c1: Math.min(t.c, b.c), r2: whole ? 1048575 : Math.max(t.r, b.r), c2: Math.max(t.c, b.c) };
        }
        return { k: 'ref', sheet: t.sheet, r: t.r, c: t.c };
      }
      case 'fn': {
        if (next()?.t !== '(') throw new Error('( expected');
        const args: Node[] = [];
        if (peek()?.t === ')') { p++; return { k: 'fn', name: t.v.toUpperCase(), args }; }
        for (;;) {
          if (peek()?.t === ',' || peek()?.t === ')') args.push({ k: 'lit', v: null });
          else args.push(expr(0));
          const sep = next();
          if (sep?.t === ')') break;
          if (sep?.t !== ',') throw new Error(', or ) expected');
        }
        return { k: 'fn', name: t.v.toUpperCase(), args };
      }
      case '(': { const e = expr(0); if (next()?.t !== ')') throw new Error(') expected'); return e; }
      case 'op':
        if (t.v === '-' || t.v === '+') return { k: 'un', op: t.v, a: unaryOperand() };
        break;
      case 'name': return { k: 'name', v: t.v };
    }
    throw new Error('unexpected token');
  }
  function unaryOperand(): Node {
    // unary binds tighter than ^ in spreadsheets? Excel: -2^2 = 4, so unary binds tighter
    let n = primary();
    while (peek()?.t === 'op' && (peek() as { v: string }).v === '%') { p++; n = { k: 'bin', op: '/', a: n, b: { k: 'lit', v: 100 } }; }
    return n;
  }
  function expr(min: number): Node {
    let left = unaryOperand();
    for (;;) {
      const t = peek();
      if (!t || t.t !== 'op' || PREC[t.v] === undefined || PREC[t.v] < min) break;
      p++;
      const prec = PREC[t.v];
      const right = expr(t.v === '^' ? prec : prec + 1);
      left = { k: 'bin', op: t.v, a: left, b: right };
    }
    return left;
  }
  const n = expr(0);
  if (p < toks.length) throw new Error('unexpected ' + JSON.stringify(toks[p]));
  return n;
}

// ================================================================== evaluation
export type Value = Scalar | Scalar[][];
interface Ctx { wb: Workbook; sheet: Sheet; get: (sh: Sheet, r: number, c: number) => Scalar; now: number }

const isErr = (v: unknown): v is CellError => v instanceof CellError;

function toNum(v: Scalar): number | CellError {
  if (v === null || v === '') return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (isErr(v)) return v;
  const n = Number(String(v).trim().replace(',', '.'));
  return isNaN(n) ? ERR.value() : n;
}
function toStr(v: Scalar): string {
  if (v === null) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number') return String(Math.round(v * 1e12) / 1e12);
  return String(v);
}
function toBool(v: Scalar): boolean | CellError {
  if (isErr(v)) return v;
  if (typeof v === 'string') { const u = v.toUpperCase(); if (u === 'TRUE' || u === 'WAHR') return true; if (u === 'FALSE' || u === 'FALSCH' || u === '') return false; return ERR.value(); }
  return !!v;
}
function scalar(v: Value): Scalar {
  if (Array.isArray(v)) return v[0]?.[0] ?? null;
  return v;
}
function flat(v: Value): Scalar[] {
  return Array.isArray(v) ? v.flat() : [v];
}

function sheetByName(ctx: Ctx, name?: string): Sheet | null {
  if (name === undefined) return ctx.sheet;
  return ctx.wb.sheets.find((s) => s.name.toLowerCase() === name.toLowerCase()) ?? null;
}

function evalNode(n: Node, ctx: Ctx): Value {
  switch (n.k) {
    case 'lit': return n.v;
    case 'name': return ERR.name();
    case 'ref': {
      const sh = sheetByName(ctx, n.sheet);
      return sh ? ctx.get(sh, n.r, n.c) : ERR.ref();
    }
    case 'range': {
      const sh = sheetByName(ctx, n.sheet);
      if (!sh) return ERR.ref();
      let r2 = n.r2, c2 = n.c2;
      if (r2 > 100000 || c2 > 16000) {
        // whole column/row: limit to the used area
        let mr = 0, mc = 0;
        for (const k of sh.cells.keys()) { const i = k.indexOf(':'); const r = +k.slice(0, i), c = +k.slice(i + 1); if (r > mr) mr = r; if (c > mc) mc = c; }
        r2 = Math.min(r2, mr); c2 = Math.min(c2, mc);
      }
      const out: Scalar[][] = [];
      for (let r = n.r1; r <= r2; r++) {
        const row: Scalar[] = [];
        for (let c = n.c1; c <= c2; c++) row.push(ctx.get(sh, r, c));
        out.push(row);
      }
      return out;
    }
    case 'un': {
      const v = toNum(scalar(evalNode(n.a, ctx)));
      if (isErr(v)) return v;
      return n.op === '-' ? -v : v;
    }
    case 'bin': {
      const a = scalar(evalNode(n.a, ctx));
      const b = scalar(evalNode(n.b, ctx));
      if (isErr(a)) return a;
      if (isErr(b)) return b;
      if (n.op === '&') return toStr(a) + toStr(b);
      if (['=', '<>', '<', '>', '<=', '>='].includes(n.op)) return compare(a, b, n.op);
      const x = toNum(a), y = toNum(b);
      if (isErr(x)) return x;
      if (isErr(y)) return y;
      switch (n.op) {
        case '+': return x + y;
        case '-': return x - y;
        case '*': return x * y;
        case '/': return y === 0 ? ERR.div0() : x / y;
        case '^': { const r = Math.pow(x, y); return isFinite(r) ? r : ERR.num(); }
      }
      return ERR.value();
    }
    case 'fn': {
      const fn = FUNCS[n.name] ?? FUNCS[FN_EN_FROM_DE[n.name] ?? ''];
      if (!fn) return ERR.name();
      try { return fn(n.args, ctx); } catch (e) { return e instanceof CellError ? e : ERR.value(); }
    }
  }
}

function cmpVal(a: Scalar, b: Scalar): number {
  const ta = typeof a, tb = typeof b;
  if (a === null) a = tb === 'string' ? '' : tb === 'boolean' ? false : 0;
  if (b === null) b = ta === 'string' ? '' : ta === 'boolean' ? false : 0;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b, undefined, { sensitivity: 'accent' });
  if (typeof a === 'boolean' && typeof b === 'boolean') return (a ? 1 : 0) - (b ? 1 : 0);
  // numbers < text < booleans
  const rank = (v: Scalar) => (typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2);
  return rank(a) - rank(b);
}
function compare(a: Scalar, b: Scalar, op: string): boolean {
  const c = cmpVal(a, b);
  switch (op) {
    case '=': return c === 0;
    case '<>': return c !== 0;
    case '<': return c < 0;
    case '>': return c > 0;
    case '<=': return c <= 0;
    default: return c >= 0;
  }
}

// ------------------------------------------------------------------ function helpers
type Fn = (args: Node[], ctx: Ctx) => Value;
const ev = (n: Node | undefined, ctx: Ctx): Value => (n ? evalNode(n, ctx) : null);
const evS = (n: Node | undefined, ctx: Ctx): Scalar => scalar(ev(n, ctx));
function evN(n: Node | undefined, ctx: Ctx, def?: number): number {
  if (!n || (n.k === 'lit' && n.v === null)) { if (def !== undefined) return def; }
  const v = toNum(evS(n, ctx));
  if (isErr(v)) throw v;
  return v;
}
function evStr(n: Node | undefined, ctx: Ctx): string {
  const v = evS(n, ctx);
  if (isErr(v)) throw v;
  return toStr(v);
}
/** numbers from all arguments; text and booleans inside ranges are ignored (like Excel) */
function nums(args: Node[], ctx: Ctx): number[] {
  const out: number[] = [];
  for (const a of args) {
    const v = ev(a, ctx);
    if (Array.isArray(v)) {
      for (const x of v.flat()) { if (isErr(x)) throw x; if (typeof x === 'number') out.push(x); }
    } else {
      if (isErr(v)) throw v;
      if (v === null) continue;
      const n = toNum(v);
      if (isErr(n)) throw n;
      out.push(n);
    }
  }
  return out;
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
function matrix(n: Node, ctx: Ctx): Scalar[][] {
  const v = ev(n, ctx);
  return Array.isArray(v) ? v : [[v]];
}

/** criteria like ">5", "<>x", "a*" */
function criteria(c: Scalar): (v: Scalar) => boolean {
  if (typeof c === 'number' || typeof c === 'boolean') return (v) => v === c || (typeof v === 'string' && toNum(v) === c);
  const s = toStr(c);
  const m = /^(<=|>=|<>|<|>|=)?(.*)$/s.exec(s)!;
  const op = m[1] ?? '=';
  const rhsRaw = m[2];
  const rhsNum = rhsRaw !== '' && !isNaN(Number(rhsRaw.replace(',', '.'))) ? Number(rhsRaw.replace(',', '.')) : null;
  if (rhsNum !== null) return (v) => { const n = typeof v === 'number' ? v : null; return n !== null && compare(n, rhsNum, op); };
  if ((op === '=' || op === '<>') && /[*?]/.test(rhsRaw)) {
    const re = new RegExp('^' + rhsRaw.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
    return (v) => (op === '=') === re.test(toStr(v));
  }
  return (v) => compare(v === null ? '' : typeof v === 'number' ? toStr(v) : v, rhsRaw, op);
}

function lookupIndex(needle: Scalar, list: Scalar[], approx: boolean): number {
  if (!approx) {
    const crit = typeof needle === 'string' && /[*?]/.test(needle) ? criteria(needle) : null;
    return list.findIndex((v) => (crit ? crit(v) : cmpVal(v, needle) === 0 && typeof v === typeof needle));
  }
  let best = -1;
  for (let i = 0; i < list.length; i++) {
    if (list[i] === null) continue;
    if (cmpVal(list[i], needle) <= 0) best = i; else break;
  }
  return best;
}

function roundTo(x: number, d: number, mode: 'round' | 'up' | 'down') {
  const f = Math.pow(10, d);
  const v = x * f;
  const r = mode === 'round' ? Math.sign(v) * Math.round(Math.abs(v) + 1e-9) : mode === 'up' ? Math.sign(v) * Math.ceil(Math.abs(v) - 1e-9) : Math.sign(v) * Math.floor(Math.abs(v) + 1e-9);
  return r / f;
}

function dateParts(n: number) { const d = serialToDate(n); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), wd: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() }; }

import { formatValue } from './format';

const FUNCS: Record<string, Fn> = {
  SUM: (a, c) => sum(nums(a, c)),
  AVERAGE: (a, c) => { const n = nums(a, c); return n.length ? sum(n) / n.length : ERR.div0(); },
  MIN: (a, c) => { const n = nums(a, c); return n.length ? Math.min(...n) : 0; },
  MAX: (a, c) => { const n = nums(a, c); return n.length ? Math.max(...n) : 0; },
  COUNT: (a, c) => { let k = 0; for (const x of a) for (const v of flat(ev(x, c))) if (typeof v === 'number') k++; return k; },
  COUNTA: (a, c) => { let k = 0; for (const x of a) for (const v of flat(ev(x, c))) if (v !== null && v !== '') k++; return k; },
  COUNTBLANK: (a, c) => flat(ev(a[0], c)).filter((v) => v === null || v === '').length,
  PRODUCT: (a, c) => nums(a, c).reduce((x, y) => x * y, 1),
  MEDIAN: (a, c) => { const n = nums(a, c).sort((x, y) => x - y); if (!n.length) return ERR.num(); const m = n.length >> 1; return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2; },
  MODE: (a, c) => { const n = nums(a, c); const cnt = new Map<number, number>(); let best: number | null = null, bc = 1; for (const x of n) { const k = (cnt.get(x) ?? 0) + 1; cnt.set(x, k); if (k > bc) { bc = k; best = x; } } return best ?? ERR.na(); },
  STDEV: (a, c) => { const n = nums(a, c); if (n.length < 2) return ERR.div0(); const m = sum(n) / n.length; return Math.sqrt(sum(n.map((x) => (x - m) ** 2)) / (n.length - 1)); },
  VAR: (a, c) => { const n = nums(a, c); if (n.length < 2) return ERR.div0(); const m = sum(n) / n.length; return sum(n.map((x) => (x - m) ** 2)) / (n.length - 1); },
  LARGE: (a, c) => { const n = nums([a[0]], c).sort((x, y) => y - x); const k = evN(a[1], c); return n[k - 1] ?? ERR.num(); },
  SMALL: (a, c) => { const n = nums([a[0]], c).sort((x, y) => x - y); const k = evN(a[1], c); return n[k - 1] ?? ERR.num(); },
  RANK: (a, c) => { const x = evN(a[0], c); const n = nums([a[1]], c); const asc = evN(a[2], c, 0) !== 0; return 1 + n.filter((y) => (asc ? y < x : y > x)).length; },
  SUMPRODUCT: (a, c) => { const ms = a.map((x) => flat(ev(x, c))); let s = 0; for (let i = 0; i < ms[0].length; i++) { let p = 1; for (const m of ms) { const v = m[i]; p *= typeof v === 'number' ? v : 0; } s += p; } return s; },

  COUNTIF: (a, c) => { const f = criteria(evS(a[1], c)); return flat(ev(a[0], c)).filter(f).length; },
  SUMIF: (a, c) => {
    const range = flat(ev(a[0], c)); const f = criteria(evS(a[1], c)); const sr = a[2] ? flat(ev(a[2], c)) : range;
    let s = 0; range.forEach((v, i) => { if (f(v) && typeof sr[i] === 'number') s += sr[i] as number; }); return s;
  },
  AVERAGEIF: (a, c) => {
    const range = flat(ev(a[0], c)); const f = criteria(evS(a[1], c)); const sr = a[2] ? flat(ev(a[2], c)) : range;
    const vals: number[] = []; range.forEach((v, i) => { if (f(v) && typeof sr[i] === 'number') vals.push(sr[i] as number); });
    return vals.length ? sum(vals) / vals.length : ERR.div0();
  },
  COUNTIFS: (a, c) => {
    const pairs: [Scalar[], (v: Scalar) => boolean][] = [];
    for (let i = 0; i < a.length; i += 2) pairs.push([flat(ev(a[i], c)), criteria(evS(a[i + 1], c))]);
    let k = 0; for (let i = 0; i < pairs[0][0].length; i++) if (pairs.every(([r, f]) => f(r[i]))) k++; return k;
  },
  SUMIFS: (a, c) => {
    const sr = flat(ev(a[0], c)); const pairs: [Scalar[], (v: Scalar) => boolean][] = [];
    for (let i = 1; i < a.length; i += 2) pairs.push([flat(ev(a[i], c)), criteria(evS(a[i + 1], c))]);
    let s = 0; for (let i = 0; i < sr.length; i++) if (pairs.every(([r, f]) => f(r[i])) && typeof sr[i] === 'number') s += sr[i] as number; return s;
  },

  IF: (a, c) => { const t = toBool(evS(a[0], c)); if (isErr(t)) return t; return t ? (a[1] ? ev(a[1], c) : true) : (a[2] ? ev(a[2], c) : false); },
  IFS: (a, c) => { for (let i = 0; i < a.length; i += 2) { const t = toBool(evS(a[i], c)); if (isErr(t)) return t; if (t) return ev(a[i + 1], c); } return ERR.na(); },
  IFERROR: (a, c) => { const v = ev(a[0], c); return isErr(scalar(v)) ? ev(a[1], c) : v; },
  AND: (a, c) => { for (const x of a) for (const v of flat(ev(x, c))) { if (v === null) continue; const b = toBool(v); if (isErr(b)) return b; if (!b) return false; } return true; },
  OR: (a, c) => { for (const x of a) for (const v of flat(ev(x, c))) { if (v === null) continue; const b = toBool(v); if (isErr(b)) return b; if (b) return true; } return false; },
  XOR: (a, c) => { let k = 0; for (const x of a) for (const v of flat(ev(x, c))) if (toBool(v) === true) k++; return k % 2 === 1; },
  NOT: (a, c) => { const b = toBool(evS(a[0], c)); return isErr(b) ? b : !b; },
  TRUE: () => true,
  FALSE: () => false,
  CHOOSE: (a, c) => { const i = Math.floor(evN(a[0], c)); return i >= 1 && i < a.length ? ev(a[i], c) : ERR.value(); },

  ROUND: (a, c) => roundTo(evN(a[0], c), evN(a[1], c, 0), 'round'),
  ROUNDUP: (a, c) => roundTo(evN(a[0], c), evN(a[1], c, 0), 'up'),
  ROUNDDOWN: (a, c) => roundTo(evN(a[0], c), evN(a[1], c, 0), 'down'),
  TRUNC: (a, c) => roundTo(evN(a[0], c), evN(a[1], c, 0), 'down'),
  INT: (a, c) => Math.floor(evN(a[0], c)),
  ABS: (a, c) => Math.abs(evN(a[0], c)),
  SIGN: (a, c) => Math.sign(evN(a[0], c)),
  SQRT: (a, c) => { const x = evN(a[0], c); return x < 0 ? ERR.num() : Math.sqrt(x); },
  POWER: (a, c) => Math.pow(evN(a[0], c), evN(a[1], c)),
  EXP: (a, c) => Math.exp(evN(a[0], c)),
  LN: (a, c) => { const x = evN(a[0], c); return x <= 0 ? ERR.num() : Math.log(x); },
  LOG: (a, c) => { const x = evN(a[0], c); const b = evN(a[1], c, 10); return x <= 0 ? ERR.num() : Math.log(x) / Math.log(b); },
  LOG10: (a, c) => { const x = evN(a[0], c); return x <= 0 ? ERR.num() : Math.log10(x); },
  SIN: (a, c) => Math.sin(evN(a[0], c)),
  COS: (a, c) => Math.cos(evN(a[0], c)),
  TAN: (a, c) => Math.tan(evN(a[0], c)),
  MOD: (a, c) => { const x = evN(a[0], c), y = evN(a[1], c); return y === 0 ? ERR.div0() : x - y * Math.floor(x / y); },
  PI: () => Math.PI,
  RAND: () => Math.random(),
  RANDBETWEEN: (a, c) => { const lo = Math.ceil(evN(a[0], c)), hi = Math.floor(evN(a[1], c)); return lo + Math.floor(Math.random() * (hi - lo + 1)); },
  CEILING: (a, c) => { const x = evN(a[0], c), s = evN(a[1], c, 1); return s === 0 ? 0 : Math.ceil(x / s - 1e-12) * s; },
  FLOOR: (a, c) => { const x = evN(a[0], c), s = evN(a[1], c, 1); return s === 0 ? ERR.div0() : Math.floor(x / s + 1e-12) * s; },
  PMT: (a, c) => { const r = evN(a[0], c), n = evN(a[1], c), pv = evN(a[2], c), fv = evN(a[3], c, 0), t = evN(a[4], c, 0); if (r === 0) return -(pv + fv) / n; const q = Math.pow(1 + r, n); return -(r * (pv * q + fv)) / ((1 + r * t) * (q - 1)); },
  FV: (a, c) => { const r = evN(a[0], c), n = evN(a[1], c), pmt = evN(a[2], c), pv = evN(a[3], c, 0), t = evN(a[4], c, 0); if (r === 0) return -(pv + pmt * n); const q = Math.pow(1 + r, n); return -(pv * q + (pmt * (1 + r * t) * (q - 1)) / r); },
  PV: (a, c) => { const r = evN(a[0], c), n = evN(a[1], c), pmt = evN(a[2], c), fv = evN(a[3], c, 0), t = evN(a[4], c, 0); if (r === 0) return -(fv + pmt * n); const q = Math.pow(1 + r, n); return -(fv + (pmt * (1 + r * t) * (q - 1)) / r) / q; },

  VLOOKUP: (a, c) => {
    const needle = evS(a[0], c); const m = matrix(a[1], c); const col = Math.floor(evN(a[2], c)); const approx = a[3] ? toBool(evS(a[3], c)) === true : true;
    if (col < 1 || col > (m[0]?.length ?? 0)) return ERR.ref();
    const i = lookupIndex(needle, m.map((r) => r[0]), approx); return i < 0 ? ERR.na() : m[i][col - 1];
  },
  HLOOKUP: (a, c) => {
    const needle = evS(a[0], c); const m = matrix(a[1], c); const row = Math.floor(evN(a[2], c)); const approx = a[3] ? toBool(evS(a[3], c)) === true : true;
    if (row < 1 || row > m.length) return ERR.ref();
    const i = lookupIndex(needle, m[0], approx); return i < 0 ? ERR.na() : m[row - 1][i];
  },
  XLOOKUP: (a, c) => {
    const needle = evS(a[0], c); const look = flat(ev(a[1], c)); const ret = matrix(a[2], c);
    const i = lookupIndex(needle, look, false);
    if (i < 0) return a[3] ? ev(a[3], c) : ERR.na();
    return ret.length === 1 ? ret[0][i] : ret[i][0];
  },
  INDEX: (a, c) => {
    const m = matrix(a[0], c); let r = Math.floor(evN(a[1], c, 1)), col = Math.floor(evN(a[2], c, 1));
    if (m.length === 1 && a.length === 2) { col = r; r = 1; }
    return m[r - 1]?.[col - 1] ?? ERR.ref();
  },
  MATCH: (a, c) => {
    const needle = evS(a[0], c); const list = flat(ev(a[1], c)); const type = evN(a[2], c, 1);
    let i: number;
    if (type === 0) i = lookupIndex(needle, list, false);
    else if (type > 0) i = lookupIndex(needle, list, true);
    else { i = -1; for (let k = 0; k < list.length; k++) if (cmpVal(list[k], needle) >= 0) i = k; else break; }
    return i < 0 ? ERR.na() : i + 1;
  },
  ROWS: (a, c) => matrix(a[0], c).length,
  COLUMNS: (a, c) => matrix(a[0], c)[0]?.length ?? 0,
  ROW: (a) => (a[0] && (a[0].k === 'ref' || a[0].k === 'range') ? (a[0].k === 'ref' ? a[0].r : a[0].r1) + 1 : ERR.value()),
  COLUMN: (a) => (a[0] && (a[0].k === 'ref' || a[0].k === 'range') ? (a[0].k === 'ref' ? a[0].c : a[0].c1) + 1 : ERR.value()),

  CONCAT: (a, c) => a.map((x) => flat(ev(x, c)).map(toStr).join('')).join(''),
  CONCATENATE: (a, c) => a.map((x) => evStr(x, c)).join(''),
  TEXTJOIN: (a, c) => { const d = evStr(a[0], c); const skip = toBool(evS(a[1], c)) === true; const parts: string[] = []; for (const x of a.slice(2)) for (const v of flat(ev(x, c))) { const s = toStr(v); if (!skip || s !== '') parts.push(s); } return parts.join(d); },
  LEFT: (a, c) => evStr(a[0], c).slice(0, evN(a[1], c, 1)),
  RIGHT: (a, c) => { const s = evStr(a[0], c); const n = evN(a[1], c, 1); return n <= 0 ? '' : s.slice(-n); },
  MID: (a, c) => evStr(a[0], c).substr(evN(a[1], c) - 1, evN(a[2], c)),
  LEN: (a, c) => evStr(a[0], c).length,
  UPPER: (a, c) => evStr(a[0], c).toLocaleUpperCase(),
  LOWER: (a, c) => evStr(a[0], c).toLocaleLowerCase(),
  PROPER: (a, c) => evStr(a[0], c).toLocaleLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_m, p, ch) => p + ch.toLocaleUpperCase()),
  TRIM: (a, c) => evStr(a[0], c).trim().replace(/ {2,}/g, ' '),
  SUBSTITUTE: (a, c) => {
    const s = evStr(a[0], c), from = evStr(a[1], c), to = evStr(a[2], c);
    if (!from) return s;
    if (!a[3]) return s.split(from).join(to);
    const nth = evN(a[3], c); let k = 0;
    return s.replace(new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), (m) => (++k === nth ? to : m));
  },
  REPLACE: (a, c) => { const s = evStr(a[0], c); const st = evN(a[1], c) - 1; const n = evN(a[2], c); return s.slice(0, st) + evStr(a[3], c) + s.slice(st + n); },
  FIND: (a, c) => { const i = evStr(a[1], c).indexOf(evStr(a[0], c), evN(a[2], c, 1) - 1); return i < 0 ? ERR.value() : i + 1; },
  SEARCH: (a, c) => { const i = evStr(a[1], c).toLowerCase().indexOf(evStr(a[0], c).toLowerCase(), evN(a[2], c, 1) - 1); return i < 0 ? ERR.value() : i + 1; },
  REPT: (a, c) => evStr(a[0], c).repeat(Math.max(0, evN(a[1], c))),
  EXACT: (a, c) => evStr(a[0], c) === evStr(a[1], c),
  VALUE: (a, c) => { const v = evS(a[0], c); return typeof v === 'number' ? v : toNum(String(v ?? '').replace(/\s/g, '')); },
  TEXT: (a, c) => { const v = evS(a[0], c); if (isErr(v)) return v; return formatValue(v, evStr(a[1], c), 'en'); },
  CHAR: (a, c) => String.fromCharCode(evN(a[0], c)),
  CODE: (a, c) => evStr(a[0], c).charCodeAt(0) || ERR.value(),
  FIXED: (a, c) => evN(a[0], c).toFixed(evN(a[1], c, 2)),
  DOLLAR: (a, c) => formatValue(evN(a[0], c), '#,##0.00 "€"', 'de'),

  TODAY: (_a, c) => Math.floor(c.now),
  NOW: (_a, c) => c.now,
  DATE: (a, c) => dateToSerial(evN(a[0], c), evN(a[1], c), evN(a[2], c)),
  TIME: (a, c) => (evN(a[0], c) * 3600 + evN(a[1], c) * 60 + evN(a[2], c)) / 86400,
  YEAR: (a, c) => dateParts(evN(a[0], c)).y,
  MONTH: (a, c) => dateParts(evN(a[0], c)).m,
  DAY: (a, c) => dateParts(evN(a[0], c)).d,
  HOUR: (a, c) => dateParts(evN(a[0], c)).h,
  MINUTE: (a, c) => dateParts(evN(a[0], c)).mi,
  SECOND: (a, c) => dateParts(evN(a[0], c)).s,
  WEEKDAY: (a, c) => { const wd = dateParts(evN(a[0], c)).wd; const t = evN(a[1], c, 1); return t === 2 ? ((wd + 6) % 7) + 1 : t === 3 ? (wd + 6) % 7 : wd + 1; },
  WEEKNUM: (a, c) => {
    const d = serialToDate(evN(a[0], c)); const t = evN(a[1], c, 1);
    if (t === 21) { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const day = x.getUTCDay() || 7; x.setUTCDate(x.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(x.getUTCFullYear(), 0, 1)); return Math.ceil(((+x - +y0) / 86400000 + 1) / 7); }
    const y0 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); return Math.floor(((+d - +y0) / 86400000 + y0.getUTCDay()) / 7) + 1;
  },
  DAYS: (a, c) => Math.floor(evN(a[0], c)) - Math.floor(evN(a[1], c)),
  EDATE: (a, c) => { const p = dateParts(evN(a[0], c)); return dateToSerial(p.y, p.m + evN(a[1], c), p.d); },
  EOMONTH: (a, c) => { const p = dateParts(evN(a[0], c)); return dateToSerial(p.y, p.m + evN(a[1], c) + 1, 0); },
  NETWORKDAYS: (a, c) => {
    let s = Math.floor(evN(a[0], c)), e = Math.floor(evN(a[1], c)); const sign = s <= e ? 1 : -1; if (sign < 0) [s, e] = [e, s];
    let k = 0; for (let d = s; d <= e; d++) { const wd = serialToDate(d).getUTCDay(); if (wd !== 0 && wd !== 6) k++; } return k * sign;
  },

  ISBLANK: (a, c) => { const v = evS(a[0], c); return v === null; },
  ISNUMBER: (a, c) => typeof evS(a[0], c) === 'number',
  ISTEXT: (a, c) => typeof evS(a[0], c) === 'string',
  ISERROR: (a, c) => isErr(evS(a[0], c)),
  ISNA: (a, c) => { const v = evS(a[0], c); return isErr(v) && v.code === '#N/A'; },
  NA: () => ERR.na(),
};

export const FUNCTION_NAMES = Object.keys(FUNCS).sort();

// ================================================================== workbook calculation
const parseCache = new Map<string, Node | CellError>();
function parsed(f: string): Node | CellError {
  let n = parseCache.get(f);
  if (!n) {
    try { n = parse(f); } catch { n = new CellError('#NAME?'); }
    if (parseCache.size > 20000) parseCache.clear();
    parseCache.set(f, n);
  }
  return n;
}

/** Computes every formula of the workbook. Returns sheet-index -> key -> value */
export function recalc(wb: Workbook, now = nowSerial()): Map<Sheet, Map<string, Scalar>> {
  const results = new Map<Sheet, Map<string, Scalar>>();
  const visiting = new Set<string>();
  for (const sh of wb.sheets) results.set(sh, new Map());
  const get = (sh: Sheet, r: number, c: number): Scalar => {
    const k = key(r, c);
    const cell = sh.cells.get(k);
    if (!cell) return null;
    if (cell.f === undefined) return cell.v ?? null;
    const res = results.get(sh)!;
    if (res.has(k)) return res.get(k)!;
    const id = wb.sheets.indexOf(sh) + '|' + k;
    if (visiting.has(id)) return ERR.cycle();
    visiting.add(id);
    const node = parsed(cell.f);
    let v: Scalar;
    if (node instanceof CellError) v = node;
    else {
      const out = evalNode(node, { wb, sheet: sh, get, now });
      v = scalar(out);
      if (typeof v === 'number' && !isFinite(v)) v = ERR.num();
    }
    visiting.delete(id);
    res.set(k, v);
    return v;
  };
  for (const sh of wb.sheets) for (const [k, cell] of sh.cells) if (cell.f !== undefined) { const i = k.indexOf(':'); get(sh, +k.slice(0, i), +k.slice(i + 1)); }
  return results;
}

export function nowSerial(): number {
  const d = new Date();
  return dateToSerial(d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
}

/** references in a formula (for highlighting while editing) */
export function formulaRefs(f: string): { sheet?: string; r1: number; c1: number; r2: number; c2: number }[] {
  try {
    const toks = tokenize(f).filter((t) => t.t !== 'ws');
    const out: { sheet?: string; r1: number; c1: number; r2: number; c2: number }[] = [];
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.t !== 'ref' || t.col) continue;
      if (toks[i + 1]?.t === ':' && toks[i + 2]?.t === 'ref') {
        const b = toks[i + 2] as Extract<Tok, { t: 'ref' }>;
        out.push({ sheet: t.sheet, r1: Math.min(t.r, b.r), c1: Math.min(t.c, b.c), r2: Math.max(t.r, b.r), c2: Math.max(t.c, b.c) });
        i += 2;
      } else out.push({ sheet: t.sheet, r1: t.r, c1: t.c, r2: t.r, c2: t.c });
    }
    return out;
  } catch { return []; }
}
