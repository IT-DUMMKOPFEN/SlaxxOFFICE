// SlaxxOFFICE – Word document model shared by all importers/exporters
import type { JSONContent } from '@tiptap/core';

export type PageSize = 'A4' | 'A5' | 'Letter' | 'Legal';
export interface PageSetup { size: PageSize; landscape: boolean; margins: { top: number; right: number; bottom: number; left: number } }
export interface WordMeta { page: PageSetup; header: string; footer: string; pageNumbers: boolean }
export interface WordDoc { content: JSONContent; meta: WordMeta }
export type { JSONContent };

/** millimetres */
export const PAGE_SIZES: Record<PageSize, [number, number]> = {
  A4: [210, 297], A5: [148, 210], Letter: [215.9, 279.4], Legal: [215.9, 355.6],
};

export function defaultMeta(): WordMeta {
  const us = /^en-(US|CA)$/i.test(navigator.language || '');
  return {
    page: { size: us ? 'Letter' : 'A4', landscape: false, margins: { top: 25, right: 25, bottom: 25, left: 25 } },
    header: '', footer: '', pageNumbers: false,
  };
}

/** closest page size for a width/height in mm */
export function guessPageSize(w: number, h: number): { size: PageSize; landscape: boolean } {
  const landscape = w > h;
  const [a, b] = landscape ? [h, w] : [w, h];
  let best: PageSize = 'A4';
  let bestD = Infinity;
  for (const [k, [pw, ph]] of Object.entries(PAGE_SIZES) as [PageSize, [number, number]][]) {
    const d = Math.abs(pw - a) + Math.abs(ph - b);
    if (d < bestD) { bestD = d; best = k; }
  }
  return { size: best, landscape };
}

export const emptyDoc = (): JSONContent => ({ type: 'doc', content: [{ type: 'paragraph' }] });

export interface Mark { type: string; attrs?: Record<string, unknown> }
export interface TextStyle { bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; color?: string; background?: string; fontSize?: string; fontFamily?: string; sup?: boolean; sub?: boolean; code?: boolean; href?: string }

/** TextStyle -> TipTap marks */
export function styleToMarks(s: TextStyle): Mark[] {
  const marks: Mark[] = [];
  if (s.bold) marks.push({ type: 'bold' });
  if (s.italic) marks.push({ type: 'italic' });
  if (s.underline) marks.push({ type: 'underline' });
  if (s.strike) marks.push({ type: 'strike' });
  if (s.sup) marks.push({ type: 'superscript' });
  else if (s.sub) marks.push({ type: 'subscript' });
  if (s.code) marks.push({ type: 'code' });
  if (s.background) marks.push({ type: 'highlight', attrs: { color: s.background } });
  if (s.color || s.fontSize || s.fontFamily) {
    const attrs: Record<string, string> = {};
    if (s.color) attrs.color = s.color;
    if (s.fontSize) attrs.fontSize = s.fontSize;
    if (s.fontFamily) attrs.fontFamily = s.fontFamily;
    marks.push({ type: 'textStyle', attrs });
  }
  if (s.href) marks.push({ type: 'link', attrs: { href: s.href } });
  return marks;
}

/** TipTap marks -> TextStyle */
export function marksToStyle(marks: Mark[] | undefined): TextStyle {
  const s: TextStyle = {};
  for (const m of marks ?? []) {
    const a = (m.attrs ?? {}) as Record<string, string>;
    switch (m.type) {
      case 'bold': s.bold = true; break;
      case 'italic': s.italic = true; break;
      case 'underline': s.underline = true; break;
      case 'strike': s.strike = true; break;
      case 'superscript': s.sup = true; break;
      case 'subscript': s.sub = true; break;
      case 'code': s.code = true; break;
      case 'highlight': s.background = a.color || '#fff59d'; break;
      case 'link': s.href = a.href; break;
      case 'textStyle':
        if (a.color) s.color = a.color;
        if (a.fontSize) s.fontSize = a.fontSize;
        if (a.fontFamily) s.fontFamily = a.fontFamily;
        if (a.backgroundColor) s.background = a.backgroundColor;
        break;
    }
  }
  return s;
}

