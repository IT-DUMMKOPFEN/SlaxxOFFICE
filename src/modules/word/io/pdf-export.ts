// SlaxxOFFICE – PDF export of Word documents with pdfmake (Roboto, Latin/Greek/Cyrillic)
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { type JSONContent, type WordDoc, PAGE_SIZES, marksToStyle, fontSizePt, hexColor, imageSize, dataUrlToBytes } from './model';

const MM = 72 / 25.4; // mm -> pt
const HEADING_SIZE = [0, 22, 17, 14, 12];

let pdfMakePromise: Promise<any> | null = null;
export function loadPdfMake(): Promise<any> {
  if (!pdfMakePromise) {
    pdfMakePromise = (async () => {
      const pdfMake: any = (await import('pdfmake/build/pdfmake')).default ?? (await import('pdfmake/build/pdfmake'));
      const vfsMod: any = await import('pdfmake/build/vfs_fonts');
      const vfs = vfsMod.default ?? vfsMod;
      pdfMake.addVirtualFileSystem(vfs.pdfMake?.vfs ?? vfs);
      pdfMake.addFonts({
        Roboto: { normal: 'Roboto-Regular.ttf', bold: 'Roboto-Medium.ttf', italics: 'Roboto-Italic.ttf', bolditalics: 'Roboto-MediumItalic.ttf' },
      });
      return pdfMake;
    })();
  }
  return pdfMakePromise;
}

async function toPngDataUrl(src: string): Promise<string | null> {
  if (/^data:image\/(png|jpe?g)/.test(src)) return src;
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d')!.drawImage(img, 0, 0);
    return c.toDataURL('image/png');
  } catch { return null; }
}

