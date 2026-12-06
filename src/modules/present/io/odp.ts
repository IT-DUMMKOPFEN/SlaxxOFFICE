// SlaxxOFFICE – read and write .odp (OpenDocument presentations)
import JSZip from 'jszip';
import { type Presentation, type Slide, type El, type Para, type Run, type ShapeKind, type Transition, uid, htmlToParas, parasToHtml, cssColor } from '../model';
import { bytesToDataUrl, dataUrlToBytes, mimeFromName } from '../../word/io/model';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:presentation="urn:oasis:names:tc:opendocument:xmlns:presentation:1.0" xmlns:smil="urn:oasis:names:tc:opendocument:xmlns:smil-compatible:1.0" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" xmlns:loext="urn:org:documentfoundation:names:experimental:office:xmlns:loext:1.0" office:version="1.3"';

const GEOM: Record<ShapeKind, string> = { rect: 'rectangle', roundRect: 'round-rectangle', ellipse: 'ellipse', triangle: 'isosceles-triangle', arrow: 'right-arrow', line: 'line', star: 'star5', diamond: 'diamond' };
const SMIL: Record<Exclude<Transition, 'none'>, [string, string]> = { fade: ['fade', 'crossfade'], push: ['pushWipe', 'fromRight'], wipe: ['barWipe', 'leftToRight'], zoom: ['zoom', 'rotateIn'] };