/** "12pt" / "16px" / "1.2em" -> points */
export function fontSizePt(v: string | undefined, fallback = 11): number {
  if (!v) return fallback;
  const n = parseFloat(v);
  if (isNaN(n)) return fallback;
  if (v.endsWith('px')) return n * 0.75;
  if (v.endsWith('em') || v.endsWith('rem')) return n * fallback;
  return n;
}

/** normalise any css colour like "#abc", "rgb(…)" to "#rrggbb" (null for unknown) */
export function hexColor(c: string | undefined | null): string | null {
  if (!c) return null;
  c = c.trim().toLowerCase();
  let m = /^#([0-9a-f]{6})$/.exec(c);
  if (m) return '#' + m[1];
  m = /^#([0-9a-f]{3})$/.exec(c);
  if (m) return '#' + m[1].split('').map((x) => x + x).join('');
  m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(c);
  if (m) return '#' + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('');
  return NAMED[c] ?? null;
}

const NAMED: Record<string, string> = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#00ff00', blue: '#0000ff', yellow: '#ffff00', cyan: '#00ffff',
  magenta: '#ff00ff', darkblue: '#00008b', darkcyan: '#008b8b', darkgreen: '#006400', darkmagenta: '#8b008b', darkred: '#8b0000',
  darkyellow: '#808000', darkgray: '#a9a9a9', lightgray: '#d3d3d3', gray: '#808080', orange: '#ffa500',
};

export function dataUrlToBytes(url: string): { bytes: Uint8Array; mime: string } | null {
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(url);
  if (!m) return null;
  const mime = m[1] || 'application/octet-stream';
  if (m[2]) {
    const bin = atob(m[3]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, mime };
  }
  return { bytes: new TextEncoder().encode(decodeURIComponent(m[3])), mime };
}

export function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(bin)}`;
}

export function mimeFromName(name: string): string {
  const e = name.toLowerCase().split('.').pop();
  return ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp', tif: 'image/tiff', tiff: 'image/tiff', emf: 'image/emf', wmf: 'image/wmf' } as Record<string, string>)[e ?? ''] ?? 'application/octet-stream';
}

/** image dimensions from PNG/JPEG/GIF/BMP headers */
export function imageSize(bytes: Uint8Array): { w: number; h: number } | null {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { w: dv.getUint32(16), h: dv.getUint32(20) };
  if (bytes[0] === 0x47 && bytes[1] === 0x49) return { w: dv.getUint16(6, true), h: dv.getUint16(8, true) };
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return { w: dv.getInt32(18, true), h: Math.abs(dv.getInt32(22, true)) };
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i < bytes.length - 9) {
      if (bytes[i] !== 0xff) { i++; continue; }
      const marker = bytes[i + 1];
      const len = dv.getUint16(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { w: dv.getUint16(i + 7), h: dv.getUint16(i + 5) };
      }
      i += 2 + len;
    }
  }
  return null;
}

/** plain text of a node */
export function nodeText(n: JSONContent): string {
  if (n.type === 'text') return n.text ?? '';
  if (n.type === 'hardBreak') return '\n';
  return (n.content ?? []).map(nodeText).join('');
}

/** Clean up imported content: merge split code blocks, drop link styling that the editor adds itself */
export function tidy(nodes: JSONContent[]): JSONContent[] {
  const out: JSONContent[] = [];
  for (const n of nodes) {
    if (n.content) n.content = n.type === 'text' ? n.content : tidy(n.content);
    if (n.type === 'text' && n.marks?.some((m) => m.type === 'link')) {
      n.marks = n.marks
        .filter((m) => m.type !== 'underline')
        .map((m) => {
          if (m.type !== 'textStyle' || !m.attrs) return m;
          const a = { ...m.attrs } as Record<string, unknown>;
          if (typeof a.color === 'string' && /^#0(563c1|000ff|563C1)$/i.test(a.color)) delete a.color;
          return Object.keys(a).length ? { ...m, attrs: a } : null;
        })
        .filter(Boolean) as typeof n.marks;
    }
    if (n.type === 'text' && n.marks && !n.marks.length) delete n.marks;
    const last = out[out.length - 1];
    if (n.type === 'codeBlock' && last?.type === 'codeBlock') {
      const a = (last.content ?? []).map((c) => c.text ?? '').join('');
      const b = (n.content ?? []).map((c) => c.text ?? '').join('');
      last.content = [{ type: 'text', text: a + '\n' + b }];
      continue;
    }
    out.push(n);
  }
  return out;
}
