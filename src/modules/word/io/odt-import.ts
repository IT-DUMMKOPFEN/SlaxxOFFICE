// SlaxxOFFICE – read .odt (OpenDocument Text) into the Word Editor model
import JSZip from 'jszip';
import { type JSONContent, type WordDoc, type TextStyle, defaultMeta, tidy, guessPageSize, styleToMarks, bytesToDataUrl, mimeFromName, hexColor, emptyDoc } from './model';

type El = Element;
const kids = (el: El | null | undefined): El[] => (el ? Array.from(el.children) : []);
const attr = (el: El | null | undefined, name: string) => el?.getAttribute(name) ?? null;

interface OdfStyle { indent?: number; hr?: boolean; family: string; parent?: string; text: TextStyle; align?: string; lineHeight?: string; breakBefore?: boolean; outline?: number; quote?: boolean; code?: boolean; listKind?: 'bullet' | 'ordered' }

function lengthToMm(v: string | null): number | null {
  if (!v) return null;
  const n = parseFloat(v);
  if (isNaN(n)) return null;
  if (v.endsWith('cm')) return n * 10;
  if (v.endsWith('mm')) return n;
  if (v.endsWith('in')) return n * 25.4;
  if (v.endsWith('pt')) return n * 0.3528;
  return n;
}

