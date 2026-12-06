// SlaxxOFFICE – write .odt (OpenDocument Text)
import JSZip from 'jszip';
import { type JSONContent, type WordDoc, PAGE_SIZES, marksToStyle, dataUrlToBytes, imageSize, fontSizePt, hexColor, type TextStyle } from './model';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" ' +
  'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" ' +
  'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" ' +
  'xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" ' +
  'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:loext="urn:org:documentfoundation:names:experimental:office:xmlns:loext:1.0" office:version="1.3"';

export async function exportOdt(doc: WordDoc): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
  const auto: string[] = [];
  const textStyles = new Map<string, string>();
  const paraStyles = new Map<string, string>();
  const pictures: { path: string; mime: string }[] = [];
  let imgCount = 0;
  let tableCount = 0;

  function textStyleName(s: TextStyle): string | null {
    const props: string[] = [];
    if (s.bold) props.push('fo:font-weight="bold" style:font-weight-asian="bold" style:font-weight-complex="bold"');
    if (s.italic) props.push('fo:font-style="italic" style:font-style-asian="italic" style:font-style-complex="italic"');
    if (s.underline || s.href) props.push('style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"');
    if (s.strike) props.push('style:text-line-through-style="solid"');
    const col = s.href && !s.color ? '#0563c1' : hexColor(s.color);
    if (col) props.push(`fo:color="${col}"`);
    if (s.background) props.push(`fo:background-color="${hexColor(s.background) ?? '#ffff00'}"`);
    if (s.fontSize) props.push(`fo:font-size="${fontSizePt(s.fontSize)}pt"`);
    if (s.fontFamily || s.code) props.push(`fo:font-family="${esc((s.code ? 'Courier New' : s.fontFamily!).split(',')[0].replace(/["']/g, '').trim())}"`);
    if (s.sup) props.push('style:text-position="super 58%"');
    if (s.sub) props.push('style:text-position="sub 58%"');
    if (!props.length) return null;
    const key = props.join(' ');
    let name = textStyles.get(key);
    if (!name) {
      name = `T${textStyles.size + 1}`;
      textStyles.set(key, name);
      auto.push(`<style:style style:name="${name}" style:family="text"><style:text-properties ${key}/></style:style>`);
    }
    return name;
  }

  function paraStyleName(n: JSONContent, parent: string, breakBefore = false): string {
    const a = (n.attrs ?? {}) as Record<string, unknown>;
    const props: string[] = [];
    if (a.textAlign && a.textAlign !== 'left') props.push(`fo:text-align="${a.textAlign === 'right' ? 'end' : a.textAlign}"`);
    if (a.lineHeight) props.push(`fo:line-height="${Math.round(parseFloat(a.lineHeight as string) * 100)}%"`);
    if (a.indent) props.push(`fo:margin-left="${((a.indent as number) * 1.25).toFixed(2)}cm"`);
    if (breakBefore) props.push('fo:break-before="page"');
    if (!props.length) return parent;
    const key = parent + '|' + props.join(' ');
    let name = paraStyles.get(key);
    if (!name) {
      name = `P${paraStyles.size + 1}`;
      paraStyles.set(key, name);
      auto.push(`<style:style style:name="${name}" style:family="paragraph" style:parent-style-name="${parent}"><style:paragraph-properties ${props.join(' ')}/></style:style>`);
    }
    return name;
  }

  async function inline(nodes: JSONContent[] | undefined): Promise<string> {
    let out = '';
    for (const n of nodes ?? []) {
      if (n.type === 'text') {
        const s = marksToStyle(n.marks as never);
        let t = esc(n.text ?? '').replace(/\t/g, '<text:tab/>').replace(/ {2,}/g, (m) => ` <text:s text:c="${m.length - 1}"/>`);
        const st = textStyleName(s);
        if (st) t = `<text:span text:style-name="${st}">${t}</text:span>`;
        if (s.href) t = `<text:a xlink:type="simple" xlink:href="${esc(s.href)}">${t}</text:a>`;
        out += t;
      } else if (n.type === 'hardBreak') out += '<text:line-break/>';
      else if (n.type === 'image' && typeof n.attrs?.src === 'string') {
        const d = dataUrlToBytes(n.attrs.src);
        if (!d) continue;
        const ext = d.mime.split('/')[1]?.replace('jpeg', 'jpg').replace('svg+xml', 'svg') ?? 'png';
        const path = `Pictures/image${++imgCount}.${ext}`;
        zip.file(path, d.bytes);
        pictures.push({ path, mime: d.mime });
        const nat = imageSize(d.bytes) ?? { w: 300, h: 200 };
        const wPx = +(n.attrs.width ?? 0) || nat.w;
        const hPx = +(n.attrs.height ?? 0) || Math.round((wPx * nat.h) / nat.w);
        out += `<draw:frame draw:name="Bild${imgCount}" text:anchor-type="as-char" svg:width="${(wPx / 3.78).toFixed(2)}mm" svg:height="${(hPx / 3.78).toFixed(2)}mm" draw:z-index="0"><draw:image xlink:href="${path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/>${n.attrs.alt ? `<svg:desc>${esc(String(n.attrs.alt))}</svg:desc>` : ''}</draw:frame>`;
      }
    }
    return out;
  }

  let pendingBreak = false;
  async function blocks(nodes: JSONContent[] | undefined, parentStyle = 'Standard'): Promise<string> {
    let out = '';
    for (const n of nodes ?? []) {
      const brk = pendingBreak;
      switch (n.type) {
        case 'paragraph':
          pendingBreak = false;
          out += `<text:p text:style-name="${paraStyleName(n, parentStyle, brk)}">${await inline(n.content)}</text:p>`;
          break;
        case 'heading': {
          pendingBreak = false;
          const lvl = Math.min(4, (n.attrs?.level as number) ?? 1);
          out += `<text:h text:style-name="${paraStyleName(n, `Heading_20_${lvl}`, brk)}" text:outline-level="${lvl}">${await inline(n.content)}</text:h>`;
          break;
        }
        case 'blockquote': out += await blocks(n.content, 'Quotations'); break;
        case 'codeBlock': {
          pendingBreak = false;
          const lines = (n.content ?? []).map((c) => c.text ?? '').join('').split('\n');
          for (const l of lines) out += `<text:p text:style-name="Preformatted_20_Text">${esc(l).replace(/ {2,}/g, (m) => ` <text:s text:c="${m.length - 1}"/>`).replace(/\t/g, '<text:tab/>')}</text:p>`;
          break;
        }
        case 'bulletList': case 'orderedList': {
          const ls = n.type === 'bulletList' ? 'L1' : 'L2';
          out += `<text:list text:style-name="${ls}">`;
          for (const item of n.content ?? []) out += `<text:list-item>${await blocks(item.content, 'List_20_Paragraph')}</text:list-item>`;
          out += '</text:list>';
          break;
        }
        case 'horizontalRule': out += '<text:p text:style-name="Horizontal_20_Line"/>'; break;
        case 'pageBreak': pendingBreak = true; break;
        case 'table': {
          const name = `Table${++tableCount}`;
          const cols = Math.max(1, ...(n.content ?? []).map((r) => (r.content ?? []).reduce((a, c) => a + ((c.attrs?.colspan as number) || 1), 0)));
          auto.push(`<style:style style:name="${name}" style:family="table"><style:table-properties style:width="17cm" table:align="margins"/></style:style>`);
          out += `<table:table table:name="${name}" table:style-name="${name}"><table:table-column table:number-columns-repeated="${cols}"/>`;
          const rows = n.content ?? [];
          const headerRows = rows.length > 1 && rows[0].content?.every((c) => c.type === 'tableHeader') ? 1 : 0;
          if (headerRows) out += '<table:table-header-rows>';
          for (let r = 0; r < rows.length; r++) {
            out += '<table:table-row>';
            for (const cell of rows[r].content ?? []) {
              const cs = (cell.attrs?.colspan as number) || 1;
              const rs = (cell.attrs?.rowspan as number) || 1;
              out += `<table:table-cell table:style-name="Cell" office:value-type="string"${cs > 1 ? ` table:number-columns-spanned="${cs}"` : ''}${rs > 1 ? ` table:number-rows-spanned="${rs}"` : ''}>`;
              out += await blocks(cell.content, cell.type === 'tableHeader' ? 'Table_20_Heading' : 'Table_20_Contents');
              out += '</table:table-cell>';
              for (let i = 1; i < cs; i++) out += '<table:covered-table-cell/>';
            }
            out += '</table:table-row>';
            if (headerRows && r === 0) out += '</table:table-header-rows>';
          }
          out += '</table:table>';
          break;
        }
        case 'image': out += `<text:p text:style-name="Standard">${await inline([n])}</text:p>`; break;
      }
    }
    return out;
  }

  const body = await blocks(doc.content.content);
  auto.push('<style:style style:name="Cell" style:family="table-cell"><style:table-cell-properties fo:padding="0.1cm" fo:border="0.5pt solid #999999"/></style:style>');

  const listStyles =
    '<text:list-style style:name="L1">' +
    Array.from({ length: 9 }, (_, i) => `<text:list-level-style-bullet text:level="${i + 1}" text:bullet-char="${['•', '◦', '▪'][i % 3]}"><style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" fo:text-indent="-0.635cm" fo:margin-left="${(0.635 * (i + 2)).toFixed(3)}cm"/></style:list-level-properties></text:list-level-style-bullet>`).join('') +
    '</text:list-style><text:list-style style:name="L2">' +
    Array.from({ length: 9 }, (_, i) => `<text:list-level-style-number text:level="${i + 1}" style:num-suffix="." style:num-format="${['1', 'a', 'i'][i % 3]}"><style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" fo:text-indent="-0.635cm" fo:margin-left="${(0.635 * (i + 2)).toFixed(3)}cm"/></style:list-level-properties></text:list-level-style-number>`).join('') +
    '</text:list-style>';

  zip.file('content.xml', `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${NS}><office:automatic-styles>${auto.join('')}${listStyles}</office:automatic-styles><office:body><office:text>${body || '<text:p text:style-name="Standard"/>'}</office:text></office:body></office:document-content>`);

  const { meta } = doc;
  const [pw, ph] = PAGE_SIZES[meta.page.size];
  const [w, h] = meta.page.landscape ? [ph, pw] : [pw, ph];
  const m = meta.page.margins;
  const heading = (l: number, size: number) =>
    `<style:style style:name="Heading_20_${l}" style:display-name="Heading ${l}" style:family="paragraph" style:parent-style-name="Heading" style:next-style-name="Standard" style:default-outline-level="${l}" style:class="text"><style:text-properties fo:font-size="${size}pt" fo:font-weight="bold"/></style:style>`;
  const footer = [meta.footer ? esc(meta.footer) : '', meta.pageNumbers ? '<text:page-number text:select-page="current">1</text:page-number>' : ''].filter(Boolean).join('    ');
  zip.file('styles.xml', `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles ${NS}><office:styles>
<style:default-style style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.21cm"/><style:text-properties fo:font-size="11pt" style:font-name="Calibri" fo:font-family="Calibri, Carlito, sans-serif" fo:language="de" fo:country="DE"/></style:default-style>
<style:style style:name="Standard" style:family="paragraph" style:class="text"/>
<style:style style:name="Heading" style:family="paragraph" style:parent-style-name="Standard" style:next-style-name="Standard" style:class="text"><style:paragraph-properties fo:margin-top="0.42cm" fo:margin-bottom="0.21cm" fo:keep-with-next="always"/></style:style>
${heading(1, 20)}${heading(2, 16)}${heading(3, 13.5)}${heading(4, 12)}
<style:style style:name="Quotations" style:family="paragraph" style:parent-style-name="Standard" style:class="html"><style:paragraph-properties fo:margin-left="1cm" fo:margin-right="1cm"/><style:text-properties fo:font-style="italic" fo:color="#555555"/></style:style>
<style:style style:name="Preformatted_20_Text" style:display-name="Preformatted Text" style:family="paragraph" style:parent-style-name="Standard" style:class="html"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0cm"/><style:text-properties fo:font-family="'Courier New', monospace" fo:font-size="10pt"/></style:style>
<style:style style:name="List_20_Paragraph" style:display-name="List Paragraph" style:family="paragraph" style:parent-style-name="Standard"/>
<style:style style:name="Table_20_Contents" style:display-name="Table Contents" style:family="paragraph" style:parent-style-name="Standard"/>
<style:style style:name="Table_20_Heading" style:display-name="Table Heading" style:family="paragraph" style:parent-style-name="Table_20_Contents"><style:text-properties fo:font-weight="bold"/></style:style>
<style:style style:name="Horizontal_20_Line" style:display-name="Horizontal Line" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:border-bottom="0.5pt solid #999999"/></style:style>
<style:style style:name="Header" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:text-align="center"/><style:text-properties fo:color="#666666"/></style:style>
<style:style style:name="Footer" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:text-align="center"/></style:style>
</office:styles><office:automatic-styles>
<style:page-layout style:name="pm1"><style:page-layout-properties fo:page-width="${w}mm" fo:page-height="${h}mm" style:print-orientation="${meta.page.landscape ? 'landscape' : 'portrait'}" fo:margin-top="${m.top}mm" fo:margin-bottom="${m.bottom}mm" fo:margin-left="${m.left}mm" fo:margin-right="${m.right}mm"/></style:page-layout>
</office:automatic-styles><office:master-styles><style:master-page style:name="Standard" style:page-layout-name="pm1">${meta.header ? `<style:header><text:p text:style-name="Header">${esc(meta.header)}</text:p></style:header>` : ''}${footer ? `<style:footer><text:p text:style-name="Footer">${footer}</text:p></style:footer>` : ''}</style:master-page></office:master-styles></office:document-styles>`);

  zip.file('meta.xml', `<?xml version="1.0" encoding="UTF-8"?><office:document-meta ${NS}><office:meta><meta:generator>SlaxxOFFICE</meta:generator><meta:creation-date>${new Date().toISOString().slice(0, 19)}</meta:creation-date></office:meta></office:document-meta>`);
  zip.file('META-INF/manifest.xml', `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">
<manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.text"/>
<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
${pictures.map((p) => `<manifest:file-entry manifest:full-path="${p.path}" manifest:media-type="${p.mime}"/>`).join('\n')}
</manifest:manifest>`);
  return zip.generateAsync({ type: 'uint8array', mimeType: 'application/vnd.oasis.opendocument.text', compression: 'DEFLATE' });
}
