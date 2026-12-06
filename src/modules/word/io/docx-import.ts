// SlaxxOFFICE – read .docx (Office Open XML) into the Word Editor model
import JSZip from 'jszip';
import {
  type JSONContent, type WordDoc, type TextStyle, defaultMeta, tidy, guessPageSize, styleToMarks, bytesToDataUrl, mimeFromName, hexColor, emptyDoc,
} from './model';

type El = Element;
const kids = (el: El | null | undefined, name?: string): El[] =>
  el ? Array.from(el.children).filter((c) => !name || c.nodeName === name) : [];
const kid = (el: El | null | undefined, name: string): El | null => kids(el, name)[0] ?? null;
const val = (el: El | null | undefined, attr = 'w:val') => el?.getAttribute(attr) ?? null;
const onOff = (el: El | null) => !!el && !['0', 'false', 'off', 'none'].includes(val(el) ?? 'true');

const HIGHLIGHT: Record<string, string> = {
  yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', blue: '#0000ff', red: '#ff0000', darkBlue: '#00008b',
  darkCyan: '#008b8b', darkGreen: '#006400', darkMagenta: '#800080', darkRed: '#8b0000', darkYellow: '#808000', darkGray: '#808080',
  lightGray: '#c0c0c0', black: '#000000', white: '#ffffff',
};

interface StyleDef { hr?: boolean; heading?: number; quote?: boolean; code?: boolean; title?: boolean; run: TextStyle; align?: string; basedOn?: string; numId?: string; ilvl?: number }

function parseRunProps(rPr: El | null, base: TextStyle = {}): TextStyle {
  const s: TextStyle = { ...base };
  if (!rPr) return s;
  const b = kid(rPr, 'w:b'); if (b) s.bold = onOff(b);
  const i = kid(rPr, 'w:i'); if (i) s.italic = onOff(i);
  const u = kid(rPr, 'w:u'); if (u) s.underline = (val(u) ?? 'single') !== 'none';
  const st = kid(rPr, 'w:strike') ?? kid(rPr, 'w:dstrike'); if (st) s.strike = onOff(st);
  const c = val(kid(rPr, 'w:color')); if (c && c !== 'auto' && c !== '000000') s.color = '#' + c.toLowerCase();
  const sz = val(kid(rPr, 'w:sz')); if (sz) s.fontSize = parseInt(sz, 10) / 2 + 'pt';
  const f = kid(rPr, 'w:rFonts'); const fn = f && (val(f, 'w:ascii') ?? val(f, 'w:hAnsi')); if (fn) s.fontFamily = fn;
  const hl = val(kid(rPr, 'w:highlight')); if (hl && hl !== 'none' && HIGHLIGHT[hl]) s.background = HIGHLIGHT[hl];
  const shd = val(kid(rPr, 'w:shd'), 'w:fill'); if (shd && shd !== 'auto' && shd !== 'FFFFFF' && !s.background) s.background = '#' + shd.toLowerCase();
  const va = val(kid(rPr, 'w:vertAlign')); if (va === 'superscript') s.sup = true; else if (va === 'subscript') s.sub = true;
  return s;
}

function parseStyles(xml: Document | null) {
  const map = new Map<string, StyleDef>();
  let defaults: TextStyle = {};
  if (!xml) return { map, defaults };
  const root = xml.documentElement;
  const dd = kid(kid(kid(root, 'w:docDefaults'), 'w:rPrDefault'), 'w:rPr');
  defaults = parseRunProps(dd);
  for (const st of kids(root, 'w:style')) {
    const id = st.getAttribute('w:styleId') ?? '';
    const name = (val(kid(st, 'w:name')) ?? id).toLowerCase();
    const def: StyleDef = { run: parseRunProps(kid(st, 'w:rPr')), basedOn: val(kid(st, 'w:basedOn')) ?? undefined };
    const hm = /^(heading|überschrift|titre|titolo|kop)\s*(\d)$/.exec(name) ?? /^heading(\d)$/i.exec(id);
    if (hm) def.heading = parseInt(hm[hm.length - 1], 10);
    const lvl = val(kid(kid(st, 'w:pPr'), 'w:outlineLvl'));
    if (lvl && def.heading === undefined && +lvl < 9) def.heading = +lvl + 1;
    if (name === 'title' || name === 'titel') def.heading = 1;
    if (name === 'subtitle' || name === 'untertitel') def.heading = 2;
    if (/quot|zitat/.test(name)) def.quote = true;
    if (/preformat|code|plain text|nur text|quelltext/.test(name)) def.code = true;
    if (/horizontal ?line|horizontale linie/.test(name)) def.hr = true;
    if (/table ?heading|tabellen.?überschrift/.test(name)) def.run = {};
    const jc = val(kid(kid(st, 'w:pPr'), 'w:jc')); if (jc) def.align = jc;
    const num = kid(kid(st, 'w:pPr'), 'w:numPr');
    if (num) { def.numId = val(kid(num, 'w:numId')) ?? undefined; def.ilvl = +(val(kid(num, 'w:ilvl')) ?? 0); }
    map.set(id, def);
  }
  // resolve basedOn for run props/headings
  const resolve = (id: string, depth = 0): StyleDef | undefined => {
    const d = map.get(id);
    if (!d || !d.basedOn || depth > 10) return d;
    const parent = resolve(d.basedOn, depth + 1);
    if (!parent) return d;
    return { ...parent, ...d, heading: d.heading ?? parent.heading, run: { ...parent.run, ...d.run } };
  };
  const resolved = new Map<string, StyleDef>();
  for (const id of map.keys()) resolved.set(id, resolve(id)!);
  return { map: resolved, defaults };
}

