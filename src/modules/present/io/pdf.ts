// SlaxxOFFICE – PDF export of presentations (one page per slide)
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { type Presentation, type El, htmlToParas, cssColor, shapePath } from '../model';
import { loadPdfMake } from '../../word/io/pdf-export';

async function toPng(src: string, w?: number, h?: number): Promise<string | null> {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = w ?? img.naturalWidth; c.height = h ?? img.naturalHeight;
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } catch { return null; }
}

/** shapes are rendered as SVG -> PNG so every form looks exactly like in the editor */
async function shapePng(el: El): Promise<string | null> {
  const sw = el.stroke || el.shape === 'line' ? (el.strokeW ?? 2) : 0;
  const pad = sw + 2;
  const W = el.w + pad * 2, H = Math.max(el.h, 1) + pad * 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 3}" height="${H * 3}" viewBox="${-pad} ${-pad} ${W} ${H}"><path d="${shapePath(el.shape ?? 'rect', el.w, Math.max(el.h, 1))}" fill="${el.shape === 'line' ? 'none' : el.fill ?? 'none'}" stroke="${el.stroke ?? (el.shape === 'line' ? '#222b38' : 'none')}" stroke-width="${sw}"/></svg>`;
  return toPng('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), W * 3, H * 3);
}

function textContent(el: El): Content[] {
  const paras = htmlToParas(el.html ?? '');
  let n = 0;
  return paras.map((p) => {
    const runs = p.runs.map((r) => ({
      text: r.text,
      bold: r.bold || el.bold || undefined,
      italics: r.italic || undefined,
      decoration: r.underline ? 'underline' : r.strike ? 'lineThrough' : undefined,
      color: cssColor(r.color ?? el.color ?? '#222b38') ?? '#222b38',
      fontSize: r.size ?? el.fontSize ?? 18,
      link: r.href,
    }));
    if (p.bullet) runs.unshift({ text: (p.bullet === 'bullet' ? '•  ' : `${++n}.  `), color: cssColor(el.color ?? '#222b38') ?? '#222b38', fontSize: el.fontSize ?? 18 } as never);
    else n = 0;
    return {
      text: runs.length ? runs : ' ', alignment: (p.align ?? el.align ?? (el.type === 'shape' ? 'center' : 'left')) as 'left',
      margin: [p.bullet ? 14 + (p.level ?? 0) * 18 : 0, 0, 0, (el.fontSize ?? 18) * 0.25], lineHeight: 1.05,
    } as Content;
  });
}

function estimateHeight(el: El): number {
  const paras = htmlToParas(el.html ?? '');
  const size = el.fontSize ?? 18;
  const charsPerLine = Math.max(8, el.w / (size * 0.5));
  let lines = 0;
  for (const p of paras) lines += Math.max(1, Math.ceil(p.runs.map((r) => r.text).join('').length / charsPerLine));
  return lines * size * 1.3;
}

export async function exportPresentationPdf(p: Presentation, title: string): Promise<Uint8Array> {
  const pdfMake = await loadPdfMake();
  const content: Content[] = [];
  for (const [i, s] of p.slides.entries()) {
    const page: Content[] = [];
    page.push({ canvas: [{ type: 'rect', x: 0, y: 0, w: p.w, h: p.h, color: cssColor(s.bg) ?? '#ffffff' }], absolutePosition: { x: 0, y: 0 } } as Content);
    if (s.bgImage) { const png = await toPng(s.bgImage); if (png) page.push({ image: png, width: p.w, height: p.h, absolutePosition: { x: 0, y: 0 } } as Content); }
    for (const el of s.els) {
      if (el.type === 'image' && el.src) {
        const png = await toPng(el.src);
        if (png) page.push({ image: png, width: el.w, height: el.h, absolutePosition: { x: el.x, y: el.y } } as Content);
        continue;
      }
      if (el.type === 'shape' || (el.type === 'text' && (el.fill || el.stroke))) {
        const png = await shapePng(el.type === 'text' ? { ...el, shape: 'rect' } : el);
        const pad = (el.stroke || el.shape === 'line' ? (el.strokeW ?? 2) : 0) + 2;
        if (png) page.push({ image: png, width: el.w + pad * 2, height: Math.max(el.h, 1) + pad * 2, absolutePosition: { x: el.x - pad, y: el.y - pad } } as Content);
      }
      if ((el.type === 'text' || el.type === 'shape') && el.html && el.shape !== 'line') {
        const est = estimateHeight(el);
        const va = el.valign ?? (el.type === 'shape' ? 'middle' : 'top');
        const pad = el.type === 'text' ? 4 : 6;
        const y = va === 'middle' ? el.y + Math.max(0, (el.h - est) / 2) : va === 'bottom' ? el.y + Math.max(0, el.h - est - pad) : el.y + pad;
        page.push({
          table: { widths: [Math.max(10, el.w - pad * 2)], body: [[{ stack: textContent(el), border: [false, false, false, false] }]] },
          layout: { paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0, hLineWidth: () => 0, vLineWidth: () => 0 },
          absolutePosition: { x: el.x + pad, y },
        } as Content);
      }
    }
    if (i > 0) content.push({ text: '', pageBreak: 'before' } as Content);
    content.push(...page);
  }
  const def: TDocumentDefinitions = {
    info: { title, creator: 'SlaxxOFFICE', producer: 'SlaxxOFFICE' },
    pageSize: { width: p.w, height: p.h },
    pageMargins: [0, 0, 0, 0],
    defaultStyle: { font: 'Roboto', fontSize: 18 },
    content,
  };
  return new Uint8Array(await pdfMake.createPdf(def).getBuffer());
}