// ================================================================== export
export async function exportOdp(p: Presentation): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/vnd.oasis.opendocument.presentation', { compression: 'STORE' });
  const auto: string[] = [];
  const styleCache = new Map<string, string>();
  const pics: { path: string; mime: string }[] = [];
  let picN = 0;
  const style = (family: string, prefix: string, inner: string, extra = '') => {
    const k = family + inner + extra;
    let n = styleCache.get(k);
    if (!n) { n = `${prefix}${styleCache.size + 1}`; styleCache.set(k, n); auto.push(`<style:style style:name="${n}" style:family="${family}"${extra}>${inner}</style:style>`); }
    return n;
  };
  const runStyle = (r: Run, el: El) => {
    const props = [
      `fo:font-size="${r.size ?? el.fontSize ?? 18}pt"`,
      (r.bold || el.bold) ? 'fo:font-weight="bold"' : '', r.italic ? 'fo:font-style="italic"' : '',
      r.underline ? 'style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"' : '',
      r.strike ? 'style:text-line-through-style="solid"' : '',
      `fo:color="${cssColor(r.color ?? el.color ?? '#222b38') ?? '#222b38'}"`,
      (r.font ?? el.font) ? `fo:font-family="${esc(r.font ?? el.font!)}"` : '',
    ].filter(Boolean).join(' ');
    return style('text', 'T', `<style:text-properties ${props}/>`);
  };
  const paraStyle = (pa: Para, el: El) => {
    const a = pa.align ?? el.align ?? (el.type === 'shape' ? 'center' : 'left');
    return style('paragraph', 'P', `<style:paragraph-properties fo:text-align="${a === 'left' ? 'start' : a === 'right' ? 'end' : a}"${pa.level ? ` fo:margin-left="${pa.level * 0.8}cm"` : ''}/>`);
  };
  const textXml = (el: El) => {
    let out = '';
    let open: string | null = null;
    for (const pa of htmlToParas(el.html ?? '')) {
      const runs = pa.runs.map((r) => `<text:span text:style-name="${runStyle(r, el)}">${esc(r.text).replace(/ {2,}/g, (m) => ` <text:s text:c="${m.length - 1}"/>`)}</text:span>`).join('');
      const pXml = `<text:p text:style-name="${paraStyle(pa, el)}">${runs}</text:p>`;
      const want = pa.bullet ? (pa.bullet === 'bullet' ? 'LB' : 'LN') : null;
      if (want !== open) { if (open) out += '</text:list>'; if (want) out += `<text:list text:style-name="${want}">`; open = want; }
      out += want ? `<text:list-item>${pXml}</text:list-item>` : pXml;
    }
    if (open) out += '</text:list>';
    return out;
  };
  const gstyle = (el: El) => {
    const fill = el.type === 'image' ? 'draw:fill="none"' : el.fill ? `draw:fill="solid" draw:fill-color="${cssColor(el.fill)}"` : 'draw:fill="none"';
    const stroke = el.stroke ? `draw:stroke="solid" svg:stroke-color="${cssColor(el.stroke)}" svg:stroke-width="${(el.strokeW ?? 1)}pt"` : 'draw:stroke="none"';
    const va = el.valign ?? (el.type === 'shape' ? 'middle' : 'top');
    return style('graphic', 'gr', `<style:graphic-properties ${fill} ${stroke} draw:textarea-vertical-align="${va}" fo:padding="0.1cm" draw:auto-grow-height="false" fo:min-height="0cm"/>`);
  };
  const pos = (el: El) => `svg:x="${el.x.toFixed(2)}pt" svg:y="${el.y.toFixed(2)}pt" svg:width="${el.w.toFixed(2)}pt" svg:height="${el.h.toFixed(2)}pt"`;

  let pages = '';
  p.slides.forEach((s, i) => {
    let bgProps = `draw:fill="solid" draw:fill-color="${cssColor(s.bg) ?? '#ffffff'}"`;
    if (s.bgImage) {
      const d = dataUrlToBytes(s.bgImage);
      if (d) {
        const pth = `Pictures/bg${++picN}.${d.mime.split('/')[1]?.replace('jpeg', 'jpg') ?? 'png'}`;
        zip.file(pth, d.bytes); pics.push({ path: pth, mime: d.mime });
        auto.push(`<draw:fill-image draw:name="BgImg${picN}" xlink:href="${pth}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/>`);
        bgProps = `draw:fill="bitmap" draw:fill-image-name="BgImg${picN}" style:repeat="stretch"`;
      }
    }
    const tr = s.transition !== 'none' ? `smil:type="${SMIL[s.transition][0]}" smil:subtype="${SMIL[s.transition][1]}" presentation:transition-speed="medium"` : '';
    const dp = style('drawing-page', 'dp', `<style:drawing-page-properties ${bgProps} presentation:background-visible="true" presentation:background-objects-visible="true" ${tr}/>`);
    let body = '';
    for (const el of s.els) {
      const gs = gstyle(el);
      const rot = el.rot ? ` draw:transform="rotate(${(-el.rot * Math.PI) / 180}) translate(${el.x}pt ${el.y}pt)"` : '';
      const posAttr = el.rot ? `svg:width="${el.w}pt" svg:height="${el.h}pt"${rot}` : pos(el);
      if (el.type === 'image' && el.src) {
        const d = dataUrlToBytes(el.src);
        if (!d) continue;
        const pth = `Pictures/img${++picN}.${d.mime.split('/')[1]?.replace('jpeg', 'jpg').replace('svg+xml', 'svg') ?? 'png'}`;
        zip.file(pth, d.bytes); pics.push({ path: pth, mime: d.mime });
        body += `<draw:frame draw:style-name="${gs}" ${posAttr}><draw:image xlink:href="${pth}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>`;
      } else if (el.type === 'text') {
        const cls = el.role === 'title' ? ' presentation:class="title"' : '';
        body += `<draw:frame draw:style-name="${gs}" ${posAttr}${cls}><draw:text-box>${textXml(el) || '<text:p/>'}</draw:text-box></draw:frame>`;
      } else if (el.shape === 'line') {
        body += `<draw:line draw:style-name="${gs}" svg:x1="${el.x}pt" svg:y1="${el.y}pt" svg:x2="${el.x + el.w}pt" svg:y2="${el.y + el.h}pt"><text:p/></draw:line>`;
      } else {
        body += `<draw:custom-shape draw:style-name="${gs}" ${posAttr}>${el.html ? textXml(el) : ''}<draw:enhanced-geometry svg:viewBox="0 0 21600 21600" draw:type="${GEOM[el.shape ?? 'rect']}"/></draw:custom-shape>`;
      }
    }
    const notes = s.notes ? `<presentation:notes><draw:frame presentation:class="notes" svg:x="2cm" svg:y="14cm" svg:width="17cm" svg:height="10cm"><draw:text-box>${s.notes.split('\n').map((l) => `<text:p>${esc(l)}</text:p>`).join('')}</draw:text-box></draw:frame></presentation:notes>` : '';
    pages += `<draw:page draw:name="page${i + 1}" draw:style-name="${dp}" draw:master-page-name="Default">${body}${notes}</draw:page>`;
  });
  const lists = `<text:list-style style:name="LB">${Array.from({ length: 9 }, (_, i) => `<text:list-level-style-bullet text:level="${i + 1}" text:bullet-char="•"><style:list-level-properties text:space-before="${(i * 0.6).toFixed(1)}cm" text:min-label-width="0.6cm"/></text:list-level-style-bullet>`).join('')}</text:list-style><text:list-style style:name="LN">${Array.from({ length: 9 }, (_, i) => `<text:list-level-style-number text:level="${i + 1}" style:num-suffix="." style:num-format="1"><style:list-level-properties text:space-before="${(i * 0.6).toFixed(1)}cm" text:min-label-width="0.6cm"/></text:list-level-style-number>`).join('')}</text:list-style>`;
  zip.file('content.xml', `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS}><office:automatic-styles>${auto.filter((a) => !a.startsWith('<draw:fill-image')).join('')}${lists}</office:automatic-styles><office:body><office:presentation>${pages}</office:presentation></office:body></office:document-content>`);
  zip.file('styles.xml', `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles ${NS}><office:styles>${auto.filter((a) => a.startsWith('<draw:fill-image')).join('')}<style:default-style style:family="graphic"><style:graphic-properties draw:fill-color="#3b8cff"/><style:paragraph-properties fo:text-align="start"/><style:text-properties fo:font-size="18pt" fo:font-family="Calibri, Carlito, sans-serif"/></style:default-style></office:styles><office:automatic-styles><style:page-layout style:name="PM1"><style:page-layout-properties fo:margin-top="0cm" fo:margin-bottom="0cm" fo:margin-left="0cm" fo:margin-right="0cm" fo:page-width="${p.w}pt" fo:page-height="${p.h}pt" style:print-orientation="landscape"/></style:page-layout><style:style style:name="Mdp1" style:family="drawing-page"><style:drawing-page-properties draw:fill="solid" draw:fill-color="#ffffff"/></style:style></office:automatic-styles><office:master-styles><style:master-page style:name="Default" style:page-layout-name="PM1" draw:style-name="Mdp1"/></office:master-styles></office:document-styles>`);
  zip.file('meta.xml', `<?xml version="1.0" encoding="UTF-8"?><office:document-meta ${NS}><office:meta><meta:generator>SlaxxOFFICE</meta:generator></office:meta></office:document-meta>`);
  zip.file('META-INF/manifest.xml', `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3"><manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.presentation"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>${pics.map((x) => `<manifest:file-entry manifest:full-path="${x.path}" manifest:media-type="${x.mime}"/>`).join('')}</manifest:manifest>`);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', mimeType: 'application/vnd.oasis.opendocument.presentation' });
}