/** numId -> ilvl -> 'bullet' | 'ordered' */
function parseNumbering(xml: Document | null) {
  const abstract = new Map<string, Map<number, { kind: 'bullet' | 'ordered' | 'none'; start: number }>>();
  const nums = new Map<string, string>();
  if (!xml) return (numId: string, ilvl: number) => ({ kind: 'bullet' as 'bullet' | 'ordered' | 'none', start: 1, ilvl, numId });
  const root = xml.documentElement;
  for (const a of kids(root, 'w:abstractNum')) {
    const lv = new Map<number, { kind: 'bullet' | 'ordered' | 'none'; start: number }>();
    for (const l of kids(a, 'w:lvl')) {
      const fmt = val(kid(l, 'w:numFmt')) ?? 'bullet';
      lv.set(+(l.getAttribute('w:ilvl') ?? 0), { kind: fmt === 'none' ? 'none' : fmt === 'bullet' ? 'bullet' : 'ordered', start: +(val(kid(l, 'w:start')) ?? 1) });
    }
    abstract.set(a.getAttribute('w:abstractNumId') ?? '', lv);
  }
  for (const n of kids(root, 'w:num')) nums.set(n.getAttribute('w:numId') ?? '', val(kid(n, 'w:abstractNumId')) ?? '');
  return (numId: string, ilvl: number) => {
    const lv = abstract.get(nums.get(numId) ?? '')?.get(ilvl);
    return { kind: lv?.kind ?? 'bullet', start: lv?.start ?? 1, ilvl, numId };
  };
}

