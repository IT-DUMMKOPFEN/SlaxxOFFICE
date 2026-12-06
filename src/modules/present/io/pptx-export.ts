// SlaxxOFFICE – write .pptx with pptxgenjs (+ slide transitions added afterwards)
import PptxGenJS from 'pptxgenjs';
import JSZip from 'jszip';
import { type Presentation, type El, htmlToParas, cssColor } from '../model';

const IN = 72; // points per inch
const hex = (c: string | null | undefined) => (cssColor(c ?? '') ?? '').replace('#', '').toUpperCase() || undefined;
const SHAPE: Record<string, string> = { rect: 'rect', roundRect: 'roundRect', ellipse: 'ellipse', triangle: 'triangle', arrow: 'rightArrow', line: 'line', star: 'star5', diamond: 'diamond' };

function textRuns(el: El) {
  const paras = htmlToParas(el.html ?? '');
  const runs: { text: string; options: Record<string, unknown> }[] = [];
  paras.forEach((p, pi) => {
    const items = p.runs.length ? p.runs : [{ text: '' }];
    items.forEach((r, ri) => {
      const o: Record<string, unknown> = {};
      if (r.bold || el.bold) o.bold = true;
      if (r.italic) o.italic = true;
      if (r.underline) o.underline = { style: 'sng' };
      if (r.strike) o.strike = 'sngStrike';
      const c = hex(r.color);
      if (c) o.color = c;
      if (r.size) o.fontSize = r.size;
      if (r.font) o.fontFace = r.font;
      if (r.href) o.hyperlink = { url: r.href };
      if (ri === 0) {
        if (p.bullet === 'bullet') o.bullet = { indent: 18 };
        if (p.bullet === 'number') o.bullet = { type: 'number', indent: 18 };
        if (p.level) o.indentLevel = p.level;
        if (p.align) o.align = p.align;
      }
      if (ri === items.length - 1 && pi < paras.length - 1) o.breakLine = true;
      runs.push({ text: r.text, options: o });
    });
  });
  return runs;
}

export async function exportPptx(p: Presentation, title: string): Promise<Uint8Array> {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'SLAXX', width: p.w / IN, height: p.h / IN });
  pptx.layout = 'SLAXX';
  pptx.title = title;
  pptx.company = 'SlaxxOFFICE';
  for (const s of p.slides) {
    const slide = pptx.addSlide();
    if (s.bgImage) slide.background = { data: s.bgImage };
    else slide.background = { color: hex(s.bg) ?? 'FFFFFF' };
    for (const el of s.els) {
      const pos = { x: el.x / IN, y: el.y / IN, w: Math.max(0.01, el.w / IN), h: Math.max(0.01, el.h / IN), rotate: el.rot || undefined };
      if (el.type === 'image' && el.src) {
        slide.addImage({ data: el.src, ...pos });
        continue;
      }
      const base: Record<string, unknown> = {
        ...pos, fontSize: el.fontSize ?? 18, color: hex(el.color) ?? '222B38', fontFace: el.font ?? 'Calibri',
        align: el.align ?? (el.type === 'shape' ? 'center' : 'left'), valign: el.valign ?? (el.type === 'shape' ? 'middle' : 'top'),
        margin: el.type === 'text' ? 4 : 2, fit: 'none',
      };
      if (el.type === 'shape') {
        const shape = SHAPE[el.shape ?? 'rect'] ?? 'rect';
        base.shape = shape;
        if (el.shape === 'line') base.line = { color: hex(el.stroke) ?? '222B38', width: el.strokeW ?? 2 };
        else {
          base.fill = el.fill ? { color: hex(el.fill) } : { type: 'none' };
          if (el.stroke) base.line = { color: hex(el.stroke), width: el.strokeW ?? 2 };
        }
        const runs = el.html ? textRuns(el) : [];
        if (el.shape === 'line') slide.addShape(shape as never, base as never);
        else slide.addText(runs.length ? (runs as never) : '', base as never);
      } else {
        if (el.fill) base.fill = { color: hex(el.fill) };
        if (el.stroke) base.line = { color: hex(el.stroke), width: el.strokeW ?? 1 };
        slide.addText(textRuns(el) as never, base as never);
      }
    }
    if (s.notes) slide.addNotes(s.notes);
  }
  const raw = (await pptx.write({ outputType: 'uint8array' })) as Uint8Array;
  // post-processing: transitions and bullet fonts (LibreOffice needs them to show bullets)
  const zip = await JSZip.loadAsync(raw);
  {
    for (let i = 0; i < p.slides.length; i++) {
      const tr = p.slides[i].transition;
      const path = `ppt/slides/slide${i + 1}.xml`;
      const f = zip.file(path);
      if (!f) continue;
      let xml = await f.async('string');
      xml = xml.replace(/(<a:buSzPct[^>]*\/>)?<a:buChar /g, (m) => m.replace('<a:buChar ', '<a:buFont typeface="Arial"/><a:buChar '));
      // pptxgenjs emits an extra <a:pPr> between runs of one paragraph (invalid; LibreOffice then
      // takes the later buNone). Keep only the paragraph's first pPr.
      xml = xml.replace(/<a:p>([\s\S]*?)<\/a:p>/g, (_m, inner: string) => {
        let seen = false;
        const fixed = inner.replace(/<a:pPr\b[^>]*\/>|<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>/g, (pp) => {
          if (!seen) { seen = true; return pp; }
          return '';
        });
        return `<a:p>${fixed}</a:p>`;
      });
      if (tr === 'none') { zip.file(path, xml); continue; }
      const el = { fade: '<p:fade/>', push: '<p:push dir="l"/>', wipe: '<p:wipe dir="r"/>', zoom: '<p:zoom/>' }[tr];
      const t = `<p:transition spd="med">${el}</p:transition>`;
      // schema order: cSld, clrMapOvr, transition, timing, extLst
      const out = xml.includes('</p:clrMapOvr>') ? xml.replace('</p:clrMapOvr>', '</p:clrMapOvr>' + t)
        : xml.includes('<p:clrMapOvr/>') ? xml.replace('<p:clrMapOvr/>', '<p:clrMapOvr/>' + t)
        : xml.includes('<p:timing') ? xml.replace('<p:timing', t + '<p:timing')
        : xml.replace('</p:cSld>', '</p:cSld>' + t);
      zip.file(path, out);
    }
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}
