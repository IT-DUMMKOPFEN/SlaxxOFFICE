// SlaxxOFFICE – Kalkulator: number formats and input parsing
import { type Scalar, CellError, dateToSerial, serialToDate } from './model';

export interface FormatPreset { id: string; de: string; en: string; fmt: string | undefined }

export const FORMAT_PRESETS: FormatPreset[] = [
  { id: 'general', de: 'Standard', en: 'General', fmt: undefined },
  { id: 'number', de: 'Zahl (1.234,56)', en: 'Number (1,234.56)', fmt: '#,##0.00' },
  { id: 'integer', de: 'Ganzzahl (1.234)', en: 'Integer (1,234)', fmt: '#,##0' },
  { id: 'eur', de: 'Währung €', en: 'Currency €', fmt: '#,##0.00 "€"' },
  { id: 'usd', de: 'Währung $', en: 'Currency $', fmt: '"$"#,##0.00' },
  { id: 'gbp', de: 'Währung £', en: 'Currency £', fmt: '"£"#,##0.00' },
  { id: 'chf', de: 'Währung CHF', en: 'Currency CHF', fmt: '"CHF "#,##0.00' },
  { id: 'percent', de: 'Prozent (12 %)', en: 'Percent (12%)', fmt: '0%' },
  { id: 'percent2', de: 'Prozent (12,34 %)', en: 'Percent (12.34%)', fmt: '0.00%' },
  { id: 'date', de: 'Datum (06.12.2026)', en: 'Date (12/06/2026)', fmt: 'DATE' },
  { id: 'dateLong', de: 'Datum lang', en: 'Long date', fmt: 'DATELONG' },
  { id: 'iso', de: 'Datum ISO (2026-12-06)', en: 'ISO date (2026-12-06)', fmt: 'yyyy-mm-dd' },
  { id: 'time', de: 'Uhrzeit (14:30)', en: 'Time (14:30)', fmt: 'hh:mm' },
  { id: 'datetime', de: 'Datum und Uhrzeit', en: 'Date and time', fmt: 'DATETIME' },
  { id: 'sci', de: 'Wissenschaftlich (1,23E+04)', en: 'Scientific (1.23E+04)', fmt: '0.00E+00' },
  { id: 'text', de: 'Text', en: 'Text', fmt: '@' },
];

/** language dependent placeholders -> real format codes */
export function resolveFormat(fmt: string | undefined, lang: 'de' | 'en'): string | undefined {
  if (fmt === 'DATE') return lang === 'de' ? 'dd.mm.yyyy' : 'mm/dd/yyyy';
  if (fmt === 'DATELONG') return lang === 'de' ? 'd. mmmm yyyy' : 'mmmm d, yyyy';
  if (fmt === 'DATETIME') return lang === 'de' ? 'dd.mm.yyyy hh:mm' : 'mm/dd/yyyy hh:mm';
  return fmt;
}

