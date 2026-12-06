// SlaxxOFFICE – Presenter: presentation model. All coordinates in points (16:9 = 960 × 540 pt).
export type ShapeKind = 'rect' | 'roundRect' | 'ellipse' | 'triangle' | 'arrow' | 'line' | 'star' | 'diamond';
export type Transition = 'none' | 'fade' | 'push' | 'wipe' | 'zoom';
export type ElType = 'text' | 'image' | 'shape';

export interface El {
  id: string;
  type: ElType;
  x: number; y: number; w: number; h: number;
  rot?: number;
  /** text content (simple HTML: p, ul/ol/li, b/strong, i/em, u, span style, br, table) */
  html?: string;
  fontSize?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'middle' | 'bottom';
  bold?: boolean;
  font?: string;
  fill?: string | null;
  stroke?: string | null;
  strokeW?: number;
  shape?: ShapeKind;
  src?: string;
  role?: 'title' | 'subtitle' | 'body';
}

export interface Slide { id: string; els: El[]; bg: string; bgImage?: string; transition: Transition; notes: string }
export interface Presentation { w: number; h: number; slides: Slide[] }

export const uid = () => Math.random().toString(36).slice(2, 10);

export const THEME = { title: '#1f3864', text: '#222b38', accent: '#3b8cff' };

export type Layout = 'title' | 'titleContent' | 'section' | 'twoContent' | 'titleOnly' | 'blank';

export function makeSlide(layout: Layout, p: { w: number; h: number }, lang: 'de' | 'en'): Slide {
  const { w, h } = p;
  const m = w * 0.06;
  const L = lang === 'de'
    ? { title: 'Titel hinzufügen', sub: 'Untertitel hinzufügen', body: '<ul><li>Text hinzufügen</li></ul>', section: 'Abschnitt' }
    : { title: 'Add title', sub: 'Add subtitle', body: '<ul><li>Add text</li></ul>', section: 'Section' };
  const text = (role: El['role'], x: number, y: number, ww: number, hh: number, html: string, fontSize: number, extra: Partial<El> = {}): El =>
    ({ id: uid(), type: 'text', role, x, y, w: ww, h: hh, html, fontSize, color: role === 'title' ? THEME.title : THEME.text, align: 'left', valign: 'top', ...extra });
  const els: El[] = [];
  switch (layout) {
    case 'title':
      els.push(text('title', m, h * 0.28, w - 2 * m, h * 0.22, `<p>${L.title}</p>`, 44, { align: 'center', valign: 'bottom', bold: true }));
      els.push(text('subtitle', m, h * 0.53, w - 2 * m, h * 0.14, `<p>${L.sub}</p>`, 24, { align: 'center', color: '#5a6b85' }));
      break;
    case 'titleContent':
      els.push(text('title', m, h * 0.06, w - 2 * m, h * 0.16, `<p>${L.title}</p>`, 36, { bold: true, valign: 'middle' }));
      els.push(text('body', m, h * 0.26, w - 2 * m, h * 0.66, L.body, 24));
      break;
    case 'twoContent':
      els.push(text('title', m, h * 0.06, w - 2 * m, h * 0.16, `<p>${L.title}</p>`, 36, { bold: true, valign: 'middle' }));
      els.push(text('body', m, h * 0.26, (w - 3 * m) / 2, h * 0.66, L.body, 22));
      els.push(text('body', m * 2 + (w - 3 * m) / 2, h * 0.26, (w - 3 * m) / 2, h * 0.66, L.body, 22));
      break;
    case 'section':
      els.push({ id: uid(), type: 'shape', shape: 'rect', x: 0, y: h * 0.62, w, h: 6, fill: THEME.accent, stroke: null });
      els.push(text('title', m, h * 0.36, w - 2 * m, h * 0.22, `<p>${L.section}</p>`, 44, { bold: true, valign: 'bottom' }));
      break;
    case 'titleOnly':
      els.push(text('title', m, h * 0.06, w - 2 * m, h * 0.16, `<p>${L.title}</p>`, 36, { bold: true, valign: 'middle' }));
      break;
  }
  return { id: uid(), els, bg: '#ffffff', transition: 'none', notes: '' };
}

export function newPresentation(lang: 'de' | 'en', ratio: '16:9' | '4:3' = '16:9'): Presentation {
  const p = { w: ratio === '16:9' ? 960 : 720, h: 540, slides: [] as Slide[] };
  p.slides.push(makeSlide('title', p, lang));
  return p;
}

export const clonePres = (p: Presentation): Presentation => JSON.parse(JSON.stringify(p));

// ------------------------------------------------------------------ shape geometry (SVG path in a w×h box)
export function shapePath(kind: ShapeKind, w: number, h: number): string {
  switch (kind) {
    case 'ellipse': return `M${w / 2},0 A${w / 2},${h / 2} 0 1 1 ${w / 2 - 0.01},0 Z`;
    case 'roundRect': { const r = Math.min(w, h) * 0.16; return `M${r},0 H${w - r} Q${w},0 ${w},${r} V${h - r} Q${w},${h} ${w - r},${h} H${r} Q0,${h} 0,${h - r} V${r} Q0,0 ${r},0 Z`; }
    case 'triangle': return `M${w / 2},0 L${w},${h} L0,${h} Z`;
    case 'diamond': return `M${w / 2},0 L${w},${h / 2} L${w / 2},${h} L0,${h / 2} Z`;
    case 'arrow': { const t = h * 0.28, hw = Math.min(w * 0.4, h); return `M0,${t} H${w - hw} V0 L${w},${h / 2} L${w - hw},${h} V${h - t} H0 Z`; }
    case 'star': {
      let d = '';
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 ? 0.4 : 1;
        d += `${i ? 'L' : 'M'}${w / 2 + (Math.cos(a) * r * w) / 2},${h / 2 + (Math.sin(a) * r * h) / 2} `;
      }
      return d + 'Z';
    }
    case 'line': return `M0,0 L${w},${h}`;
    default: return `M0,0 H${w} V${h} H0 Z`;
  }
}

