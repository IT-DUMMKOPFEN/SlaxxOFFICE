// SlaxxOFFICE – text transformations (pure functions, used by the Text Editor)

const WORD_START = /(^|[^\p{L}\p{N}'’])(\p{L})/gu;

export const upper = (s: string) => s.toLocaleUpperCase();
export const lower = (s: string) => s.toLocaleLowerCase();

/** "hello world. how are you?" -> "Hello world. How are you?" */
export function sentence(s: string): string {
  return s
    .toLocaleLowerCase()
    .replace(/(^\s*|[.!?…]\s+|\n\s*)(\p{L})/gu, (_m, pre: string, ch: string) => pre + ch.toLocaleUpperCase());
}

/** "hello big world" -> "Hello Big World" */
export function title(s: string): string {
  return s.toLocaleLowerCase().replace(WORD_START, (_m, pre: string, ch: string) => pre + ch.toLocaleUpperCase());
}

export function toggle(s: string): string {
  let out = '';
  for (const ch of s) {
    const up = ch.toLocaleUpperCase();
    out += ch === up ? ch.toLocaleLowerCase() : up;
  }
  return out;
}

function words(s: string): string[] {
  return s
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** applied per line so that multi-line selections keep their structure */
function perLine(s: string, f: (line: string) => string) {
  return s.split('\n').map(f).join('\n');
}

export const camel = (s: string) =>
  perLine(s, (l) => words(l).map((w, i) => (i ? w[0].toLocaleUpperCase() + w.slice(1).toLocaleLowerCase() : w.toLocaleLowerCase())).join(''));
export const snake = (s: string) => perLine(s, (l) => words(l).map((w) => w.toLocaleLowerCase()).join('_'));
export const kebab = (s: string) => perLine(s, (l) => words(l).map((w) => w.toLocaleLowerCase()).join('-'));

// ------------------------------------------------------------------ line operations
const collator = new Intl.Collator(undefined, { numeric: true });

export type LineOp = 'sortAsc' | 'sortDesc' | 'sortNum' | 'uniq' | 'removeEmpty' | 'trimTrailing' | 'trim' | 'reverse' | 'shuffle' | 'join';

export function lineOp(op: LineOp, text: string): string {
  const lines = text.split('\n');
  switch (op) {
    case 'sortAsc': return [...lines].sort(collator.compare).join('\n');
    case 'sortDesc': return [...lines].sort((a, b) => collator.compare(b, a)).join('\n');
    case 'sortNum': {
      const num = (l: string) => {
        const m = /-?\d+(?:[.,]\d+)?/.exec(l);
        return m ? parseFloat(m[0].replace(',', '.')) : Number.POSITIVE_INFINITY;
      };
      return [...lines].sort((a, b) => num(a) - num(b) || collator.compare(a, b)).join('\n');
    }
    case 'uniq': {
      const seen = new Set<string>();
      return lines.filter((l) => (seen.has(l) ? false : (seen.add(l), true))).join('\n');
    }
    case 'removeEmpty': return lines.filter((l) => l.trim() !== '').join('\n');
    case 'trimTrailing': return lines.map((l) => l.replace(/[ \t]+$/, '')).join('\n');
    case 'trim': return lines.map((l) => l.trim()).join('\n');
    case 'reverse': return [...lines].reverse().join('\n');
    case 'shuffle': {
      const a = [...lines];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a.join('\n');
    }
    case 'join': return lines.map((l, i) => (i ? l.trim() : l.replace(/\s+$/, ''))).filter((l, i) => i === 0 || l !== '').join(' ');
  }
}

export function tabsToSpaces(text: string, size: number): string {
  return text
    .split('\n')
    .map((line) => {
      let out = '';
      for (const ch of line) {
        if (ch === '\t') out += ' '.repeat(size - (out.length % size));
        else out += ch;
      }
      return out;
    })
    .join('\n');
}

/** leading spaces only, so alignment inside lines stays intact */
export function spacesToTabs(text: string, size: number): string {
  return text
    .split('\n')
    .map((line) => {
      const m = /^[ \t]*/.exec(line)![0];
      let col = 0;
      for (const ch of m) col = ch === '\t' ? col + size - (col % size) : col + 1;
      return '\t'.repeat(Math.floor(col / size)) + ' '.repeat(col % size) + line.slice(m.length);
    })
    .join('\n');
}

// ------------------------------------------------------------------ statistics
export function countWords(s: string): number {
  const m = s.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu);
  return m ? m.length : 0;
}