const MONTHS = {
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const DAYS = {
  de: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

export function isDateFormat(fmt: string | undefined): boolean {
  if (!fmt) return false;
  if (fmt === 'DATE' || fmt === 'DATELONG' || fmt === 'DATETIME') return true;
  const f = fmt.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
  return /[dy]|m{3,}|h|s/i.test(f) && !/[#0]/.test(f.replace(/0+(?=\s*$)/, ''));
}

function sep(lang: 'de' | 'en') { return lang === 'de' ? { dec: ',', grp: '.' } : { dec: '.', grp: ',' }; }

function general(v: number, lang: 'de' | 'en'): string {
  if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v).replace('.', sep(lang).dec);
  const abs = Math.abs(v);
  let s: string;
  if (abs !== 0 && (abs >= 1e11 || abs < 1e-9)) s = v.toExponential(5).replace(/\.?0+e/, 'E').replace('e', 'E');
  else s = String(parseFloat(v.toPrecision(10)));
  return s.replace('.', sep(lang).dec);
}

function formatNumberPart(v: number, section: string, lang: 'de' | 'en'): string {
  const { dec, grp } = sep(lang);
  // literal text and currency outside the digit pattern
  const m = /^(.*?)([#0,.]*[#0][#0,.]*)(.*)$/s.exec(section);
  if (!m) return section.replace(/"/g, '');
  const unq = (x: string) => x.replace(/"([^"]*)"/g, '$1').replace(/\\(.)/g, '$1').replace(/[_*]./g, '');
  const prefix = unq(m[1]), pattern = m[2], suffix = unq(m[3]);
  const decIdx = pattern.indexOf('.');
  const intPat = decIdx >= 0 ? pattern.slice(0, decIdx) : pattern;
  const decPat = decIdx >= 0 ? pattern.slice(decIdx + 1) : '';
  const decimals = (decPat.match(/[0#]/g) || []).length;
  const minDec = (decPat.match(/0/g) || []).length;
  const grouping = intPat.includes(',');
  const minInt = (intPat.match(/0/g) || []).length;
  let s = Math.abs(v).toFixed(decimals);
  let [ip, dp = ''] = s.split('.');
  if (decimals > minDec) dp = dp.replace(new RegExp(`0{1,${decimals - minDec}}$`), '');
  ip = ip.padStart(minInt, '0');
  if (ip === '0' && minInt === 0) ip = '';
  if (grouping) ip = ip.replace(/\B(?=(\d{3})+(?!\d))/g, grp);
  return prefix + ip + (dp ? dec + dp : '') + suffix;
}

function formatDate(serial: number, fmt: string, lang: 'de' | 'en'): string {
  const d = serialToDate(serial);
  const Y = d.getUTCFullYear(), M = d.getUTCMonth(), D = d.getUTCDate(), h = d.getUTCHours(), mi = d.getUTCMinutes(), s = d.getUTCSeconds();
  const ampm = /am\/pm/i.test(fmt);
  const tokens = fmt.match(/"[^"]*"|\\.|yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|hh|h|ss|s|am\/pm|./gi) ?? [];
  let out = '';
  tokens.forEach((t, i) => {
    const lt = t.toLowerCase();
    // "m" after h or before s means minutes
    const prev = tokens.slice(0, i).reverse().find((x) => /[a-z]/i.test(x))?.toLowerCase() ?? '';
    const next = tokens.slice(i + 1).find((x) => /[a-z]/i.test(x))?.toLowerCase() ?? '';
    const isMin = (lt === 'm' || lt === 'mm') && (prev.startsWith('h') || next.startsWith('s'));
    if (t.startsWith('"')) out += t.slice(1, -1);
    else if (t.startsWith('\\')) out += t.slice(1);
    else if (lt === 'yyyy') out += Y;
    else if (lt === 'yy') out += String(Y).slice(-2);
    else if (lt === 'mmmm') out += MONTHS[lang][M];
    else if (lt === 'mmm') out += MONTHS[lang][M].slice(0, 3);
    else if (lt === 'mm') out += isMin ? String(mi).padStart(2, '0') : String(M + 1).padStart(2, '0');
    else if (lt === 'm') out += isMin ? mi : M + 1;
    else if (lt === 'dddd') out += DAYS[lang][d.getUTCDay()];
    else if (lt === 'ddd') out += DAYS[lang][d.getUTCDay()].slice(0, lang === 'de' ? 2 : 3);
    else if (lt === 'dd') out += String(D).padStart(2, '0');
    else if (lt === 'd') out += D;
    else if (lt === 'hh') out += String(ampm ? ((h + 11) % 12) + 1 : h).padStart(2, '0');
    else if (lt === 'h') out += ampm ? ((h + 11) % 12) + 1 : h;
    else if (lt === 'ss') out += String(s).padStart(2, '0');
    else if (lt === 's') out += s;
    else if (lt === 'am/pm') out += h < 12 ? 'AM' : 'PM';
    else if (t === '[' || t === ']' || t === '$' || t === '-') { /* locale codes */ }
    else out += t;
  });
  return out;
}

/** Display text of a value with an (Excel-style) format code */
export function formatValue(v: Scalar, fmtRaw: string | undefined, lang: 'de' | 'en'): string {
  if (v === null) return '';
  if (v instanceof CellError) return v.code;
  if (typeof v === 'boolean') return lang === 'de' ? (v ? 'WAHR' : 'FALSCH') : v ? 'TRUE' : 'FALSE';
  if (typeof v === 'string') return v;
  const fmt0 = resolveFormat(fmtRaw, lang);
  if (!fmt0 || /^general$/i.test(fmt0) || fmt0 === 'Standard') return general(v, lang);
  if (fmt0 === '@') return general(v, lang);
  // sections: positive;negative;zero
  const sections = fmt0.replace(/\[[^\]]*\]/g, (m) => (/^\[\$/.test(m) ? m.replace(/^\[\$([^-\]]*).*\]$/, '"$1"') : '')).split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  let section = sections[0];
  let value = v;
  if (v < 0 && sections[1] !== undefined) { section = sections[1]; value = -v; }
  else if (v === 0 && sections[2] !== undefined) section = sections[2];
  if (isDateFormat(section)) return formatDate(value, section, lang);
  if (/%/.test(section)) return (value < 0 ? '-' : '') + formatNumberPart(Math.abs(value) * 100, section, lang);
  if (/E\+/i.test(section)) {
    const dm = /\.(0+)E/i.exec(section);
    const s = Math.abs(value).toExponential(dm ? dm[1].length : 0).replace('e', 'E').replace(/E([+-])(\d)$/, 'E$10$2');
    return (value < 0 ? '-' : '') + s.replace('.', sep(lang).dec);
  }
  if (!/[#0]/.test(section)) return section.replace(/"/g, '');
  return (value < 0 && sections[1] === undefined ? '-' : '') + formatNumberPart(value, section, lang);
}

/** what the user sees in the edit line for a literal value */
export function editText(v: Scalar, fmt: string | undefined, lang: 'de' | 'en'): string {
  if (v === null) return '';
  if (typeof v === 'number') {
    if (isDateFormat(fmt)) {
      const hasTime = !Number.isInteger(v);
      const df = lang === 'de' ? 'dd.mm.yyyy' : 'mm/dd/yyyy';
      if (Number.isInteger(v)) return formatDate(v, df, lang);
      return v < 1 ? formatDate(v, 'hh:mm:ss', lang) : formatDate(v, df + (hasTime ? ' hh:mm' : ''), lang);
    }
    if (fmt && /%/.test(fmt)) return general(Math.round(v * 100 * 1e10) / 1e10, lang) + '%';
    return general(v, lang);
  }
  if (typeof v === 'boolean') return formatValue(v, undefined, lang);
  if (v instanceof CellError) return v.code;
  return v;
}

export interface ParsedInput { v?: Scalar; f?: string; fmt?: string }

/** Interpret what the user typed into a cell */
export function parseInput(text: string, lang: 'de' | 'en', currentFmt?: string): ParsedInput {
  if (text === '') return { v: null };
  if (text.startsWith("'")) return { v: text.slice(1) };
  if (currentFmt === '@') return { v: text };
  if (text.startsWith('=') && text.length > 1) return { f: text.slice(1) };
  const t = text.trim();
  const up = t.toUpperCase();
  if (up === 'TRUE' || up === 'WAHR') return { v: true };
  if (up === 'FALSE' || up === 'FALSCH') return { v: false };
  const { dec, grp } = sep(lang);
  const esc = (c: string) => '\\' + c;
  // number with optional grouping, currency and percent
  const numRe = new RegExp(`^([-+]?)\\s*([$£€]|CHF\\s?)?\\s*(\\d{1,3}(?:${esc(grp)}\\d{3})+|\\d+)?(?:${esc(dec)}(\\d+))?\\s*(%|€|EUR|\\$|£|CHF)?$`, 'i');
  let m = numRe.exec(t);
  // also accept the other decimal separator if unambiguous (e.g. "3.5" in German)
  if (!m && lang === 'de' && /^[-+]?\d+\.\d+$/.test(t) && !/^\d{1,3}\.\d{3}$/.test(t)) m = numRe.exec(t.replace('.', ','));
  if (m && (m[3] || m[4])) {
    const n = parseFloat((m[3] ?? '0').split(grp).join('') + '.' + (m[4] ?? '0')) * (m[1] === '-' ? -1 : 1);
    const cur = (m[2] ?? m[5] ?? '').trim().toUpperCase();
    const decimals = m[4] ? Math.min(m[4].length, 4) : 0;
    if (m[5] === '%') return { v: n / 100, fmt: currentFmt && /%/.test(currentFmt) ? currentFmt : decimals ? '0.' + '0'.repeat(decimals) + '%' : '0%' };
    if (cur === '€' || cur === 'EUR') return { v: n, fmt: '#,##0.00 "€"' };
    if (cur === '$') return { v: n, fmt: '"$"#,##0.00' };
    if (cur === '£') return { v: n, fmt: '"£"#,##0.00' };
    if (cur === 'CHF') return { v: n, fmt: '"CHF "#,##0.00' };
    if ((m[3] ?? '').includes(grp) && !currentFmt) return { v: n, fmt: decimals ? '#,##0.' + '0'.repeat(decimals) : '#,##0' };
    return { v: n };
  }
  if (/^[-+]?\d+(?:[.,]\d+)?[eE][-+]?\d+$/.test(t)) return { v: parseFloat(t.replace(',', '.')), fmt: currentFmt };
  // dates and times
  let d: RegExpExecArray | null;
  const keepFmt = (def: string) => (isDateFormat(currentFmt) ? currentFmt : def);
  if ((d = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})?(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(t))) {
    const y = d[3] ? (d[3].length === 2 ? 2000 + +d[3] : +d[3]) : new Date().getFullYear();
    const time = d[4] !== undefined;
    return { v: dateToSerial(y, +d[2], +d[1], +(d[4] ?? 0), +(d[5] ?? 0), +(d[6] ?? 0)), fmt: keepFmt(time ? 'DATETIME' : 'DATE') };
  }
  if ((d = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(t))) {
    return { v: dateToSerial(+d[1], +d[2], +d[3], +(d[4] ?? 0), +(d[5] ?? 0), +(d[6] ?? 0)), fmt: keepFmt(d[4] ? 'DATETIME' : 'yyyy-mm-dd') };
  }
  if (lang === 'en' && (d = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(t))) {
    const y = d[3].length === 2 ? 2000 + +d[3] : +d[3];
    return { v: dateToSerial(y, +d[1], +d[2], +(d[4] ?? 0), +(d[5] ?? 0)), fmt: keepFmt(d[4] ? 'DATETIME' : 'DATE') };
  }
  if ((d = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(t)) && +d[1] < 48 && +d[2] < 60) {
    return { v: (+d[1] * 3600 + +d[2] * 60 + +(d[3] ?? 0)) / 86400, fmt: d[3] ? 'hh:mm:ss' : 'hh:mm' };
  }
  return { v: text };
}
