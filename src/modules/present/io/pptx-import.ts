// SlaxxOFFICE – read .pptx (PowerPoint) into the Presenter model
import JSZip from 'jszip';
import { type Presentation, type Slide, type El, type Para, type Run, type ShapeKind, type Transition, uid, parasToHtml } from '../model';
import { bytesToDataUrl, mimeFromName } from '../../word/io/model';

const EMU = 12700; // EMU per point
type X = Element;
const kids = (el: X | null | undefined, name?: string): X[] => (el ? Array.from(el.children).filter((c) => !name || c.localName === name) : []);
const kid = (el: X | null | undefined, name: string): X | null => kids(el, name)[0] ?? null;
const path = (el: X | null | undefined, ...names: string[]): X | null => names.reduce<X | null>((e, n) => kid(e, n), el ?? null);

const PRST: Record<string, ShapeKind> = {
  rect: 'rect', roundRect: 'roundRect', snipRoundRect: 'roundRect', ellipse: 'ellipse', triangle: 'triangle', rtTriangle: 'triangle',
  rightArrow: 'arrow', leftArrow: 'arrow', line: 'line', straightConnector1: 'line', star5: 'star', diamond: 'diamond', flowChartProcess: 'rect',
};

function resolvePath(base: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/');
  parts.pop();
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

export async function importPptx(bytes: Uint8Array): Promise<Presentation> {
  const zip = await JSZip.loadAsync(bytes);
  const parser = new DOMParser();
  const xml = async (p: string) => { const f = zip.file(p); return f ? parser.parseFromString(await f.async('string'), 'application/xml') : null; };
  const rels = async (p: string) => {
    const dir = p.slice(0, p.lastIndexOf('/') + 1);
    const r = await xml(dir + '_rels/' + p.slice(dir.length) + '.rels');
    const m = new Map<string, { target: string; type: string; external: boolean }>();
    for (const x of kids(r?.documentElement, 'Relationship')) {
      const ext = x.getAttribute('TargetMode') === 'External';
      m.set(x.getAttribute('Id') ?? '', { target: ext ? x.getAttribute('Target') ?? '' : resolvePath(p, x.getAttribute('Target') ?? ''), type: x.getAttribute('Type') ?? '', external: ext });
    }
    return m;
  };
  const presXml = await xml('ppt/presentation.xml');
  if (!presXml) throw new Error('ppt/presentation.xml fehlt / missing');
  const presRels = await rels('ppt/presentation.xml');
  const sz = path(presXml.documentElement, 'sldSz');
  const W = Math.round(+(sz?.getAttribute('cx') ?? 12192000) / EMU), H = Math.round(+(sz?.getAttribute('cy') ?? 6858000) / EMU);
  // the editor works in 540 pt height; scale everything
  const k = 540 / H;
  const pres: Presentation = { w: Math.round(W * k), h: 540, slides: [] };

  // theme colours
  const themeColors: Record<string, string> = {};
  const themePath = Object.keys(zip.files).find((f) => /^ppt\/theme\/theme\d+\.xml$/.test(f));
  const theme = themePath ? await xml(themePath) : null;
  const scheme = theme?.getElementsByTagName('a:clrScheme')[0];
  for (const c of kids(scheme)) {
    const v = kid(c, 'srgbClr')?.getAttribute('val') ?? kid(c, 'sysClr')?.getAttribute('lastClr');
    if (v) themeColors[c.localName] = '#' + v.toLowerCase();
  }
  const SCHEME_MAP: Record<string, string> = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' };
  function colorOf(el: X | null): string | null {
    if (!el) return null;
    const c = kids(el).find((x) => ['srgbClr', 'schemeClr', 'sysClr', 'prstClr'].includes(x.localName));
    if (!c) return null;
    let hex: string | null = null;
    if (c.localName === 'srgbClr') hex = '#' + (c.getAttribute('val') ?? '000000').toLowerCase();
    else if (c.localName === 'sysClr') hex = '#' + (c.getAttribute('lastClr') ?? '000000').toLowerCase();
    else if (c.localName === 'schemeClr') { const n = c.getAttribute('val') ?? ''; hex = themeColors[SCHEME_MAP[n] ?? n] ?? null; }
    else if (c.localName === 'prstClr') hex = ({ black: '#000000', white: '#ffffff', red: '#ff0000', blue: '#0000ff', green: '#008000' } as Record<string, string>)[c.getAttribute('val') ?? ''] ?? null;
    if (!hex) return null;
    // luminance modifiers
    const lumMod = kid(c, 'lumMod')?.getAttribute('val'), lumOff = kid(c, 'lumOff')?.getAttribute('val');
    const tint = kid(c, 'tint')?.getAttribute('val'), shade = kid(c, 'shade')?.getAttribute('val');
    if (lumMod || lumOff || tint || shade) {
      let [r, g, b] = [1, 3, 5].map((i) => parseInt(hex!.slice(i, i + 2), 16) / 255);
      const mod = lumMod ? +lumMod / 100000 : 1, off = lumOff ? +lumOff / 100000 : 0;
      [r, g, b] = [r, g, b].map((v) => Math.min(1, v * mod + off));
      if (tint) { const t = +tint / 100000; [r, g, b] = [r, g, b].map((v) => v * t + (1 - t)); }
      if (shade) { const s = +shade / 100000; [r, g, b] = [r, g, b].map((v) => v * s); }
      hex = '#' + [r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
    }
    return hex;
  }

  interface PhInfo { x?: number; y?: number; w?: number; h?: number; size?: number; color?: string; bold?: boolean; align?: string; anchor?: string }
  /** placeholders of a layout/master: key "type" or "idx:n" */
  async function placeholders(p: string): Promise<Map<string, PhInfo>> {
    const m = new Map<string, PhInfo>();
    const d = await xml(p);
    const tree = d?.getElementsByTagName('p:spTree')[0];
    for (const sp of kids(tree, 'sp')) {
      const ph = sp.getElementsByTagName('p:ph')[0];
      if (!ph) continue;
      const info: PhInfo = {};
      const xf = path(sp, 'spPr', 'xfrm');
      if (xf) {
        const off = kid(xf, 'off'), ext = kid(xf, 'ext');
        info.x = +(off?.getAttribute('x') ?? 0) / EMU; info.y = +(off?.getAttribute('y') ?? 0) / EMU;
        info.w = +(ext?.getAttribute('cx') ?? 0) / EMU; info.h = +(ext?.getAttribute('cy') ?? 0) / EMU;
      }
      const lvl1 = sp.getElementsByTagName('a:lvl1pPr')[0];
      const defRPr = lvl1 ? kid(lvl1, 'defRPr') : null;
      if (defRPr?.getAttribute('sz')) info.size = +defRPr.getAttribute('sz')! / 100;
      const fc = colorOf(kid(defRPr, 'solidFill'));
      if (fc) info.color = fc;
      if (defRPr?.getAttribute('b') === '1') info.bold = true;
      if (lvl1?.getAttribute('algn')) info.align = lvl1.getAttribute('algn')!;
      const bodyPr = path(sp, 'txBody', 'bodyPr');
      if (bodyPr?.getAttribute('anchor')) info.anchor = bodyPr.getAttribute('anchor')!;
      const type = ph.getAttribute('type') ?? 'body';
      if (!m.has(type)) m.set(type, info);
      if (ph.getAttribute('idx')) m.set('idx:' + ph.getAttribute('idx'), info);
    }
    return m;
  }
  /** master text styles */
  async function masterStyles(p: string) {
    const d = await xml(p);
    const ts = d?.getElementsByTagName('p:txStyles')[0];
    const get = (name: string) => {
      const l1 = kid(kid(ts, name), 'lvl1pPr');
      const r = kid(l1, 'defRPr');
      return { size: r?.getAttribute('sz') ? +r.getAttribute('sz')! / 100 : undefined, color: colorOf(kid(r, 'solidFill')) ?? undefined, bold: r?.getAttribute('b') === '1' };
    };
    return { title: get('titleStyle'), body: get('bodyStyle'), other: get('otherStyle') };
  }
  async function background(p: string, r: Map<string, { target: string }>): Promise<{ bg?: string; img?: string } | null> {
    const d = await xml(p);
    const bg = d?.getElementsByTagName('p:bg')[0];
    if (!bg) return null;
    const pr = kid(bg, 'bgPr');
    if (pr) {
      const solid = kid(pr, 'solidFill');
      if (solid) return { bg: colorOf(solid) ?? '#ffffff' };
      const blip = pr.getElementsByTagName('a:blip')[0];
      const rid = blip?.getAttribute('r:embed');
      if (rid) { const t = r.get(rid)?.target; const f = t ? zip.file(t) : null; if (f) return { img: bytesToDataUrl(await f.async('uint8array'), mimeFromName(t!)) }; }
      const grad = pr.getElementsByTagName('a:gs')[0];
      if (grad) return { bg: colorOf(grad) ?? '#ffffff' };
    }
    const ref = kid(bg, 'bgRef');
    if (ref) return { bg: colorOf(ref) ?? '#ffffff' };
    return null;
  }

  const slideIds = kids(path(presXml.documentElement, 'sldIdLst'), 'sldId');
  const cache = new Map<string, unknown>();
  for (const sid of slideIds) {
    const rid = sid.getAttribute('r:id') ?? '';
    const sp = presRels.get(rid)?.target;
    if (!sp) continue;
    const sx = await xml(sp);
    if (!sx) continue;
    const srels = await rels(sp);
    const layoutPath = [...srels.values()].find((r) => r.type.endsWith('/slideLayout'))?.target;
    const lrels = layoutPath ? await rels(layoutPath) : new Map();
    const masterPath = [...lrels.values()].find((r: { type: string }) => r.type.endsWith('/slideMaster'))?.target as string | undefined;
    const mrels = masterPath ? await rels(masterPath) : new Map();
    const getCached = async <T,>(key: string, fn: () => Promise<T>): Promise<T> => { if (!cache.has(key)) cache.set(key, await fn()); return cache.get(key) as T; };
    const layoutPh = layoutPath ? await getCached('lp:' + layoutPath, () => placeholders(layoutPath)) : new Map<string, PhInfo>();
    const masterPh = masterPath ? await getCached('mp:' + masterPath, () => placeholders(masterPath)) : new Map<string, PhInfo>();
    const mStyles = masterPath ? await getCached('ms:' + masterPath, () => masterStyles(masterPath)) : { title: {}, body: {}, other: {} } as Awaited<ReturnType<typeof masterStyles>>;

    const slide: Slide = { id: uid(), els: [], bg: '#ffffff', transition: 'none', notes: '' };
    const bg = (await background(sp, srels)) ?? (layoutPath ? await background(layoutPath, lrels) : null) ?? (masterPath ? await background(masterPath, mrels) : null);
    if (bg?.bg) slide.bg = bg.bg;
    if (bg?.img) slide.bgImage = bg.img;

    // transition
    const tr = sx.getElementsByTagName('p:transition')[0];
    if (tr) {
      const kind = kids(tr)[0]?.localName ?? '';
      slide.transition = (({ fade: 'fade', push: 'push', wipe: 'wipe', zoom: 'zoom', cover: 'push', pull: 'push', split: 'wipe', dissolve: 'fade', cut: 'none' } as Record<string, Transition>)[kind] ?? (kind ? 'fade' : 'none'));
    }

    async function pictureSrc(blip: X | null, relMap: Map<string, { target: string }>): Promise<string | null> {
      const id = blip?.getAttribute('r:embed');
      if (!id) return null;
      const t = relMap.get(id)?.target;
      const f = t ? zip.file(t) : null;
      return f ? bytesToDataUrl(await f.async('uint8array'), mimeFromName(t!)) : null;
    }

    function textOf(txBody: X | null, defaults: { size?: number; color?: string; bold?: boolean }): { html: string; size: number; color?: string; align?: El['align']; anchor?: string } {
      const paras: Para[] = [];
      const sizes: number[] = [];
      let align: El['align'] | undefined;
      for (const p of kids(txBody, 'p')) {
        const pPr = kid(p, 'pPr');
        const para: Para = { runs: [] };
        const al = pPr?.getAttribute('algn');
        if (al === 'ctr') para.align = 'center'; else if (al === 'r') para.align = 'right'; else if (al === 'just') para.align = 'justify';
        if (align === undefined && para.align) align = para.align === 'justify' ? 'left' : para.align;
        const lvl = +(pPr?.getAttribute('lvl') ?? 0);
        if (lvl) para.level = lvl;
        if (kid(pPr, 'buChar')) para.bullet = 'bullet';
        else if (kid(pPr, 'buAutoNum')) para.bullet = 'number';
        for (const r of kids(p)) {
          if (r.localName === 'br') { paras.push({ ...para, runs: [...para.runs] }); para.runs = []; continue; }
          if (r.localName !== 'r' && r.localName !== 'fld') continue;
          const rPr = kid(r, 'rPr');
          const run: Run = { text: kid(r, 't')?.textContent ?? '' };
          if (rPr?.getAttribute('b') === '1') run.bold = true;
          if (rPr?.getAttribute('i') === '1') run.italic = true;
          const u = rPr?.getAttribute('u'); if (u && u !== 'none') run.underline = true;
          const st = rPr?.getAttribute('strike'); if (st && st !== 'noStrike') run.strike = true;
          if (rPr?.getAttribute('sz')) { run.size = Math.round((+rPr.getAttribute('sz')! / 100) * k * 10) / 10; sizes.push(run.size); }
          const c = colorOf(kid(rPr, 'solidFill')); if (c) run.color = c;
          const font = kid(rPr, 'latin')?.getAttribute('typeface'); if (font && !font.startsWith('+')) run.font = font;
          const link = kid(rPr, 'hlinkClick')?.getAttribute('r:id'); if (link && srels.get(link)?.external) run.href = srels.get(link)!.target;
          para.runs.push(run);
        }
        paras.push(para);
      }
      // the most common run size becomes the element size
      const base = sizes.length ? sizes.sort((a, b) => sizes.filter((x) => x === b).length - sizes.filter((x) => x === a).length)[0] : (defaults.size ?? 18) * k;
      for (const p of paras) for (const r of p.runs) if (r.size === base) delete r.size;
      const colors = paras.flatMap((p) => p.runs.map((r) => r.color)).filter(Boolean) as string[];
      const runCount = paras.reduce((n, p) => n + p.runs.length, 0);
      let color = defaults.color;
      if (colors.length && colors.length === runCount) {
        const cnt = new Map<string, number>();
        for (const c of colors) cnt.set(c, (cnt.get(c) ?? 0) + 1);
        color = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0][0];
        for (const p of paras) for (const r of p.runs) if (r.color === color) delete r.color;
      }
      const anchor = path(txBody, 'bodyPr')?.getAttribute('anchor') ?? undefined;
      return { html: parasToHtml(paras), size: base, color, align, anchor };
    }

    async function walk(tree: X, off: { dx: number; dy: number; sx: number; sy: number }) {
      for (const node of kids(tree)) {
        const name = node.localName;
        if (name === 'grpSp') {
          const xf = path(node, 'grpSpPr', 'xfrm');
          const o = kid(xf, 'off'), e = kid(xf, 'ext'), co = kid(xf, 'chOff'), ce = kid(xf, 'chExt');
          const ex = +(e?.getAttribute('cx') ?? 1), ey = +(e?.getAttribute('cy') ?? 1), cx = +(ce?.getAttribute('cx') ?? ex) || 1, cy = +(ce?.getAttribute('cy') ?? ey) || 1;
          const sxg = (ex / cx) * off.sx, syg = (ey / cy) * off.sy;
          await walk(node, {
            dx: off.dx + (+(o?.getAttribute('x') ?? 0) * off.sx) - +(co?.getAttribute('x') ?? 0) * sxg,
            dy: off.dy + (+(o?.getAttribute('y') ?? 0) * off.sy) - +(co?.getAttribute('y') ?? 0) * syg,
            sx: sxg, sy: syg,
          });
          continue;
        }
        if (name !== 'sp' && name !== 'pic' && name !== 'cxnSp' && name !== 'graphicFrame') continue;
        const ph = node.getElementsByTagName('p:ph')[0];
        const phType = ph?.getAttribute('type') ?? (ph ? 'body' : null);
        const phIdx = ph?.getAttribute('idx');
        const inherited: PhInfo = ph ? { ...(masterPh.get(phType!) ?? {}), ...(phIdx ? masterPh.get('idx:' + phIdx) : {}), ...(layoutPh.get(phType!) ?? {}), ...(phIdx ? layoutPh.get('idx:' + phIdx) ?? {} : {}) } : {};
        const xf = name === 'graphicFrame' ? kid(node, 'xfrm') : path(node, name === 'pic' ? 'spPr' : 'spPr', 'xfrm');
        let x = inherited.x ?? 0, y = inherited.y ?? 0, w = inherited.w ?? 0, h = inherited.h ?? 0, rot = 0;
        if (xf) {
          const o = kid(xf, 'off'), e = kid(xf, 'ext');
          x = +(o?.getAttribute('x') ?? 0) / EMU; y = +(o?.getAttribute('y') ?? 0) / EMU;
          w = +(e?.getAttribute('cx') ?? 0) / EMU; h = +(e?.getAttribute('cy') ?? 0) / EMU;
          rot = +(xf.getAttribute('rot') ?? 0) / 60000;
        }
        x = (off.dx / EMU + x * off.sx) * k; y = (off.dy / EMU + y * off.sy) * k; w = w * off.sx * k; h = h * off.sy * k;
        const base = { id: uid(), x: Math.round(x), y: Math.round(y), w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)), ...(rot ? { rot } : {}) };
        if (name === 'pic') {
          const src = await pictureSrc(node.getElementsByTagName('a:blip')[0], srels);
          if (src) slide.els.push({ ...base, type: 'image', src });
          continue;
        }
        if (name === 'graphicFrame') {
          const tbl = node.getElementsByTagName('a:tbl')[0];
          if (!tbl) continue;
          const rows = Array.from(tbl.getElementsByTagName('a:tr')).map((tr) => '<tr>' + Array.from(tr.getElementsByTagName('a:tc')).map((tc) => `<td>${Array.from(tc.getElementsByTagName('a:t')).map((t) => (t.textContent ?? '').replace(/</g, '&lt;')).join(' ')}</td>`).join('') + '</tr>').join('');
          slide.els.push({ ...base, type: 'text', html: `<table class="ptable">${rows}</table>`, fontSize: 14 * k, color: '#222b38' });
          continue;
        }
        const spPr = kid(node, 'spPr');
        const geom = kid(spPr, 'prstGeom')?.getAttribute('prst') ?? (name === 'cxnSp' ? 'line' : 'rect');
        const fill = kid(spPr, 'noFill') ? null : colorOf(kid(spPr, 'solidFill'));
        const ln = kid(spPr, 'ln');
        const stroke = ln && !kid(ln, 'noFill') ? colorOf(kid(ln, 'solidFill')) : null;
        const strokeW = ln?.getAttribute('w') ? Math.max(0.5, +ln.getAttribute('w')! / EMU) : 1;
        const blipFill = kid(spPr, 'blipFill');
        if (blipFill) {
          const src = await pictureSrc(blipFill.getElementsByTagName('a:blip')[0], srels);
          if (src) { slide.els.push({ ...base, type: 'image', src }); continue; }
        }
        const txBody = kid(node, 'txBody');
        const isTitle = phType === 'title' || phType === 'ctrTitle';
        const defaults = isTitle ? { ...mStyles.title } : ph ? { ...mStyles.body } : { ...mStyles.other };
        if (inherited.size) defaults.size = inherited.size;
        if (inherited.color) defaults.color = inherited.color;
        const hasText = !!txBody && Array.from(txBody.getElementsByTagName('a:t')).some((t) => (t.textContent ?? '').trim());
        const shapeKind = PRST[geom] ?? 'rect';
        const isPlainBox = !fill && !stroke && geom === 'rect';
        if (!hasText && isPlainBox) continue; // empty placeholder
        const txt = hasText ? textOf(txBody, defaults) : null;
        const anchor = txt?.anchor ?? inherited.anchor ?? (isTitle ? 'ctr' : 't');
        const valign: El['valign'] = anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top';
        const align = txt?.align ?? (inherited.align === 'ctr' ? 'center' : inherited.align === 'r' ? 'right' : undefined);
        if (isPlainBox || name === 'sp' && ph) {
          slide.els.push({
            ...base, type: 'text', html: txt?.html ?? '', fontSize: txt?.size ?? 18, color: txt?.color ?? (isTitle ? '#1f3864' : '#222b38'),
            align: align ?? 'left', valign, bold: isTitle ? (defaults.bold || inherited.bold) : undefined, role: isTitle ? 'title' : ph ? 'body' : undefined,
            fill, stroke, strokeW,
          });
        } else {
          slide.els.push({
            ...base, type: 'shape', shape: shapeKind, fill: shapeKind === 'line' ? null : fill, stroke: stroke ?? (shapeKind === 'line' ? '#222b38' : null), strokeW,
            html: txt?.html ?? '', fontSize: txt?.size ?? 18, color: txt?.color ?? '#222b38', align: align ?? 'center', valign,
          });
        }
      }
    }
    const tree = sx.getElementsByTagName('p:spTree')[0];
    if (tree) await walk(tree, { dx: 0, dy: 0, sx: 1, sy: 1 });

    // notes
    const notesPath = [...srels.values()].find((r) => r.type.endsWith('/notesSlide'))?.target;
    if (notesPath) {
      const nx = await xml(notesPath);
      for (const spn of Array.from(nx?.getElementsByTagName('p:sp') ?? [])) {
        const ph = spn.getElementsByTagName('p:ph')[0];
        if (ph?.getAttribute('type') !== 'body') continue;
        slide.notes = kids(kid(spn, 'txBody'), 'p').map((p) => Array.from(p.getElementsByTagName('a:t')).map((t) => t.textContent).join('')).join('\n').trim();
      }
    }
    pres.slides.push(slide);
  }
  if (!pres.slides.length) pres.slides.push({ id: uid(), els: [], bg: '#ffffff', transition: 'none', notes: '' });
  return pres;
}
