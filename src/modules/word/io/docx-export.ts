// SlaxxOFFICE – write .docx with the "docx" library
import {
  Document, Packer, Paragraph, TextRun, ExternalHyperlink, ImageRun, Table, TableRow, TableCell, WidthType, HeadingLevel,
  AlignmentType, LineRuleType, PageBreak, Header, Footer, PageNumber, LevelFormat, PageOrientation, ShadingType, BorderStyle,
  type IRunOptions, type ParagraphChild,
} from 'docx';
import { type JSONContent, type WordDoc, PAGE_SIZES, marksToStyle, dataUrlToBytes, imageSize, fontSizePt, hexColor } from './model';

const MM_TO_TWIP = 56.692;
const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4];
const ALIGN: Record<string, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED,
};

function imageType(mime: string): 'png' | 'jpg' | 'gif' | 'bmp' | null {
  if (mime.includes('png')) return 'png';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  if (mime.includes('gif')) return 'gif';
  if (mime.includes('bmp')) return 'bmp';
  return null;
}

async function toPng(url: string): Promise<Uint8Array | null> {
  // webp/svg etc. are converted with a canvas
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d')!.drawImage(img, 0, 0);
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  } catch { return null; }
}

export async function exportDocx(doc: WordDoc): Promise<Uint8Array> {
  const { meta } = doc;
  const [pw, ph] = PAGE_SIZES[meta.page.size];
  const contentWidthPx = ((meta.page.landscape ? ph : pw) - meta.page.margins.left - meta.page.margins.right) * 3.78;

  async function runs(nodes: JSONContent[] | undefined, extra: Partial<IRunOptions> = {}): Promise<ParagraphChild[]> {
    const out: ParagraphChild[] = [];
    for (const n of nodes ?? []) {
      if (n.type === 'text') {
        const s = marksToStyle(n.marks as never);
        const parts = (n.text ?? '').split('\t');
        const opt: IRunOptions = {
          ...extra,
          bold: s.bold || extra.bold, italics: s.italic || extra.italics, strike: s.strike,
          underline: s.underline || s.href ? {} : undefined,
          color: s.href ? '0563C1' : hexColor(s.color)?.slice(1),
          size: s.fontSize ? Math.round(fontSizePt(s.fontSize) * 2) : extra.size,
          font: s.code ? 'Courier New' : s.fontFamily?.split(',')[0].replace(/["']/g, '').trim() || extra.font,
          superScript: s.sup, subScript: s.sub,
          shading: s.background ? { type: ShadingType.CLEAR, fill: hexColor(s.background)?.slice(1) ?? 'FFFF00', color: 'auto' } : undefined,
        };
        const run = new TextRun({ ...opt, children: parts.flatMap((p, i) => (i ? ['\t', p] : [p])) as never });
        out.push(s.href ? new ExternalHyperlink({ link: s.href, children: [run] }) : run);
      } else if (n.type === 'hardBreak') {
        out.push(new TextRun({ break: 1 }));
      } else if (n.type === 'image' && typeof n.attrs?.src === 'string') {
        const d = dataUrlToBytes(n.attrs.src);
        if (!d) continue;
        let type = imageType(d.mime);
        let data = d.bytes;
        if (!type) { const png = await toPng(n.attrs.src); if (!png) continue; data = png; type = 'png'; }
        const nat = imageSize(data) ?? { w: 300, h: 200 };
        let w = +(n.attrs.width ?? 0) || nat.w;
        let h = +(n.attrs.height ?? 0) || Math.round((w * nat.h) / nat.w);
        if (w > contentWidthPx) { h = Math.round((h * contentWidthPx) / w); w = Math.round(contentWidthPx); }
        out.push(new ImageRun({ type, data, transformation: { width: w, height: h }, altText: n.attrs.alt ? { name: 'image', description: String(n.attrs.alt), title: '' } : undefined } as never));
      }
    }
    return out;
  }

  function paraOpts(n: JSONContent) {
    const a = (n.attrs ?? {}) as Record<string, unknown>;
    return {
      alignment: a.textAlign ? ALIGN[a.textAlign as string] : undefined,
      spacing: a.lineHeight ? { line: Math.round(parseFloat(a.lineHeight as string) * 240), lineRule: LineRuleType.AUTO } : undefined,
      indent: a.indent ? { left: Math.round((a.indent as number) * 709) } : undefined,
    };
  }

  async function blocks(nodes: JSONContent[] | undefined, ctx: { list?: { ref: string; level: number }; quote?: boolean; bullet?: boolean } = {}): Promise<(Paragraph | Table)[]> {
    const out: (Paragraph | Table)[] = [];
    for (const n of nodes ?? []) {
      switch (n.type) {
        case 'paragraph':
          out.push(new Paragraph({
            ...paraOpts(n),
            style: ctx.quote ? 'Quote' : undefined,
            numbering: ctx.list && ctx.bullet ? { reference: ctx.list.ref, level: ctx.list.level } : undefined,
            ...(ctx.list && !ctx.bullet ? { indent: { left: 720 * (ctx.list.level + 1) } } : {}),
            children: await runs(n.content),
          }));
          if (ctx.bullet) ctx = { ...ctx, bullet: false }; // only the first paragraph of a list item carries the bullet
          break;
        case 'heading': {
          const level = Math.min(4, (n.attrs?.level as number) ?? 1);
          out.push(new Paragraph({ ...paraOpts(n), heading: HEADINGS[level - 1], children: await runs(n.content) }));
          break;
        }
        case 'blockquote':
          out.push(...(await blocks(n.content, { ...ctx, quote: true })));
          break;
        case 'codeBlock': {
          const lines = (n.content ?? []).map((c) => c.text ?? '').join('').split('\n');
          for (const l of lines) out.push(new Paragraph({ style: 'Code', children: [new TextRun({ text: l, font: 'Courier New' })] }));
          break;
        }
        case 'bulletList': case 'orderedList': {
          const level = ctx.list ? ctx.list.level + 1 : 0;
          const ref = n.type === 'bulletList' ? 'slaxx-bullets' : `slaxx-numbers-${numberingCount++}`;
          if (n.type === 'orderedList') orderedRefs.push({ ref, start: (n.attrs?.start as number) ?? 1 });
          for (const item of n.content ?? []) out.push(...(await blocks(item.content, { list: { ref, level: Math.min(8, level) }, bullet: true })));
          break;
        }
        case 'horizontalRule':
          out.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '999999', space: 1 } }, children: [] }));
          break;
        case 'pageBreak':
          out.push(new Paragraph({ children: [new PageBreak()] }));
          break;
        case 'table': {
          const rows: TableRow[] = [];
          for (const row of n.content ?? []) {
            const cells: TableCell[] = [];
            for (const cell of row.content ?? []) {
              const kidsB = await blocks(cell.content);
              cells.push(new TableCell({
                children: kidsB.length ? kidsB : [new Paragraph('')],
                columnSpan: (cell.attrs?.colspan as number) > 1 ? (cell.attrs!.colspan as number) : undefined,
                rowSpan: (cell.attrs?.rowspan as number) > 1 ? (cell.attrs!.rowspan as number) : undefined,
                shading: cell.type === 'tableHeader' ? { type: ShadingType.CLEAR, fill: 'E8EEF7', color: 'auto' } : undefined,
              }));
            }
            rows.push(new TableRow({ children: cells, tableHeader: row.content?.[0]?.type === 'tableHeader' }));
          }
          if (rows.length) out.push(new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }));
          break;
        }
        case 'image':
          out.push(new Paragraph({ children: await runs([n]) }));
          break;
      }
    }
    return out;
  }

  let numberingCount = 0;
  const orderedRefs: { ref: string; start: number }[] = [];
  const children = await blocks(doc.content.content);
  // Word needs a paragraph after a table at the end of the document
  if (!children.length || children[children.length - 1] instanceof Table) children.push(new Paragraph(''));

  const bulletChars = ['•', '◦', '▪', '•', '◦', '▪', '•', '◦', '▪'];
  const numberFormats = [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN];
  const footerChildren: ParagraphChild[] = [];
  if (meta.footer) footerChildren.push(new TextRun(meta.footer + (meta.pageNumbers ? '    ' : '')));
  if (meta.pageNumbers) footerChildren.push(new TextRun({ children: [PageNumber.CURRENT] }));

  const document = new Document({
    creator: 'SlaxxOFFICE',
    styles: {
      default: { document: { run: { font: 'Calibri', size: 22 }, paragraph: { spacing: { after: 120 } } } },
      paragraphStyles: [
        ...[20, 16, 13.5, 12].map((size, i) => ({
          id: `Heading${i + 1}`, name: `heading ${i + 1}`, basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { bold: true, size: size * 2, color: '1F3864', italics: i === 3 }, paragraph: { spacing: { before: 280, after: 120 }, keepNext: true, outlineLevel: i },
        })),
        { id: 'Quote', name: 'Quote', basedOn: 'Normal', run: { italics: true, color: '555555' }, paragraph: { indent: { left: 720 } } },
        { id: 'Code', name: 'Code', basedOn: 'Normal', run: { font: 'Courier New', size: 20 }, paragraph: { spacing: { after: 0 } } },
      ],
    },
    numbering: {
      config: [
        {
          reference: 'slaxx-bullets',
          levels: bulletChars.map((text, level) => ({ level, format: LevelFormat.BULLET, text, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } } })),
        },
        ...orderedRefs.map(({ ref, start }) => ({
          reference: ref,
          levels: Array.from({ length: 9 }, (_, level) => ({
            level, format: numberFormats[level % 3], text: `%${level + 1}.`, start: level === 0 ? start : 1, alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
          })),
        })),
      ],
    },
    sections: [{
      properties: {
        page: {
          size: { width: Math.round(pw * MM_TO_TWIP), height: Math.round(ph * MM_TO_TWIP), orientation: meta.page.landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
          margin: {
            top: Math.round(meta.page.margins.top * MM_TO_TWIP), right: Math.round(meta.page.margins.right * MM_TO_TWIP),
            bottom: Math.round(meta.page.margins.bottom * MM_TO_TWIP), left: Math.round(meta.page.margins.left * MM_TO_TWIP),
          },
        },
      },
      headers: meta.header ? { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: meta.header, color: '666666' })] })] }) } : undefined,
      footers: footerChildren.length ? { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: footerChildren })] }) } : undefined,
      children,
    }],
  });
  return new Uint8Array(await Packer.toArrayBuffer(document));
}