export async function importDocx(bytes: Uint8Array): Promise<WordDoc> {
  const zip = await JSZip.loadAsync(bytes);
  const parser = new DOMParser();
  const readXml = async (path: string) => {
    const f = zip.file(path);
    return f ? parser.parseFromString(await f.async('string'), 'application/xml') : null;
  };
  // main document path from [Content_Types] / _rels
  let mainPath = 'word/document.xml';
  const rootRels = await readXml('_rels/.rels');
  for (const r of kids(rootRels?.documentElement, 'Relationship')) {
    if ((r.getAttribute('Type') ?? '').endsWith('/officeDocument')) mainPath = (r.getAttribute('Target') ?? mainPath).replace(/^\//, '');
  }
  const dir = mainPath.includes('/') ? mainPath.slice(0, mainPath.lastIndexOf('/') + 1) : '';
  const docXml = await readXml(mainPath);
  if (!docXml) throw new Error('word/document.xml fehlt / missing');
  const relsXml = await readXml(dir + '_rels/' + mainPath.slice(dir.length) + '.rels');
  const rels = new Map<string, { target: string; external: boolean }>();
  for (const r of kids(relsXml?.documentElement, 'Relationship')) {
    rels.set(r.getAttribute('Id') ?? '', { target: r.getAttribute('Target') ?? '', external: r.getAttribute('TargetMode') === 'External' });
  }
  const { map: styles, defaults } = parseStyles(await readXml(dir + 'styles.xml'));
  const numbering = parseNumbering(await readXml(dir + 'numbering.xml'));
  const meta = defaultMeta();

  const imageCache = new Map<string, string>();
  async function imageSrc(rid: string): Promise<string | null> {
    const rel = rels.get(rid);
    if (!rel || rel.external) return null;
    const path = rel.target.startsWith('/') ? rel.target.slice(1) : dir + rel.target;
    if (imageCache.has(path)) return imageCache.get(path)!;
    const f = zip.file(path);
    if (!f) return null;
    const url = bytesToDataUrl(await f.async('uint8array'), mimeFromName(path));
    imageCache.set(path, url);
    return url;
  }

  // ---------------------------------------------------------------- runs
  async function inlineContent(p: El, baseStyle: TextStyle, href?: string): Promise<JSONContent[]> {
    const out: JSONContent[] = [];
    const pushText = (text: string, s: TextStyle) => {
      if (!text) return;
      const marks = styleToMarks(href ? { ...s, href } : s);
      out.push(marks.length ? { type: 'text', text, marks } : { type: 'text', text });
    };
    for (const node of Array.from(p.children)) {
      switch (node.nodeName) {
        case 'w:r': {
          const rPr = kid(node, 'w:rPr');
          const rs = val(kid(rPr, 'w:rStyle'));
          let s = parseRunProps(rPr, { ...baseStyle, ...(rs ? styles.get(rs)?.run : {}) });
          if (rs && styles.get(rs)?.code) s = { ...s, code: true };
          for (const c of Array.from(node.children)) {
            switch (c.nodeName) {
              case 'w:t': pushText(c.textContent ?? '', s); break;
              case 'w:tab': pushText('\t', s); break;
              case 'w:noBreakHyphen': pushText('‑', s); break;
              case 'w:softHyphen': pushText('­', s); break;
              case 'w:sym': {
                const ch = c.getAttribute('w:char');
                if (ch) pushText(String.fromCharCode(parseInt(ch, 16) & 0xffff), s);
                break;
              }
              case 'w:br': case 'w:cr':
                if (c.getAttribute('w:type') === 'page') out.push({ type: '__pageBreak' });
                else out.push({ type: 'hardBreak' });
                break;
              case 'w:drawing': case 'w:pict': case 'mc:AlternateContent': {
                const blip = c.getElementsByTagName('a:blip')[0] ?? c.getElementsByTagName('v:imagedata')[0];
                const rid = blip?.getAttribute('r:embed') ?? blip?.getAttribute('r:id');
                if (rid) {
                  const src = await imageSrc(rid);
                  if (src) {
                    const ext = c.getElementsByTagName('wp:extent')[0];
                    const w = ext ? Math.round(+(ext.getAttribute('cx') ?? 0) / 9525) : null;
                    const h = ext ? Math.round(+(ext.getAttribute('cy') ?? 0) / 9525) : null;
                    const alt = c.getElementsByTagName('wp:docPr')[0]?.getAttribute('descr') ?? null;
                    out.push({ type: 'image', attrs: { src, width: w || null, height: h || null, alt } });
                  }
                }
                break;
              }
            }
          }
          break;
        }
        case 'w:hyperlink': {
          const rid = node.getAttribute('r:id');
          const anchor = node.getAttribute('w:anchor');
          const target = rid ? rels.get(rid)?.target : anchor ? '#' + anchor : undefined;
          out.push(...(await inlineContent(node, baseStyle, target ?? href)));
          break;
        }
        case 'w:fldSimple': case 'w:smartTag': case 'w:customXml': case 'w:ins': case 'w:sdt': case 'w:sdtContent': case 'w:dir': case 'w:bdo':
          out.push(...(await inlineContent(node.nodeName === 'w:sdt' ? (kid(node, 'w:sdtContent') ?? node) : node, baseStyle, href)));
          break;
      }
    }
    // merge neighbouring text nodes with identical marks
    const merged: JSONContent[] = [];
    for (const n of out) {
      const last = merged[merged.length - 1];
      if (last && last.type === 'text' && n.type === 'text' && JSON.stringify(last.marks) === JSON.stringify(n.marks)) last.text += n.text!;
      else merged.push(n);
    }
    return merged;
  }

  // ---------------------------------------------------------------- paragraphs
  interface Para { node: JSONContent; list?: { kind: 'bullet' | 'ordered'; start: number; ilvl: number; numId: string }; breakBefore?: boolean; breakAfter?: boolean }

  async function paragraph(p: El): Promise<Para[]> {
    const pPr = kid(p, 'w:pPr');
    const styleId = val(kid(pPr, 'w:pStyle')) ?? 'Normal';
    const sd = styles.get(styleId);
    const base: TextStyle = { ...defaults, ...(sd?.quote || sd?.code ? {} : (sd?.run ?? {})) };
    // headings: keep their own size/bold from the editor style
    if (sd?.heading) { delete base.fontSize; delete base.bold; delete base.color; delete base.fontFamily; }
    delete base.fontFamily; // document default font is handled by the editor
    if (base.fontSize === '11pt' || base.fontSize === '12pt') delete base.fontSize;
    const inline = await inlineContent(p, base);
    const attrs: Record<string, unknown> = {};
    const jc = val(kid(pPr, 'w:jc')) ?? sd?.align;
    if (jc) attrs.textAlign = jc === 'center' ? 'center' : jc === 'right' || jc === 'end' ? 'right' : jc === 'both' || jc === 'distribute' ? 'justify' : null;
    const sp = kid(pPr, 'w:spacing');
    const line = sp?.getAttribute('w:line');
    if (line && (sp?.getAttribute('w:lineRule') ?? 'auto') === 'auto') {
      const lh = Math.round((+line / 240) * 100) / 100;
      if (lh > 1.05 && lh < 4) attrs.lineHeight = String(lh);
    }
    const ind = kid(pPr, 'w:ind');
    const numPr = kid(pPr, 'w:numPr');
    const left = +(ind?.getAttribute('w:left') ?? ind?.getAttribute('w:start') ?? 0);
    if (left >= 600 && !numPr && !sd?.numId) attrs.indent = Math.min(8, Math.round(left / 709));

    // split on page breaks inside runs
    const parts: JSONContent[][] = [[]];
    const breaks: boolean[] = [];
    for (const n of inline) {
      if (n.type === '__pageBreak') { parts.push([]); breaks.push(true); } else parts[parts.length - 1].push(n);
    }
    const breakBefore = !!kid(pPr, 'w:pageBreakBefore');
    // empty paragraph with a bottom border = horizontal line
    if (!inline.length && (sd?.hr || kid(kid(pPr, 'w:pBdr'), 'w:bottom'))) return [{ node: { type: 'horizontalRule' } }];
    let type = 'paragraph';
    if (sd?.heading) { type = 'heading'; attrs.level = Math.min(4, sd.heading); }
    let list: Para['list'];
    const numId = val(kid(numPr, 'w:numId')) ?? sd?.numId;
    if (numId && numId !== '0' && !sd?.heading) {
      const l = numbering(numId, +(val(kid(numPr, 'w:ilvl')) ?? sd?.ilvl ?? 0));
      if (l.kind !== 'none') list = l as Para['list'];
    }
    const out: Para[] = [];
    parts.forEach((content, i) => {
      if (i === 0 && !content.length && parts.length > 1) return; // paragraph that only holds a page break
      if (i > 0 && !content.length && i === parts.length - 1) { out.push({ node: { type: 'pageBreak' } }); return; }
      if (i > 0) out.push({ node: { type: 'pageBreak' } });
      let node: JSONContent = { type, attrs: { ...attrs }, content: content.length ? content : undefined };
      if (sd?.code) node = { type: 'codeBlock', content: content.length ? [{ type: 'text', text: content.map((c) => c.text ?? (c.type === 'hardBreak' ? '\n' : '')).join('') }] : undefined };
      if (sd?.quote) node = { type: 'blockquote', content: [node] };
      out.push({ node, list: i === 0 ? list : undefined, breakBefore: i === 0 && breakBefore });
    });
    return out;
  }

  // ---------------------------------------------------------------- tables
  async function table(tbl: El): Promise<JSONContent> {
    const rows = kids(tbl, 'w:tr');
    // vertical merges: compute rowspans
    const grid: { cell: El; col: number; span: number; vm: string | null }[][] = rows.map((tr) => {
      let col = 0;
      return kids(tr, 'w:tc').map((tc) => {
        const tcPr = kid(tc, 'w:tcPr');
        const span = +(val(kid(tcPr, 'w:gridSpan')) ?? 1);
        const vmEl = kid(tcPr, 'w:vMerge');
        const vm = vmEl ? (val(vmEl) ?? 'continue') : null;
        const c = { cell: tc, col, span, vm };
        col += span;
        return c;
      });
    });
    const header = rows.length > 1 && !!kid(kid(rows[0], 'w:trPr'), 'w:tblHeader');
    const outRows: JSONContent[] = [];
    for (let r = 0; r < grid.length; r++) {
      const cells: JSONContent[] = [];
      for (const c of grid[r]) {
        if (c.vm === 'continue') continue;
        let rowspan = 1;
        if (c.vm === 'restart') {
          for (let rr = r + 1; rr < grid.length; rr++) {
            const below = grid[rr].find((x) => x.col === c.col);
            if (below && below.vm === 'continue') rowspan++; else break;
          }
        }
        const content = await blocks(kids(c.cell));
        cells.push({
          type: header && r === 0 ? 'tableHeader' : 'tableCell',
          attrs: { colspan: c.span, rowspan, colwidth: null },
          content: content.length ? content : [{ type: 'paragraph' }],
        });
      }
      if (cells.length) outRows.push({ type: 'tableRow', content: cells });
    }
    return { type: 'table', content: outRows };
  }

  // ---------------------------------------------------------------- block sequence with list grouping
  async function blocks(elements: El[]): Promise<JSONContent[]> {
    const items: Para[] = [];
    for (const el of elements) {
      if (el.nodeName === 'w:p') items.push(...(await paragraph(el)));
      else if (el.nodeName === 'w:tbl') items.push({ node: await table(el) });
      else if (el.nodeName === 'w:sdt') {
        for (const x of await blocks(kids(kid(el, 'w:sdtContent')))) items.push({ node: x });
      } else if (el.nodeName === 'w:customXml' || el.nodeName === 'w:ins') {
        for (const x of await blocks(kids(el))) items.push({ node: x });
      }
    }
    return groupLists(items);
  }

  function groupLists(items: Para[]): JSONContent[] {
    const out: JSONContent[] = [];
    // stack of open lists: [listNode, level]
    let stack: { list: JSONContent; level: number; numId: string }[] = [];
    for (const it of items) {
      if (it.breakBefore) { stack = []; out.push({ type: 'pageBreak' }); }
      if (!it.list) { stack = []; out.push(it.node); continue; }
      const { kind, ilvl, start, numId } = it.list;
      const type = kind === 'bullet' ? 'bulletList' : 'orderedList';
      while (stack.length && stack[stack.length - 1].level > ilvl) stack.pop();
      let top = stack[stack.length - 1];
      if (top && top.level === ilvl && (top.list.type !== type)) { stack.pop(); top = stack[stack.length - 1]; }
      const listItem: JSONContent = { type: 'listItem', content: [it.node.type === 'heading' ? { ...it.node, type: 'paragraph', attrs: {} } : it.node] };
      if (!top || top.level < ilvl) {
        const list: JSONContent = { type, content: [listItem], ...(type === 'orderedList' && start !== 1 ? { attrs: { start } } : {}) };
        if (top) {
          const parentItems = top.list.content!;
          const lastItem = parentItems[parentItems.length - 1];
          lastItem.content!.push(list);
        } else out.push(list);
        stack.push({ list, level: ilvl, numId });
      } else {
        top.list.content!.push(listItem);
      }
    }
    return out;
  }

  const body = kid(docXml.documentElement, 'w:body');
  const content = await blocks(kids(body));

  // ---------------------------------------------------------------- page setup, header, footer
  const sect = kid(body, 'w:sectPr');
  if (sect) {
    const pg = kid(sect, 'w:pgSz');
    if (pg) {
      const w = +(pg.getAttribute('w:w') ?? 11906) / 56.692;
      const h = +(pg.getAttribute('w:h') ?? 16838) / 56.692;
      const g = guessPageSize(w, h);
      meta.page.size = g.size;
      meta.page.landscape = g.landscape || pg.getAttribute('w:orient') === 'landscape';
    }
    const mar = kid(sect, 'w:pgMar');
    if (mar) {
      const mm = (a: string, d: number) => Math.round((+(mar.getAttribute(a) ?? NaN) / 56.692) || d);
      meta.page.margins = { top: mm('w:top', 25), right: mm('w:right', 25), bottom: mm('w:bottom', 20), left: mm('w:left', 25) };
    }
    const hf = async (tag: string) => {
      const refs = kids(sect, tag);
      const ref = refs.find((r) => r.getAttribute('w:type') === 'default') ?? refs[0];
      const rel = ref && rels.get(ref.getAttribute('r:id') ?? '');
      if (!rel) return { text: '', page: false };
      const x = await readXml(dir + rel.target);
      if (!x) return { text: '', page: false };
      const paras = Array.from(x.getElementsByTagName('w:p')).map((p) =>
        Array.from(p.getElementsByTagName('w:t')).map((t) => t.textContent).join('').trim(),
      ).filter(Boolean);
      const xmlText = new XMLSerializer().serializeToString(x);
      const page = /PAGE/.test(xmlText);
    let text = paras.join(' · ');
    if (page) text = text.replace(/\s*\d+\s*(\/\s*\d+)?\s*$/, '').replace(/^\s*\d+\s*(\/\s*\d+)?\s*$/, '');
    return { text, page };
    };
    const h = await hf('w:headerReference');
    const f = await hf('w:footerReference');
    meta.header = h.text;
    meta.footer = f.text.replace(/^\d+$/, '');
    meta.pageNumbers = f.page || h.page;
  }
  const tidied = tidy(content);
  return { content: { type: 'doc', content: tidied.length ? tidied : emptyDoc().content }, meta };
}

export const _test = { hexColor };