// ------------------------------------------------------------------ text helpers
export interface Run { text: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; color?: string; size?: number; font?: string; href?: string }
export interface Para { runs: Run[]; align?: 'left' | 'center' | 'right' | 'justify'; bullet?: 'bullet' | 'number'; level?: number }

/** parse the simple HTML of a text element into paragraphs/runs (DOM based) */
export function htmlToParas(html: string): Para[] {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild!;
  const paras: Para[] = [];
  let cur: Para | null = null;
  const start = (align?: string, bullet?: Para['bullet'], level = 0) => {
    cur = { runs: [], align: (align as Para['align']) || undefined, bullet, level };
    paras.push(cur);
  };
  const walk = (node: Node, st: Omit<Run, 'text'>, ctx: { bullet?: Para['bullet']; level: number }) => {
    if (node.nodeType === 3) {
      const text = (node.textContent ?? '').replace(/\s+/g, ' ');
      if (!text) return;
      if (!cur) start(undefined, ctx.bullet, ctx.level);
      cur!.runs.push({ text, ...st });
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const s = { ...st };
    if (tag === 'b' || tag === 'strong') s.bold = true;
    if (tag === 'i' || tag === 'em') s.italic = true;
    if (tag === 'u') s.underline = true;
    if (tag === 's' || tag === 'strike' || tag === 'del') s.strike = true;
    if (tag === 'a') s.href = el.getAttribute('href') ?? undefined;
    if (tag === 'font' && el.getAttribute('color')) s.color = el.getAttribute('color')!;
    const style = el.style;
    if (style.fontWeight === 'bold' || +style.fontWeight >= 600) s.bold = true;
    if (style.fontStyle === 'italic') s.italic = true;
    if (style.textDecoration.includes('underline') || style.textDecorationLine?.includes('underline')) s.underline = true;
    if (style.textDecoration.includes('line-through')) s.strike = true;
    if (style.color) s.color = style.color;
    if (style.fontSize) s.size = parseFloat(style.fontSize);
    if (style.fontFamily) s.font = style.fontFamily.replace(/["']/g, '').split(',')[0];
    if (tag === 'br') { start(cur?.align, ctx.bullet, ctx.level); return; }
    if (tag === 'ul' || tag === 'ol') {
      for (const c of Array.from(el.childNodes)) walk(c, s, { bullet: tag === 'ul' ? 'bullet' : 'number', level: ctx.bullet ? ctx.level + 1 : 0 });
      cur = null;
      return;
    }
    if (tag === 'table') {
      for (const tr of Array.from(el.querySelectorAll('tr'))) {
        start();
        cur!.runs.push({ text: Array.from(tr.children).map((td) => td.textContent?.trim() ?? '').join('   |   '), ...s });
      }
      cur = null;
      return;
    }
    const block = ['p', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'blockquote'].includes(tag);
    if (block) start(style.textAlign || el.getAttribute('align') || undefined, tag === 'li' ? ctx.bullet : undefined, ctx.level);
    for (const c of Array.from(el.childNodes)) walk(c, s, ctx);
    if (block) cur = null;
  };
  for (const c of Array.from(root.childNodes)) walk(c, {}, { level: 0 });
  // drop empty trailing paragraphs created by <br>
  while (paras.length > 1 && !paras[paras.length - 1].runs.length) paras.pop();
  return paras;
}

const escH = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function parasToHtml(paras: Para[]): string {
  let out = '';
  let open: 'ul' | 'ol' | null = null;
  for (const p of paras) {
    const want = p.bullet === 'bullet' ? 'ul' : p.bullet === 'number' ? 'ol' : null;
    if (open !== want) { if (open) out += `</${open}>`; if (want) out += `<${want}>`; open = want; }
    const runs = p.runs.map((r) => {
      let t = escH(r.text);
      const st: string[] = [];
      if (r.color) st.push(`color:${r.color}`);
      if (r.size) st.push(`font-size:${r.size}px`);
      if (r.font) st.push(`font-family:${r.font}`);
      if (st.length) t = `<span style="${st.join(';')}">${t}</span>`;
      if (r.bold) t = `<b>${t}</b>`;
      if (r.italic) t = `<i>${t}</i>`;
      if (r.underline) t = `<u>${t}</u>`;
      if (r.strike) t = `<s>${t}</s>`;
      if (r.href) t = `<a href="${escH(r.href)}">${t}</a>`;
      return t;
    }).join('') || '<br>';
    const style = p.align && p.align !== 'left' ? ` style="text-align:${p.align}${p.level ? `;margin-left:${p.level * 1.2}em` : ''}"` : p.level ? ` style="margin-left:${p.level * 1.2}em"` : '';
    out += want ? `<li${style}>${runs}</li>` : `<p${style}>${runs}</p>`;
  }
  if (open) out += `</${open}>`;
  return out;
}

export function plainText(html: string): string {
  return htmlToParas(html).map((p) => p.runs.map((r) => r.text).join('')).join('\n');
}

export function cssColor(c: string | undefined | null): string | null {
  if (!c) return null;
  const m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(c);
  if (m) return '#' + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('');
  if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map((x) => x + x).join('');
  return /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null;
}