// ================================================================== import
function toPt(v: string | null): number | null {
  if (!v) return null;
  const n = parseFloat(v);
  if (isNaN(n)) return null;
  if (v.endsWith('cm')) return (n / 2.54) * 72;
  if (v.endsWith('mm')) return (n / 25.4) * 72;
  if (v.endsWith('in')) return n * 72;
  if (v.endsWith('px')) return n * 0.75;
  return n;
}

export async function importOdp(bytes: Uint8Array): Promise<Presentation> {
  const zip = await JSZip.loadAsync(bytes);
  const parser = new DOMParser();
  const read = async (pth: string) => { const f = zip.file(pth); return f ? parser.parseFromString(await f.async('string'), 'application/xml') : null; };
  const content = await read('content.xml');
  if (!content) throw new Error('content.xml fehlt / missing');
  const styles = await read('styles.xml');

  // page size
  let W = 960, H = 540;
  const master = styles?.getElementsByTagName('style:master-page')[0];
  const layoutName = master?.getAttribute('style:page-layout-name');
  const layout = Array.from(styles?.getElementsByTagName('style:page-layout') ?? []).find((l) => l.getAttribute('style:name') === layoutName);
  const lp = layout?.getElementsByTagName('style:page-layout-properties')[0];
  if (lp) { W = toPt(lp.getAttribute('fo:page-width')) ?? W; H = toPt(lp.getAttribute('fo:page-height')) ?? H; }
  const k = 540 / H;
  const pres: Presentation = { w: Math.round(W * k), h: 540, slides: [] };

  interface St { parent?: string; fill?: string | null; stroke?: string | null; strokeW?: number; size?: number; bold?: boolean; italic?: boolean; underline?: boolean; color?: string; align?: string; valign?: string; bgFill?: string; bgImage?: string; trans?: Transition; font?: string }
  const st = new Map<string, St>();
  const fillImages = new Map<string, string>();
  for (const d of [styles, content]) {
    for (const fi of Array.from(d?.getElementsByTagName('draw:fill-image') ?? [])) fillImages.set(fi.getAttribute('draw:name') ?? '', fi.getAttribute('xlink:href') ?? '');
  }
  for (const d of [styles, content]) {
    for (const el of Array.from(d?.getElementsByTagName('style:style') ?? [])) {
      const s: St = { parent: el.getAttribute('style:parent-style-name') ?? undefined };
      const g = el.getElementsByTagName('style:graphic-properties')[0];
      if (g) {
        const f = g.getAttribute('draw:fill');
        if (f === 'none') s.fill = null; else if (f === 'solid' || g.getAttribute('draw:fill-color')) s.fill = g.getAttribute('draw:fill-color') ?? undefined;
        const sk = g.getAttribute('draw:stroke');
        if (sk === 'none') s.stroke = null; else if (sk) s.stroke = g.getAttribute('svg:stroke-color') ?? '#000000';
        const sw = toPt(g.getAttribute('svg:stroke-width')); if (sw) s.strokeW = sw;
        const va = g.getAttribute('draw:textarea-vertical-align'); if (va) s.valign = va;
      }
      const t = el.getElementsByTagName('style:text-properties')[0];
      if (t) {
        const fs = toPt(t.getAttribute('fo:font-size')); if (fs) s.size = fs;
        if (t.getAttribute('fo:font-weight') === 'bold') s.bold = true;
        if (t.getAttribute('fo:font-style') === 'italic') s.italic = true;
        const u = t.getAttribute('style:text-underline-style'); if (u && u !== 'none') s.underline = true;
        const c = t.getAttribute('fo:color'); if (c) s.color = c;
        const ff = t.getAttribute('fo:font-family') ?? t.getAttribute('style:font-name'); if (ff) s.font = ff.replace(/['"]/g, '').split(',')[0];
      }
      const pp = el.getElementsByTagName('style:paragraph-properties')[0];
      const al = pp?.getAttribute('fo:text-align'); if (al) s.align = al;
      const dp = el.getElementsByTagName('style:drawing-page-properties')[0];
      if (dp) {
        const f = dp.getAttribute('draw:fill');
        if (f === 'solid' || (!f && dp.getAttribute('draw:fill-color'))) s.bgFill = dp.getAttribute('draw:fill-color') ?? undefined;
        if (f === 'bitmap') s.bgImage = fillImages.get(dp.getAttribute('draw:fill-image-name') ?? '');
        const ty = dp.getAttribute('smil:type') ?? dp.getAttribute('presentation:transition-type');
        if (ty) s.trans = /fade|dissolve/.test(ty) ? 'fade' : /push|slide/i.test(ty) ? 'push' : /wipe|bar/i.test(ty) ? 'wipe' : /zoom/i.test(ty) ? 'zoom' : 'fade';
      }
      st.set(el.getAttribute('style:name') ?? '', s);
    }
  }
  const res = (name: string | null | undefined, depth = 0): St => {
    if (!name) return {};
    const s = st.get(name);
    if (!s) return {};
    if (!s.parent || depth > 8) return s;
    const p = res(s.parent, depth + 1);
    const merged: St = { ...p };
    for (const [key, v] of Object.entries(s)) if (v !== undefined) (merged as Record<string, unknown>)[key] = v;
    return merged;
  };
  const listKind = new Map<string, 'bullet' | 'number'>();
  for (const d of [styles, content]) for (const ls of Array.from(d?.getElementsByTagName('text:list-style') ?? [])) {
    listKind.set(ls.getAttribute('style:name') ?? '', ls.getElementsByTagName('text:list-level-style-number')[0] && !ls.getElementsByTagName('text:list-level-style-bullet')[0] ? 'number' : 'bullet');
  }
  const img = async (href: string | null | undefined) => {
    if (!href || /^https?:/.test(href)) return null;
    const f = zip.file(href.replace(/^\.\//, ''));
    return f ? bytesToDataUrl(await f.async('uint8array'), mimeFromName(href)) : null;
  };

  function readText(container: Element, base: St): { html: string; size: number; color?: string } {
    const paras: Para[] = [];
    const sizes: number[] = [];
    const para = (p: Element, bullet?: Para['bullet'], level = 0) => {
      const ps = res(p.getAttribute('text:style-name'));
      const pa: Para = { runs: [], bullet, level: level || undefined };
      const al = ps.align;
      if (al === 'center') pa.align = 'center'; else if (al === 'end' || al === 'right') pa.align = 'right'; else if (al === 'justify') pa.align = 'justify';
      const walk = (n: Node, s: St) => {
        if (n.nodeType === 3) {
          const text = n.textContent ?? '';
          if (!text) return;
          const r: Run = { text };
          const size = s.size ? Math.round(s.size * k * 10) / 10 : undefined;
          if (size) { r.size = size; sizes.push(size); }
          if (s.bold) r.bold = true;
          if (s.italic) r.italic = true;
          if (s.underline) r.underline = true;
          if (s.color) r.color = s.color;
          pa.runs.push(r);
          return;
        }
        const e = n as Element;
        if (e.localName === 's') { pa.runs.push({ text: ' '.repeat(+(e.getAttribute('text:c') ?? 1)) }); return; }
        if (e.localName === 'tab') { pa.runs.push({ text: '\t' }); return; }
        if (e.localName === 'line-break') { paras.push({ ...pa, runs: [...pa.runs] }); pa.runs = []; return; }
        const s2 = e.localName === 'span' ? { ...s, ...res(e.getAttribute('text:style-name')) } : s;
        const href = e.localName === 'a' ? e.getAttribute('xlink:href') : null;
        const before = pa.runs.length;
        n.childNodes.forEach((c) => walk(c, s2));
        if (href) for (let i = before; i < pa.runs.length; i++) pa.runs[i].href = href;
      };
      p.childNodes.forEach((c) => walk(c, { ...base, ...ps, align: undefined }));
      paras.push(pa);
    };
    const list = (l: Element, level: number, kind?: Para['bullet']) => {
      const kd = listKind.get(l.getAttribute('text:style-name') ?? '') ?? kind ?? 'bullet';
      for (const it of Array.from(l.children)) for (const c of Array.from(it.children)) {
        if (c.localName === 'p' || c.localName === 'h') para(c, kd, level);
        else if (c.localName === 'list') list(c, level + 1, kd);
      }
    };
    for (const c of Array.from(container.children)) {
      if (c.localName === 'p' || c.localName === 'h') para(c);
      else if (c.localName === 'list') list(c, 0);
    }
    const counts = new Map<number, number>();
    for (const s of sizes) counts.set(s, (counts.get(s) ?? 0) + 1);
    let size = base.size ? base.size * k : 18;
    let best = 0;
    for (const [s, n] of counts) if (n > best) { best = n; size = s; }
    for (const p of paras) for (const r of p.runs) if (r.size === size) delete r.size;
    const colors = paras.flatMap((p) => p.runs.map((r) => r.color)).filter(Boolean) as string[];
    let color: string | undefined;
    if (colors.length) {
      const cnt = new Map<string, number>();
      for (const c of colors) cnt.set(c, (cnt.get(c) ?? 0) + 1);
      color = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0][0];
      for (const p of paras) for (const r of p.runs) if (r.color === color) delete r.color;
    }
    return { html: parasToHtml(paras), size, color };
  }

  for (const page of Array.from(content.getElementsByTagName('draw:page'))) {
    const ps = res(page.getAttribute('draw:style-name'));
    const masterBg = res(master?.getAttribute('draw:style-name'));
    const slide: Slide = { id: uid(), els: [], bg: ps.bgFill ?? masterBg.bgFill ?? '#ffffff', transition: ps.trans ?? 'none', notes: '' };
    const bgImg = ps.bgImage ?? masterBg.bgImage;
    if (bgImg) { const src = await img(bgImg); if (src) slide.bgImage = src; }
    const walkShapes = async (parent: Element) => {
      for (const node of Array.from(parent.children)) {
        const name = node.localName;
        if (name === 'g') { await walkShapes(node); continue; }
        if (name === 'notes') {
          slide.notes = Array.from(node.getElementsByTagName('draw:frame')).filter((f) => f.getAttribute('presentation:class') === 'notes')
            .map((f) => Array.from(f.getElementsByTagName('text:p')).map((p) => p.textContent).join('\n')).join('\n').trim();
          continue;
        }
        const s = res(node.getAttribute('presentation:style-name') ?? node.getAttribute('draw:style-name'));
        const cls = node.getAttribute('presentation:class');
        let x = toPt(node.getAttribute('svg:x')) ?? 0, y = toPt(node.getAttribute('svg:y')) ?? 0;
        const w = toPt(node.getAttribute('svg:width')) ?? 0, h = toPt(node.getAttribute('svg:height')) ?? 0;
        let rot = 0;
        const tf = node.getAttribute('draw:transform');
        if (tf) {
          const r = /rotate\s*\(([-\d.e]+)\)/.exec(tf); if (r) rot = Math.round((-+r[1] * 180) / Math.PI);
          const tr = /translate\s*\(([-\d.]+\w*)\s+([-\d.]+\w*)\)/.exec(tf); if (tr) { x = toPt(tr[1]) ?? x; y = toPt(tr[2]) ?? y; }
        }
        const base = { id: uid(), x: Math.round(x * k), y: Math.round(y * k), w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), ...(rot ? { rot } : {}) };
        const isTitle = cls === 'title';
        const textDefaults: St = { size: isTitle ? 40 : cls === 'subtitle' ? 24 : 18, color: isTitle ? '#1f3864' : '#222b38', ...s };
        if (name === 'frame') {
          const im = node.getElementsByTagName('draw:image')[0];
          const tb = node.getElementsByTagName('draw:text-box')[0];
          if (im && !tb) { const src = await img(im.getAttribute('xlink:href')); if (src) slide.els.push({ ...base, type: 'image', src }); continue; }
          if (tb) {
            const t = readText(tb, textDefaults);
            if (!t.html.replace(/<[^>]+>/g, '').trim() && cls) continue; // empty placeholder
            slide.els.push({
              ...base, type: 'text', html: t.html, fontSize: t.size, color: t.color ?? textDefaults.color, role: isTitle ? 'title' : cls === 'outline' ? 'body' : undefined,
              align: 'left', valign: s.valign === 'middle' ? 'middle' : s.valign === 'bottom' ? 'bottom' : isTitle ? 'middle' : 'top',
              fill: s.fill ?? null, stroke: s.stroke ?? null, strokeW: s.strokeW, bold: isTitle && s.bold ? true : undefined,
            });
          }
          const table = node.getElementsByTagName('table:table')[0];
          if (table) {
            const rows = Array.from(table.getElementsByTagName('table:table-row')).map((r) => '<tr>' + Array.from(r.getElementsByTagName('table:table-cell')).map((c) => `<td>${(c.textContent ?? '').replace(/</g, '&lt;')}</td>`).join('') + '</tr>').join('');
            slide.els.push({ ...base, type: 'text', html: `<table class="ptable">${rows}</table>`, fontSize: 14, color: '#222b38' });
          }
          continue;
        }
        let shape: ShapeKind | null = null;
        if (name === 'rect') shape = 'rect';
        else if (name === 'ellipse' || name === 'circle') shape = 'ellipse';
        else if (name === 'line' || name === 'connector') {
          const x1 = toPt(node.getAttribute('svg:x1')) ?? 0, y1 = toPt(node.getAttribute('svg:y1')) ?? 0, x2 = toPt(node.getAttribute('svg:x2')) ?? 0, y2 = toPt(node.getAttribute('svg:y2')) ?? 0;
          slide.els.push({ id: uid(), type: 'shape', shape: 'line', x: Math.round(Math.min(x1, x2) * k), y: Math.round(Math.min(y1, y2) * k), w: Math.max(1, Math.round(Math.abs(x2 - x1) * k)), h: Math.max(1, Math.round(Math.abs(y2 - y1) * k)), fill: null, stroke: s.stroke ?? '#222b38', strokeW: s.strokeW ?? 2 });
          continue;
        } else if (name === 'custom-shape') {
          const t = node.getElementsByTagName('draw:enhanced-geometry')[0]?.getAttribute('draw:type') ?? 'rectangle';
          const back = Object.entries(GEOM).find(([, v]) => v === t)?.[0] as ShapeKind | undefined;
          shape = back ?? (/ellipse|circle/.test(t) ? 'ellipse' : /triangle/.test(t) ? 'triangle' : /arrow/.test(t) ? 'arrow' : /star/.test(t) ? 'star' : /round/.test(t) ? 'roundRect' : 'rect');
        }
        if (!shape) continue;
        const t = readText(node, { size: 18, color: '#222b38', ...s });
        const hasText = !!t.html.replace(/<[^>]+>/g, '').trim();
        slide.els.push({
          ...base, type: 'shape', shape, fill: s.fill === undefined ? '#729fcf' : s.fill, stroke: s.stroke === undefined ? '#3465a4' : s.stroke, strokeW: s.strokeW ?? 1,
          html: hasText ? t.html : '', fontSize: t.size, color: t.color ?? s.color ?? '#222b38', align: 'center', valign: 'middle',
        });
      }
    };
    await walkShapes(page);
    pres.slides.push(slide);
  }
  if (!pres.slides.length) pres.slides.push({ id: uid(), els: [], bg: '#ffffff', transition: 'none', notes: '' });
  void cssColor;
  return pres;
}