export async function exportPdf(doc: WordDoc, title = 'SlaxxOFFICE'): Promise<Uint8Array> {
  const pdfMake = await loadPdfMake();
  const { meta } = doc;
  const [pw, ph] = PAGE_SIZES[meta.page.size];
  const pageW = (meta.page.landscape ? ph : pw) * MM;
  const m = meta.page.margins;
  const contentW = pageW - (m.left + m.right) * MM;

  async function inline(nodes: JSONContent[] | undefined, base: Record<string, unknown> = {}): Promise<any[]> {
    const out: any[] = [];
    for (const n of nodes ?? []) {
      if (n.type === 'text') {
        const s = marksToStyle(n.marks as never);
        const t: any = { text: n.text ?? '', ...base };
        if (s.bold) t.bold = true;
        if (s.italic) t.italics = true;
        if (s.underline || s.href) t.decoration = 'underline';
        else if (s.strike) t.decoration = 'lineThrough';
        const col = s.href ? '#0563c1' : hexColor(s.color);
        if (col) t.color = col;
        if (s.background) t.background = hexColor(s.background) ?? '#ffff00';
        if (s.fontSize) t.fontSize = fontSizePt(s.fontSize);
        if (s.sup) t.sup = true;
        if (s.sub) t.sub = true;
        if (s.href) t.link = s.href;
        if (s.code) { t.background = '#eeeeee'; }
        out.push(t);
      } else if (n.type === 'hardBreak') out.push({ text: '\n' });
    }
    return out;
  }

  async function image(n: JSONContent): Promise<Content | null> {
    const src = typeof n.attrs?.src === 'string' ? await toPngDataUrl(n.attrs.src) : null;
    if (!src) return null;
    const d = dataUrlToBytes(src);
    const nat = (d && imageSize(d.bytes)) ?? { w: 300, h: 200 };
    const wPx = +(n.attrs?.width ?? 0) || nat.w;
    return { image: src, width: Math.min(contentW, wPx * 0.75), margin: [0, 2, 0, 6] } as Content;
  }

  async function para(n: JSONContent, extra: Record<string, unknown> = {}): Promise<Content[]> {
    const a = (n.attrs ?? {}) as Record<string, unknown>;
    const out: Content[] = [];
    // images inside paragraphs are placed as own blocks
    let runs: JSONContent[] = [];
    const flush = async () => {
      const text = await inline(runs, extra.textBase as Record<string, unknown>);
      out.push({
        text: text.length ? text : ' ',
        alignment: (a.textAlign as string) ?? undefined,
        lineHeight: a.lineHeight ? parseFloat(a.lineHeight as string) : undefined,
        margin: [((a.indent as number) || 0) * 1.25 * 28.35, 0, 0, (extra.after as number) ?? 6],
        ...(extra.style as object),
      } as Content);
      runs = [];
    };
    for (const c of n.content ?? []) {
      if (c.type === 'image') {
        if (runs.length) await flush();
        const im = await image(c);
        if (im) out.push({ ...(im as object), alignment: (a.textAlign as string) ?? 'left' } as Content);
      } else runs.push(c);
    }
    if (runs.length || !out.length) await flush();
    return out;
  }

  async function blocks(nodes: JSONContent[] | undefined, ctx: { quote?: boolean } = {}): Promise<Content[]> {
    const out: Content[] = [];
    for (const n of nodes ?? []) {
      switch (n.type) {
        case 'paragraph':
          out.push(...(await para(n, ctx.quote ? { style: { italics: true, color: '#555555', margin: [24, 0, 24, 6] } } : {})));
          break;
        case 'heading': {
          const lvl = Math.min(4, (n.attrs?.level as number) ?? 1);
          out.push(...(await para(n, { style: { fontSize: HEADING_SIZE[lvl], bold: true, margin: [0, lvl === 1 ? 10 : 8, 0, 6] } })));
          break;
        }
        case 'blockquote': out.push(...(await blocks(n.content, { quote: true }))); break;
        case 'codeBlock':
          out.push({ table: { widths: ['*'], body: [[{ text: (n.content ?? []).map((c) => c.text ?? '').join(''), fontSize: 9, preserveLeadingSpaces: true }]] }, layout: { fillColor: '#f3f5f8', hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 8, paddingRight: () => 8, paddingTop: () => 6, paddingBottom: () => 6 }, margin: [0, 2, 0, 8] } as Content);
          break;
        case 'bulletList': case 'orderedList': {
          const items: Content[] = [];
          for (const it of n.content ?? []) {
            const inner = await blocks(it.content);
            items.push(inner.length === 1 ? inner[0] : { stack: inner });
          }
          out.push(n.type === 'bulletList'
            ? ({ ul: items, margin: [0, 0, 0, 6] } as Content)
            : ({ ol: items, start: (n.attrs?.start as number) ?? 1, margin: [0, 0, 0, 6] } as Content));
          break;
        }
        case 'horizontalRule':
          out.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: contentW, y2: 0, lineWidth: 0.7, lineColor: '#999999' }], margin: [0, 6, 0, 10] } as Content);
          break;
        case 'pageBreak':
          out.push({ text: '', pageBreak: 'after' } as Content);
          break;
        case 'table': {
          const rows = n.content ?? [];
          const cols = Math.max(1, ...rows.map((r) => (r.content ?? []).reduce((a, c) => a + ((c.attrs?.colspan as number) || 1), 0)));
          // grid with placeholders for spans
          const body: any[][] = rows.map(() => Array.from({ length: cols }, () => null));
          for (let r = 0; r < rows.length; r++) {
            let col = 0;
            for (const cell of rows[r].content ?? []) {
              while (col < cols && body[r][col] !== null) col++;
              if (col >= cols) break;
              const cs = (cell.attrs?.colspan as number) || 1;
              const rs = (cell.attrs?.rowspan as number) || 1;
              const inner = await blocks(cell.content);
              const c: any = { stack: inner.length ? inner : [' '] };
              if (cell.type === 'tableHeader') { c.fillColor = '#e8eef7'; c.bold = true; }
              if (cs > 1) c.colSpan = cs;
              if (rs > 1) c.rowSpan = rs;
              body[r][col] = c;
              for (let rr = r; rr < Math.min(rows.length, r + rs); rr++) for (let cc = col; cc < Math.min(cols, col + cs); cc++) if (rr !== r || cc !== col) body[rr][cc] = {};
              col += cs;
            }
            for (let cc = 0; cc < cols; cc++) if (body[r][cc] === null) body[r][cc] = { text: '' };
          }
          if (body.length) out.push({ table: { widths: Array(cols).fill('*'), body, headerRows: rows[0]?.content?.every((c) => c.type === 'tableHeader') ? 1 : 0 }, layout: { hLineColor: () => '#999999', vLineColor: () => '#999999', hLineWidth: () => 0.5, vLineWidth: () => 0.5 }, margin: [0, 2, 0, 10] } as Content);
          break;
        }
        case 'image': { const im = await image(n); if (im) out.push(im); break; }
      }
    }
    return out;
  }

  const content = await blocks(doc.content.content);
  const def: TDocumentDefinitions = {
    info: { title, creator: 'SlaxxOFFICE', producer: 'SlaxxOFFICE' },
    pageSize: meta.page.size.toUpperCase() as never,
    pageOrientation: meta.page.landscape ? 'landscape' : 'portrait',
    pageMargins: [m.left * MM, m.top * MM, m.right * MM, m.bottom * MM],
    defaultStyle: { font: 'Roboto', fontSize: 11, lineHeight: 1.15 },
    header: meta.header ? () => ({ text: meta.header, alignment: 'center', color: '#666666', fontSize: 9, margin: [m.left * MM, Math.max(10, m.top * MM * 0.45), m.right * MM, 0] }) : undefined,
    footer: meta.footer || meta.pageNumbers
      ? (current: number, total: number) => ({
          text: [meta.footer, meta.pageNumbers ? `${current} / ${total}` : ''].filter(Boolean).join('    '),
          alignment: 'center', color: '#666666', fontSize: 9, margin: [m.left * MM, Math.max(6, m.bottom * MM * 0.35), m.right * MM, 0],
        })
      : undefined,
    content,
  };
  const buf = await pdfMake.createPdf(def).getBuffer();
  return new Uint8Array(buf);
}