function readStyle(el: El): OdfStyle {
  const st: OdfStyle = { family: attr(el, 'style:family') ?? '', parent: attr(el, 'style:parent-style-name') ?? undefined, text: {} };
  const name = (attr(el, 'style:display-name') ?? attr(el, 'style:name') ?? '').toLowerCase();
  const lvl = attr(el, 'style:default-outline-level');
  if (lvl) st.outline = +lvl;
  const hm = /^(heading|überschrift)[ _]?(\d)$/.exec(name.replace(/_20_/g, ' '));
  if (hm) st.outline = +hm[2];
  if (name === 'title' || name === 'titel') st.outline = 1;
  if (/quot|zitat/.test(name)) st.quote = true;
  if (/preformat|code|quelltext|source text/.test(name)) st.code = true;
  if (/horizontal.line|horizontale linie/.test(name.replace(/_20_/g, ' '))) st.hr = true;
  const tableHeading = /table.heading|tabellen.überschrift/.test(name.replace(/_20_/g, ' '));
  for (const c of kids(el)) {
    if (c.nodeName === 'style:text-properties') {
      const t = st.text;
      const fw = attr(c, 'fo:font-weight'); if (fw) t.bold = fw === 'bold' || +fw >= 600;
      const fs = attr(c, 'fo:font-style'); if (fs) t.italic = fs === 'italic' || fs === 'oblique';
      const us = attr(c, 'style:text-underline-style'); if (us) t.underline = us !== 'none';
      const ls = attr(c, 'style:text-line-through-style'); if (ls) t.strike = ls !== 'none';
      const col = hexColor(attr(c, 'fo:color')); if (col && col !== '#000000') t.color = col;
      const size = attr(c, 'fo:font-size'); if (size && size.endsWith('pt')) t.fontSize = size;
      const font = attr(c, 'style:font-name') ?? attr(c, 'fo:font-family'); if (font) t.fontFamily = font.replace(/['"]/g, '');
      const bg = attr(c, 'fo:background-color'); if (bg && bg !== 'transparent') t.background = hexColor(bg) ?? undefined;
      const pos = attr(c, 'style:text-position'); if (pos) { if (/^super|^\d/.test(pos) && !pos.startsWith('0')) t.sup = true; if (/^sub|^-/.test(pos)) t.sub = true; }
    } else if (c.nodeName === 'style:paragraph-properties') {
      const a = attr(c, 'fo:text-align'); if (a) st.align = a;
      const lh = attr(c, 'fo:line-height'); if (lh && lh.endsWith('%')) st.lineHeight = String(parseFloat(lh) / 100);
      if (attr(c, 'fo:break-before') === 'page') st.breakBefore = true;
      const bb = attr(c, 'fo:border-bottom');
      if (bb && bb !== 'none') st.hr = true;
      const ml = lengthToMm(attr(c, 'fo:margin-left'));
      if (ml && ml >= 6) st.indent = Math.min(8, Math.round(ml / 12.5));
    }
  }
  // text properties of quote/code/table heading styles are shown by the editor itself
  if (st.quote || st.code || tableHeading) { st.text = {}; st.indent = undefined; }
  return st;
}

export async function importOdt(bytes: Uint8Array): Promise<WordDoc> {
  const zip = await JSZip.loadAsync(bytes);
  const parser = new DOMParser();
  const read = async (p: string) => {
    const f = zip.file(p);
    return f ? parser.parseFromString(await f.async('string'), 'application/xml') : null;
  };
  const content = await read('content.xml');
  if (!content) throw new Error('content.xml fehlt / missing');
  const stylesXml = await read('styles.xml');
  const meta = defaultMeta();

  const styles = new Map<string, OdfStyle>();
  const listStyles = new Map<string, Map<number, 'bullet' | 'ordered'>>();
  const collect = (root: Document | null) => {
    if (!root) return;
    for (const tag of ['style:style', 'style:default-style']) {
      for (const el of Array.from(root.getElementsByTagName(tag))) styles.set(attr(el, 'style:name') ?? '', readStyle(el));
    }
    for (const ls of Array.from(root.getElementsByTagName('text:list-style'))) {
      const levels = new Map<number, 'bullet' | 'ordered'>();
      for (const l of kids(ls)) {
        const lvl = +(attr(l, 'text:level') ?? 1);
        levels.set(lvl, l.nodeName === 'text:list-level-style-number' ? 'ordered' : 'bullet');
      }
      listStyles.set(attr(ls, 'style:name') ?? '', levels);
    }
  };
  collect(stylesXml);
  collect(content);

  const resolved = (name: string | null, depth = 0): OdfStyle | undefined => {
    if (!name) return undefined;
    const s = styles.get(name);
    if (!s || !s.parent || depth > 10) return s;
    const p = resolved(s.parent, depth + 1);
    return p ? { ...p, ...s, outline: s.outline ?? p.outline, quote: s.quote || p.quote, code: s.code || p.code, text: { ...p.text, ...s.text }, align: s.align ?? p.align } : s;
  };

  async function image(frame: El): Promise<JSONContent | null> {
    const img = Array.from(frame.getElementsByTagName('draw:image'))[0];
    const href = attr(img, 'xlink:href');
    if (!href || /^https?:/.test(href)) return null;
    const f = zip.file(href.replace(/^\.\//, ''));
    if (!f) return null;
    const src = bytesToDataUrl(await f.async('uint8array'), mimeFromName(href));
    const w = lengthToMm(attr(frame, 'svg:width'));
    const h = lengthToMm(attr(frame, 'svg:height'));
    return { type: 'image', attrs: { src, width: w ? Math.round(w * 3.78) : null, height: h ? Math.round(h * 3.78) : null, alt: attr(frame, 'draw:name') } };
  }

  async function inline(el: El, style: TextStyle, href?: string): Promise<JSONContent[]> {
    const out: JSONContent[] = [];
    const push = (text: string, s: TextStyle) => {
      if (!text) return;
      const marks = styleToMarks(href ? { ...s, href } : s);
      const last = out[out.length - 1];
      if (last && last.type === 'text' && JSON.stringify(last.marks ?? []) === JSON.stringify(marks)) { last.text += text; return; }
      out.push(marks.length ? { type: 'text', text, marks } : { type: 'text', text });
    };
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType === 3) { push((n.textContent ?? '').replace(/\s+/g, ' '), style); continue; }
      if (n.nodeType !== 1) continue;
      const c = n as El;
      switch (c.nodeName) {
        case 'text:span': out.push(...(await inline(c, { ...style, ...(resolved(attr(c, 'text:style-name'))?.text ?? {}) }, href))); break;
        case 'text:a': out.push(...(await inline(c, style, attr(c, 'xlink:href') ?? href))); break;
        case 'text:s': push(' '.repeat(+(attr(c, 'text:c') ?? 1)), style); break;
        case 'text:tab': push('\t', style); break;
        case 'text:line-break': out.push({ type: 'hardBreak' }); break;
        case 'draw:frame': { const im = await image(c); if (im) out.push(im); break; }
        case 'draw:a': out.push(...(await inline(c, style, href))); break;
        case 'text:note': break;
        case 'text:bookmark': case 'text:bookmark-start': case 'text:bookmark-end': case 'text:soft-page-break': break;
        default: out.push(...(await inline(c, style, href)));
      }
    }
    // collapse whitespace at the start of a paragraph like ODF does
    if (out[0]?.type === 'text') out[0].text = out[0].text!.replace(/^ +/, '');
    return out.filter((x) => x.type !== 'text' || x.text);
  }

  async function paragraph(el: El): Promise<JSONContent[]> {
    const st = resolved(attr(el, 'text:style-name'));
    const res: JSONContent[] = [];
    if (st?.breakBefore) res.push({ type: 'pageBreak' });
    const contentNodes = await inline(el, { ...(st?.text ?? {}) });
    if (st?.hr && !contentNodes.length) return [...res, { type: 'horizontalRule' }];
    const attrs: Record<string, unknown> = {};
    const a = st?.align;
    if (a) attrs.textAlign = a === 'center' ? 'center' : a === 'end' || a === 'right' ? 'right' : a === 'justify' ? 'justify' : null;
    if (st?.lineHeight && +st.lineHeight > 1.05) attrs.lineHeight = st.lineHeight;
    if (st?.indent) attrs.indent = st.indent;
    const outline = el.nodeName === 'text:h' ? +(attr(el, 'text:outline-level') ?? st?.outline ?? 1) : st?.outline;
    let node: JSONContent;
    if (st?.code) node = { type: 'codeBlock', content: contentNodes.length ? [{ type: 'text', text: contentNodes.map((c) => c.text ?? (c.type === 'hardBreak' ? '\n' : '')).join('') }] : undefined };
    else if (outline) {
      // headings: drop explicit font size/bold coming from the heading style
      for (const c of contentNodes) if (c.marks) { c.marks = c.marks.filter((m) => m.type !== 'bold' && m.type !== 'textStyle'); if (!c.marks.length) delete c.marks; }
      node = { type: 'heading', attrs: { ...attrs, level: Math.min(4, outline) }, content: contentNodes.length ? contentNodes : undefined };
    } else node = { type: 'paragraph', attrs, content: contentNodes.length ? contentNodes : undefined };
    if (st?.quote) node = { type: 'blockquote', content: [node] };
    res.push(node);
    return res;
  }

  async function list(el: El, level: number, styleName: string | null): Promise<JSONContent> {
    const sName = attr(el, 'text:style-name') ?? styleName;
    const kind = listStyles.get(sName ?? '')?.get(level) ?? 'bullet';
    const items: JSONContent[] = [];
    for (const it of kids(el)) {
      if (it.nodeName !== 'text:list-item' && it.nodeName !== 'text:list-header') continue;
      const content: JSONContent[] = [];
      for (const c of kids(it)) {
        if (c.nodeName === 'text:list') content.push(await list(c, level + 1, sName));
        else if (c.nodeName === 'text:p' || c.nodeName === 'text:h') {
          for (const p of await paragraph(c)) content.push(p.type === 'heading' ? { ...p, type: 'paragraph', attrs: {} } : p);
        }
      }
      if (!content.length || content[0].type !== 'paragraph') content.unshift({ type: 'paragraph' });
      items.push({ type: 'listItem', content });
    }
    return { type: kind === 'ordered' ? 'orderedList' : 'bulletList', content: items.length ? items : [{ type: 'listItem', content: [{ type: 'paragraph' }] }] };
  }

  async function table(el: El): Promise<JSONContent> {
    const rows: JSONContent[] = [];
    const walk = async (parent: El, header: boolean) => {
      for (const c of kids(parent)) {
        if (c.nodeName === 'table:table-header-rows') await walk(c, true);
        else if (c.nodeName === 'table:table-rows' || c.nodeName === 'table:table-row-group') await walk(c, header);
        else if (c.nodeName === 'table:table-row') {
          const cells: JSONContent[] = [];
          for (const cell of kids(c)) {
            if (cell.nodeName !== 'table:table-cell') continue;
            const content = await blocks(kids(cell));
            cells.push({
              type: header ? 'tableHeader' : 'tableCell',
              attrs: { colspan: +(attr(cell, 'table:number-columns-spanned') ?? 1), rowspan: +(attr(cell, 'table:number-rows-spanned') ?? 1), colwidth: null },
              content: content.length ? content : [{ type: 'paragraph' }],
            });
          }
          const rep = Math.min(50, +(attr(c, 'table:number-rows-repeated') ?? 1));
          for (let i = 0; i < rep; i++) if (cells.length) rows.push({ type: 'tableRow', content: cells });
        }
      }
    };
    await walk(el, false);
    return { type: 'table', content: rows };
  }

  async function blocks(els: El[]): Promise<JSONContent[]> {
    const out: JSONContent[] = [];
    for (const el of els) {
      switch (el.nodeName) {
        case 'text:p': case 'text:h': out.push(...(await paragraph(el))); break;
        case 'text:list': out.push(await list(el, 1, null)); break;
        case 'table:table': out.push(await table(el)); break;
        case 'text:section': case 'text:index-body': case 'text:table-of-content': out.push(...(await blocks(kids(el)))); break;
      }
    }
    return out;
  }

  const body = content.getElementsByTagName('office:text')[0];
  const docContent = await blocks(kids(body));

  // page layout from styles.xml
  if (stylesXml) {
    const master = stylesXml.getElementsByTagName('style:master-page')[0];
    const layoutName = attr(master, 'style:page-layout-name');
    const layout = Array.from(stylesXml.getElementsByTagName('style:page-layout')).find((l) => attr(l, 'style:name') === layoutName);
    const pp = layout?.getElementsByTagName('style:page-layout-properties')[0];
    if (pp) {
      const w = lengthToMm(attr(pp, 'fo:page-width'));
      const h = lengthToMm(attr(pp, 'fo:page-height'));
      if (w && h) Object.assign(meta.page, guessPageSize(w, h));
      const m = (n: string, d: number) => Math.round(lengthToMm(attr(pp, n)) ?? d);
      meta.page.margins = { top: m('fo:margin-top', 20), right: m('fo:margin-right', 20), bottom: m('fo:margin-bottom', 20), left: m('fo:margin-left', 20) };
    }
    const hf = (tag: string) => {
      const el = master?.getElementsByTagName(tag)[0];
      if (!el) return { text: '', page: false };
      const text = Array.from(el.getElementsByTagName('text:p')).map((p) => {
        const clone = p.cloneNode(true) as El;
        for (const pn of Array.from(clone.getElementsByTagName('text:page-number'))) pn.remove();
        return (clone.textContent ?? '').trim();
      }).filter(Boolean).join(' · ');
      return { text, page: el.getElementsByTagName('text:page-number').length > 0 };
    };
    const h = hf('style:header');
    const f = hf('style:footer');
    meta.header = h.text;
    meta.footer = f.text;
    meta.pageNumbers = h.page || f.page;
  }
  const tidied = tidy(docContent);
  return { content: { type: 'doc', content: tidied.length ? tidied : emptyDoc().content }, meta };
}
