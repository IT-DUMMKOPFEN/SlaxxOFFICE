// SlaxxOFFICE – text encodings and line endings

export type Encoding = 'utf-8' | 'utf-8-bom' | 'utf-16le' | 'utf-16be' | 'windows-1252' | 'iso-8859-1' | 'iso-8859-15' | 'macintosh' | 'ibm850';
export type Eol = 'LF' | 'CRLF' | 'CR';

export const ENCODINGS: { id: Encoding; name: string }[] = [
  { id: 'utf-8', name: 'UTF-8' },
  { id: 'utf-8-bom', name: 'UTF-8 mit BOM / with BOM' },
  { id: 'utf-16le', name: 'UTF-16 LE' },
  { id: 'utf-16be', name: 'UTF-16 BE' },
  { id: 'windows-1252', name: 'Windows-1252 (ANSI)' },
  { id: 'iso-8859-1', name: 'ISO-8859-1 (Latin-1)' },
  { id: 'iso-8859-15', name: 'ISO-8859-15 (Latin-9, €)' },
  { id: 'macintosh', name: 'Mac OS Roman' },
  { id: 'ibm850', name: 'DOS (CP850)' },
];

export interface Decoded { text: string; encoding: Encoding; eol: Eol }

function detectEol(s: string): Eol {
  const crlf = (s.match(/\r\n/g) || []).length;
  const lf = (s.match(/(?<!\r)\n/g) || []).length;
  const cr = (s.match(/\r(?!\n)/g) || []).length;
  if (crlf >= lf && crlf >= cr && crlf > 0) return 'CRLF';
  if (cr > lf) return 'CR';
  return 'LF';
}

// CP850 is not in TextDecoder: upper half table
const CP850_HI =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ';

function decodeWith(bytes: Uint8Array, enc: Encoding): string {
  if (enc === 'ibm850') {
    let s = '';
    for (const b of bytes) s += b < 128 ? String.fromCharCode(b) : CP850_HI[b - 128];
    return s;
  }
  const label = enc === 'utf-8-bom' ? 'utf-8' : enc;
  return new TextDecoder(label, { ignoreBOM: false }).decode(bytes);
}

export function decode(bytes: Uint8Array, force?: Encoding): Decoded {
  let encoding: Encoding;
  if (force) encoding = force;
  else if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) encoding = 'utf-8-bom';
  else if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = 'utf-16le';
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = 'utf-16be';
  else {
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      encoding = 'utf-8';
    } catch {
      encoding = 'windows-1252';
    }
  }
  let raw = decodeWith(bytes, encoding);
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
  const eol = detectEol(raw);
  return { text: raw.replace(/\r\n?/g, '\n'), encoding, eol };
}

const reverseTables = new Map<Encoding, Map<string, number>>();
function reverseTable(enc: Encoding): Map<string, number> {
  let m = reverseTables.get(enc);
  if (m) return m;
  m = new Map();
  for (let b = 0; b < 256; b++) {
    const ch = enc === 'ibm850' ? (b < 128 ? String.fromCharCode(b) : CP850_HI[b - 128]) : new TextDecoder(enc).decode(new Uint8Array([b]));
    if (ch && ch !== '�' && !m.has(ch)) m.set(ch, b);
  }
  reverseTables.set(enc, m);
  return m;
}

/** Returns the bytes and the number of characters that could not be represented (written as "?") */
export function encode(text: string, enc: Encoding, eol: Eol): { bytes: Uint8Array; lost: number } {
  const s = eol === 'LF' ? text : text.replace(/\n/g, eol === 'CRLF' ? '\r\n' : '\r');
  let lost = 0;
  if (enc === 'utf-8' || enc === 'utf-8-bom') {
    const body = new TextEncoder().encode(s);
    if (enc === 'utf-8') return { bytes: body, lost };
    const out = new Uint8Array(body.length + 3);
    out.set([0xef, 0xbb, 0xbf]);
    out.set(body, 3);
    return { bytes: out, lost };
  }
  if (enc === 'utf-16le' || enc === 'utf-16be') {
    const out = new Uint8Array(2 + s.length * 2);
    const le = enc === 'utf-16le';
    out[0] = le ? 0xff : 0xfe;
    out[1] = le ? 0xfe : 0xff;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      out[2 + i * 2 + (le ? 0 : 1)] = c & 0xff;
      out[2 + i * 2 + (le ? 1 : 0)] = c >> 8;
    }
    return { bytes: out, lost };
  }
  const table = reverseTable(enc);
  const out: number[] = [];
  for (const ch of s) {
    const code = ch.charCodeAt(0);
    if (code < 128 && enc !== 'macintosh') out.push(code);
    else {
      const b = table.get(ch);
      if (b === undefined) { out.push(0x3f); lost++; } else out.push(b);
    }
  }
  return { bytes: new Uint8Array(out), lost };
}
