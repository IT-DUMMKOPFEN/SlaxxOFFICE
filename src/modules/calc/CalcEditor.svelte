<script lang="ts">
  import { onMount, untrack, tick } from 'svelte';
  import { apis, markDirty, newDoc, openDialog, saveDoc, exportDoc, promptUser, askUser, type Doc } from '../../lib/docs.svelte';
  import { settings, persist, toast } from '../../lib/state.svelte';
  import { t } from '../../lib/i18n';
  import { icon } from '../../lib/icons';
  import type { MenuItem } from '../../lib/menu';
  import { clipRead, clipWrite } from '../../lib/platform';
  import Popover from '../../components/Popover.svelte';
  import ContextMenu from '../../components/ContextMenu.svelte';
  import ColorPicker from '../word/ColorPicker.svelte';
  import {
    type Workbook, type Sheet, type Scalar, type Rect, type CellStyle, type Chart, type ChartType,
    newWorkbook, key, a1, colName, rectToA1, parseA1Range, usedRange, DEFAULT_COL_W, DEFAULT_ROW_H, CellError,
  } from './model';
  import { recalc, localizeFormula, canonicalFormula, formulaRefs, FN_DE, FUNCTION_NAMES } from './formula';
  import { formatValue, editText, parseInput, FORMAT_PRESETS, isDateFormat } from './format';
  import {
    History, setCell, clearRect, styleRect, insertDelete, addSheet, renameSheet, copyRect, pasteClip, parseTsv, fill,
    dataRegion, hasHeader, sortRect, applyFilter, type Clip,
  } from './ops';
  import { chartData, chartSvg } from './chart';
  import { ct } from './i18n';
  import { importCalc, exportCalc } from './io';

  let { doc, active }: { doc: Doc; active: boolean } = $props();

  // ---------------------------------------------------------------- state
  // svelte-ignore non_reactive_update
  let wb: Workbook = newWorkbook(settings.lang === 'de' ? 'Tabelle1' : 'Sheet1');
  let values = new Map<Sheet, Map<string, Scalar>>();
  const history = new History();
  let version = $state(0);
  let savedVersion = 0;
  let loading = $state(false);

  let sel = $state({ r: 0, c: 0 });
  let range = $state<Rect>({ r1: 0, c1: 0, r2: 0, c2: 0 });
  let edit = $state<{ r: number; c: number; text: string; bar: boolean } | null>(null);
  let refInsert: { start: number; end: number; anchor: { r: number; c: number } } | null = null;
  let scroll = $state({ x: 0, y: 0, w: 800, h: 600 });
  let extraRows = $state(0);
  let ctx = $state<{ x: number; y: number; items: MenuItem[] } | null>(null);
  let selChart = $state<string | null>(null);
  let fillPreview = $state<Rect | null>(null);
  let filterOpen = $state(false);
  let filterChoices = $state<{ v: string; on: boolean }[]>([]);
  let fnSearch = $state('');
  let chartPopOpen = $state(false);
  let clip: Clip | null = null;

  let scroller: HTMLDivElement;
  let sink: HTMLTextAreaElement;
  let cellInput: HTMLInputElement | undefined = $state();
  let barInput: HTMLInputElement | undefined = $state();

  const lang = $derived(settings.lang);
  const z = $derived(settings.calcZoom / 100);
  const RH = 46; // row header width
  const CH = 24; // column header height

  function sheet(): Sheet { return wb.sheets[wb.active]; }

  // ---------------------------------------------------------------- changes
  function changed(snapshotTaken = true) {
    values = recalc(wb);
    version++;
    if (snapshotTaken) markDirty(doc.id, version !== savedVersion);
  }
  function mutate(fn: () => void) {
    history.push(wb);
    fn();
    changed();
  }
  function undo() { const p = history.undo(wb); if (p) { wb = p; fixSel(); changed(); } }
  function redo() { const n = history.redo(wb); if (n) { wb = n; fixSel(); changed(); } }
  function fixSel() { if (wb.active >= wb.sheets.length) wb.active = 0; }

  function value(r: number, c: number, sh: Sheet = sheet()): Scalar {
    const cell = sh.cells.get(key(r, c));
    if (!cell) return null;
    if (cell.f !== undefined) return values.get(sh)?.get(key(r, c)) ?? null;
    return cell.v ?? null;
  }
  function display(r: number, c: number, sh: Sheet = sheet()): string {
    const cell = sh.cells.get(key(r, c));
    if (!cell) return '';
    return formatValue(value(r, c, sh), cell.s?.fmt, lang);
  }

  // ---------------------------------------------------------------- geometry
  const geo = $derived.by(() => {
    version; z; extraRows;
    const sh = sheet();
    const used = usedRange(sh);
    const nRows = Math.max((used?.r2 ?? 0) + 80, 200, Math.ceil((scroll.y + scroll.h) / (DEFAULT_ROW_H * z)) + 40) + extraRows;
    const nCols = Math.max((used?.c2 ?? 0) + 12, 30);
    const colX = new Float64Array(nCols + 1);
    for (let c = 0; c < nCols; c++) colX[c + 1] = colX[c] + (sh.colW[c] ?? DEFAULT_COL_W) * z;
    const rowY = new Float64Array(nRows + 1);
    for (let r = 0; r < nRows; r++) rowY[r + 1] = rowY[r] + (sh.hidden.has(r) ? 0 : (sh.rowH[r] ?? DEFAULT_ROW_H) * z);
    return { nRows, nCols, colX, rowY };
  });
  function findIdx(arr: Float64Array, pos: number): number {
    let lo = 0, hi = arr.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (arr[m] <= pos) lo = m; else hi = m - 1; }
    return lo;
  }
  const vis = $derived.by(() => {
    const g = geo;
    const r1 = findIdx(g.rowY, scroll.y), r2 = Math.min(g.nRows - 1, findIdx(g.rowY, scroll.y + scroll.h) + 1);
    const c1 = findIdx(g.colX, scroll.x), c2 = Math.min(g.nCols - 1, findIdx(g.colX, scroll.x + scroll.w) + 1);
    return { r1, r2, c1, c2 };
  });

  interface CellView { r: number; c: number; x: number; y: number; w: number; h: number; text: string; style: string; cls: string }
  const cells = $derived.by((): CellView[] => {
    version; lang;
    const g = geo, v = vis, sh = sheet();
    const out: CellView[] = [];
    for (let r = v.r1; r <= v.r2; r++) {
      if (sh.hidden.has(r)) continue;
      for (let c = v.c1; c <= v.c2; c++) {
        const cell = sh.cells.get(key(r, c));
        if (!cell) continue;
        const val = value(r, c, sh);
        const s = cell.s ?? {};
        const text = formatValue(val, s.fmt, lang);
        let w = g.colX[c + 1] - g.colX[c];
        const isNum = typeof val === 'number';
        const align = s.align ?? (isNum ? 'right' : typeof val === 'boolean' || val instanceof CellError ? 'center' : 'left');
        // let long text flow into empty neighbours
        if (!isNum && !s.wrap && align === 'left' && text) {
          let cc = c + 1;
          while (cc < g.nCols && !sh.cells.get(key(r, cc))?.v && sh.cells.get(key(r, cc))?.f === undefined && w < text.length * 8 * z + 10) { w += g.colX[cc + 1] - g.colX[cc]; cc++; }
        }
        let style = `left:${g.colX[c]}px;top:${g.rowY[r]}px;width:${w}px;height:${g.rowY[r + 1] - g.rowY[r]}px;text-align:${align};font-size:${(s.size ?? 11) * 1.25 * z}px;`;
        if (s.b) style += 'font-weight:700;';
        if (s.i) style += 'font-style:italic;';
        if (s.u || s.s) style += `text-decoration:${s.u ? 'underline' : ''} ${s.s ? 'line-through' : ''};`;
        if (s.color) style += `color:${s.color};`;
        if (s.bg) style += `background:${s.bg};`;
        if (s.valign) style += `align-items:${s.valign === 'top' ? 'flex-start' : s.valign === 'middle' ? 'center' : 'flex-end'};`;
        let cls = 'cc';
        if (s.wrap) cls += ' wrap';
        if (s.border) cls += ' bd';
        if (val instanceof CellError) cls += ' err';
        if (w > g.colX[c + 1] - g.colX[c]) cls += ' over';
        out.push({ r, c, x: g.colX[c], y: g.rowY[r], w, h: g.rowY[r + 1] - g.rowY[r], text, style, cls });
      }
    }
    return out;
  });

  const selBox = $derived.by(() => {
    version; const g = geo;
    const r = range;
    return { x: g.colX[r.c1], y: g.rowY[r.r1], w: g.colX[Math.min(r.c2 + 1, g.nCols)] - g.colX[r.c1], h: g.rowY[Math.min(r.r2 + 1, g.nRows)] - g.rowY[r.r1] };
  });
  const activeBox = $derived.by(() => { version; const g = geo; return { x: g.colX[sel.c], y: g.rowY[sel.r], w: g.colX[sel.c + 1] - g.colX[sel.c], h: g.rowY[sel.r + 1] - g.rowY[sel.r] }; });
  const fillBox = $derived.by(() => { if (!fillPreview) return null; const g = geo; const r = fillPreview; return { x: g.colX[r.c1], y: g.rowY[r.r1], w: g.colX[r.c2 + 1] - g.colX[r.c1], h: g.rowY[r.r2 + 1] - g.rowY[r.r1] }; });

  /** formula references while editing (coloured boxes) */
  const REF_COLORS = ['#3b8cff', '#ff5d6c', '#3ad29f', '#b46bff', '#ffb547', '#4fd1c5'];
  const refBoxes = $derived.by(() => {
    if (!edit || !edit.text.startsWith('=')) return [];
    const g = geo;
    let canon = '';
    try { canon = canonicalFormula(edit.text.slice(1), lang); } catch { return []; }
    return formulaRefs(canon).filter((x) => !x.sheet || x.sheet === sheet().name).slice(0, 12).map((x, i) => ({
      x: g.colX[Math.min(x.c1, g.nCols - 1)], y: g.rowY[Math.min(x.r1, g.nRows - 1)],
      w: g.colX[Math.min(x.c2 + 1, g.nCols)] - g.colX[Math.min(x.c1, g.nCols - 1)], h: g.rowY[Math.min(x.r2 + 1, g.nRows)] - g.rowY[Math.min(x.r1, g.nRows - 1)],
      color: REF_COLORS[i % REF_COLORS.length],
    }));
  });

  const activeCell = $derived.by(() => { version; return sheet().cells.get(key(sel.r, sel.c)); });
  const activeStyle = $derived<CellStyle>(activeCell?.s ?? {});
  const barText = $derived.by(() => {
    version; lang;
    if (edit) return edit.text;
    const cell = activeCell;
    if (!cell) return '';
    if (cell.f !== undefined) return '=' + localizeFormula(cell.f, lang);
    return editText(cell.v ?? null, cell.s?.fmt, lang);
  });
  const stats = $derived.by(() => {
    version;
    const r = range;
    if ((r.r2 - r.r1 + 1) * (r.c2 - r.c1 + 1) < 2 || (r.r2 - r.r1 + 1) * (r.c2 - r.c1 + 1) > 200000) return null;
    let sum = 0, n = 0, count = 0;
    const sh = sheet();
    for (const [k] of sh.cells) {
      const i = k.indexOf(':'); const rr = +k.slice(0, i), cc = +k.slice(i + 1);
      if (rr < r.r1 || rr > r.r2 || cc < r.c1 || cc > r.c2 || sh.hidden.has(rr)) continue;
      const v = value(rr, cc);
      if (v !== null && v !== '') count++;
      if (typeof v === 'number') { sum += v; n++; }
    }
    return { sum, avg: n ? sum / n : 0, n, count };
  });

  // ---------------------------------------------------------------- selection & scrolling
  let extendHead = { r: 0, c: 0 };
  function select(r: number, c: number, extend = false) {
    r = Math.max(0, r); c = Math.max(0, Math.min(c, geo.nCols + 50));
    extendHead = { r, c };
    if (extend) {
      range = { r1: Math.min(sel.r, r), c1: Math.min(sel.c, c), r2: Math.max(sel.r, r), c2: Math.max(sel.c, c) };
      ensureVisible(r, c);
      return;
    }
    sel = { r, c };
    range = { r1: r, c1: c, r2: r, c2: c };
    selChart = null;
    ensureVisible(r, c);
  }
  function move(dr: number, dc: number, extend: boolean) {
    const sh = sheet();
    const from = extend ? extendHead : sel;
    let r = Math.max(0, from.r + dr), c = Math.max(0, from.c + dc);
    while (dr && sh.hidden.has(r) && r > 0) r += Math.sign(dr);
    if (extend) { extendHead = { r, c }; select(r, c, true); } else { extendHead = { r, c }; select(r, c); }
  }
  function ensureVisible(r: number, c: number) {
    if (!scroller) return;
    const g = geo;
    if (r >= g.nRows - 5) extraRows += 100;
    const y1 = g.rowY[Math.min(r, g.nRows - 1)], y2 = g.rowY[Math.min(r + 1, g.nRows)];
    const x1 = g.colX[Math.min(c, g.nCols - 1)], x2 = g.colX[Math.min(c + 1, g.nCols)];
    if (y1 < scroller.scrollTop) scroller.scrollTop = y1;
    else if (y2 > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = y2 - scroller.clientHeight;
    if (x1 < scroller.scrollLeft) scroller.scrollLeft = x1;
    else if (x2 > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = x2 - scroller.clientWidth;
  }
  function onScroll() {
    scroll = { x: scroller.scrollLeft, y: scroller.scrollTop, w: scroller.clientWidth, h: scroller.clientHeight };
    if (scroller.scrollTop + scroller.clientHeight > geo.rowY[geo.nRows] - 200) extraRows += 100;
  }
  function cellAt(e: MouseEvent): { r: number; c: number } {
    const rect = scroller.getBoundingClientRect();
    const x = e.clientX - rect.left + scroller.scrollLeft, y = e.clientY - rect.top + scroller.scrollTop;
    return { r: findIdx(geo.rowY, y), c: findIdx(geo.colX, x) };
  }

  // ---------------------------------------------------------------- editing
  function startEdit(initial?: string, bar = false) {
    const cell = sheet().cells.get(key(sel.r, sel.c));
    let text = initial;
    if (text === undefined) text = cell ? (cell.f !== undefined ? '=' + localizeFormula(cell.f, lang) : editText(cell.v ?? null, cell.s?.fmt, lang)) : '';
    edit = { r: sel.r, c: sel.c, text, bar };
    refInsert = null;
    tick().then(() => {
      const el = bar ? barInput : cellInput;
      el?.focus();
      if (el) el.setSelectionRange(el.value.length, el.value.length);
    });
  }
  function commit(dr = 0, dc = 0) {
    if (!edit) return;
    const { r, c, text } = edit;
    edit = null;
    const sh = sheet();
    const cur = sh.cells.get(key(r, c));
    const p = parseInput(text, lang, cur?.s?.fmt);
    const oldText = cur ? (cur.f !== undefined ? '=' + localizeFormula(cur.f, lang) : editText(cur.v ?? null, cur.s?.fmt, lang)) : '';
    if (text !== oldText) {
      mutate(() => {
        if (p.f !== undefined) {
          let f = p.f;
          try { f = canonicalFormula(p.f, lang); } catch { /* keep text, shows an error */ }
          setCell(sh, r, c, { f });
        } else setCell(sh, r, c, { v: p.v ?? null });
        if (p.fmt && (!cur?.s?.fmt || (isDateFormat(p.fmt) !== isDateFormat(cur.s.fmt)))) setCell(sh, r, c, { s: { ...(sh.cells.get(key(r, c))?.s ?? {}), fmt: p.fmt } });
      });
    }
    if (dc) { tabAnchor = tabAnchor ?? c; move(0, dc, false); }
    else if (dr === 1 && tabAnchor !== null) { const col = tabAnchor; tabAnchor = null; select(r + 1, col); }
    else if (dr) { tabAnchor = null; move(dr, 0, false); }
    focusGrid();
  }
  /** Enter after a row typed with Tab goes back to the first column (like Excel) */
  let tabAnchor: number | null = null;
  function cancelEdit() { edit = null; focusGrid(); }
  function focusGrid() { sink?.focus({ preventScroll: true }); requestAnimationFrame(() => { if (!edit) sink?.focus({ preventScroll: true }); }); }

  function editKey(e: KeyboardEvent) {
    if (e.key === 'Enter') { e.preventDefault(); commit(e.shiftKey ? -1 : 1, 0); }
    else if (e.key === 'Tab') { e.preventDefault(); commit(0, e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); cancelEdit(); }
    else if (!edit?.bar && !edit?.text.startsWith('=') && ['ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); commit(e.key === 'ArrowUp' ? -1 : 1, 0); }
    else refInsert = null;
  }

  /** while editing a formula, clicking a cell inserts its reference */
  function canInsertRef(): boolean {
    if (!edit || !edit.text.startsWith('=')) return false;
    const el = edit.bar ? barInput : cellInput;
    const pos = el?.selectionStart ?? edit.text.length;
    if (refInsert) return true;
    return /[=(;,+\-*/^&<>:]\s*$/.test(edit.text.slice(0, pos));
  }
  function insertRef(r1: number, c1: number, r2: number, c2: number) {
    if (!edit) return;
    const el = edit.bar ? barInput : cellInput;
    const ref = r1 === r2 && c1 === c2 ? a1(r1, c1) : rectToA1({ r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2) });
    const start = refInsert ? refInsert.start : (el?.selectionStart ?? edit.text.length);
    const end = refInsert ? refInsert.end : (el?.selectionEnd ?? edit.text.length);
    edit.text = edit.text.slice(0, start) + ref + edit.text.slice(end);
    refInsert = { start, end: start + ref.length, anchor: refInsert?.anchor ?? { r: r1, c: c1 } };
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(start + ref.length, start + ref.length); });
  }

  // ---------------------------------------------------------------- mouse
  let drag: null | { mode: 'select' | 'ref' | 'fill' | 'colsize' | 'rowsize' | 'chart' | 'chartsize' | 'colsel' | 'rowsel'; idx?: number; start?: number; size?: number; chart?: Chart; ox?: number; oy?: number } = null;

  function onCellsDown(e: MouseEvent) {
    if (e.button !== 0) return;
    const { r, c } = cellAt(e);
    if (canInsertRef()) {
      e.preventDefault();
      insertRef(r, c, r, c);
      drag = { mode: 'ref' };
      return;
    }
    if (edit) commit();
    tabAnchor = null;
    if (e.shiftKey) { extendHead = { r, c }; select(r, c, true); }
    else { select(r, c); extendHead = { r, c }; }
    drag = { mode: 'select' };
    focusGrid();
  }
  function onWindowMove(e: MouseEvent) {
    if (!drag) return;
    if (drag.mode === 'select' || drag.mode === 'colsel' || drag.mode === 'rowsel') {
      const { r, c } = cellAt(e);
      if (drag.mode === 'colsel') range = { r1: 0, r2: geo.nRows - 1, c1: Math.min(sel.c, c), c2: Math.max(sel.c, c) };
      else if (drag.mode === 'rowsel') range = { c1: 0, c2: geo.nCols - 1, r1: Math.min(sel.r, r), r2: Math.max(sel.r, r) };
      else { extendHead = { r, c }; select(r, c, true); }
    } else if (drag.mode === 'ref' && refInsert) {
      const { r, c } = cellAt(e);
      insertRef(refInsert.anchor.r, refInsert.anchor.c, r, c);
    } else if (drag.mode === 'fill') {
      const { r, c } = cellAt(e);
      const dr = r > range.r2 ? r - range.r2 : r < range.r1 ? r - range.r1 : 0;
      const dc = c > range.c2 ? c - range.c2 : c < range.c1 ? c - range.c1 : 0;
      if (Math.abs(dr) >= Math.abs(dc) && dr) fillPreview = dr > 0 ? { ...range, r2: r } : { ...range, r1: r };
      else if (dc) fillPreview = dc > 0 ? { ...range, c2: c } : { ...range, c1: c };
      else fillPreview = null;
    } else if (drag.mode === 'colsize' || drag.mode === 'rowsize') {
      const d = (drag.mode === 'colsize' ? e.clientX : e.clientY) - drag.start!;
      const size = Math.max(drag.mode === 'colsize' ? 16 : 10, Math.round((drag.size! + d) / z));
      const sh = sheet();
      if (drag.mode === 'colsize') sh.colW[drag.idx!] = size; else sh.rowH[drag.idx!] = size;
      version++;
    } else if ((drag.mode === 'chart' || drag.mode === 'chartsize') && drag.chart) {
      const ch = drag.chart;
      const dx = (e.clientX - drag.ox!) / z, dy = (e.clientY - drag.oy!) / z;
      drag.ox = e.clientX; drag.oy = e.clientY;
      if (drag.mode === 'chart') { ch.x = Math.max(0, ch.x + dx); ch.y = Math.max(0, ch.y + dy); }
      else { ch.w = Math.max(160, ch.w + dx); ch.h = Math.max(110, ch.h + dy); }
      version++;
    }
  }
  function onWindowUp() {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.mode === 'fill' && fillPreview) {
      const src = { ...range }, dst = fillPreview;
      fillPreview = null;
      mutate(() => fill(sheet(), src, dst));
      range = { r1: Math.min(src.r1, dst.r1), c1: Math.min(src.c1, dst.c1), r2: Math.max(src.r2, dst.r2), c2: Math.max(src.c2, dst.c2) };
    } else if (d.mode === 'colsize' || d.mode === 'rowsize' || d.mode === 'chart' || d.mode === 'chartsize') {
      changed();
    }
  }
  function onColHeaderDown(e: MouseEvent, c: number) {
    const target = e.target as HTMLElement;
    if (target.classList.contains('rs')) {
      e.preventDefault(); e.stopPropagation();
      history.push(wb);
      drag = { mode: 'colsize', idx: c, start: e.clientX, size: geo.colX[c + 1] - geo.colX[c] };
      return;
    }
    if (edit) commit();
    if (e.shiftKey) range = { r1: 0, r2: geo.nRows - 1, c1: Math.min(sel.c, c), c2: Math.max(sel.c, c) };
    else { sel = { r: scrollTopRow(), c }; range = { r1: 0, r2: geo.nRows - 1, c1: c, c2: c }; }
    drag = { mode: 'colsel' };
    focusGrid();
  }
  function onRowHeaderDown(e: MouseEvent, r: number) {
    const target = e.target as HTMLElement;
    if (target.classList.contains('rs')) {
      e.preventDefault(); e.stopPropagation();
      history.push(wb);
      drag = { mode: 'rowsize', idx: r, start: e.clientY, size: geo.rowY[r + 1] - geo.rowY[r] };
      return;
    }
    if (edit) commit();
    if (e.shiftKey) range = { c1: 0, c2: geo.nCols - 1, r1: Math.min(sel.r, r), r2: Math.max(sel.r, r) };
    else { sel = { r, c: 0 }; range = { c1: 0, c2: geo.nCols - 1, r1: r, r2: r }; }
    drag = { mode: 'rowsel' };
    focusGrid();
  }
  function scrollTopRow() { return 0; }

  function autofit(c: number) {
    const canvas = document.createElement('canvas').getContext('2d')!;
    const sh = sheet();
    let w = 30;
    for (const [k, cell] of sh.cells) {
      const i = k.indexOf(':');
      if (+k.slice(i + 1) !== c) continue;
      canvas.font = `${cell.s?.b ? 700 : 400} ${(cell.s?.size ?? 11) * 1.25}px Inter, Segoe UI, sans-serif`;
      w = Math.max(w, canvas.measureText(display(+k.slice(0, i), c)).width + 14);
    }
    mutate(() => { sh.colW[c] = Math.min(600, Math.ceil(w)); });
  }

  // ---------------------------------------------------------------- keyboard (grid focused)
  function gridKey(e: KeyboardEvent) {
    if (edit) {
      // keys that arrive before the edit field has the focus
      if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) { e.preventDefault(); edit.text += e.key; }
      else editKey(e);
      return;
    }
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key;
    const page = Math.max(1, Math.floor(scroll.h / (DEFAULT_ROW_H * z)) - 1);
    if (k === 'ArrowDown') { e.preventDefault(); mod ? jump(1, 0, e.shiftKey) : move(1, 0, e.shiftKey); }
    else if (k === 'ArrowUp') { e.preventDefault(); mod ? jump(-1, 0, e.shiftKey) : move(-1, 0, e.shiftKey); }
    else if (k === 'ArrowRight') { e.preventDefault(); mod ? jump(0, 1, e.shiftKey) : move(0, 1, e.shiftKey); }
    else if (k === 'ArrowLeft') { e.preventDefault(); mod ? jump(0, -1, e.shiftKey) : move(0, -1, e.shiftKey); }
    else if (k === 'PageDown') { e.preventDefault(); move(page, 0, e.shiftKey); }
    else if (k === 'PageUp') { e.preventDefault(); move(-page, 0, e.shiftKey); }
    else if (k === 'Home') { e.preventDefault(); mod ? select(0, 0) : select(sel.r, 0, e.shiftKey); }
    else if (k === 'End' && mod) { e.preventDefault(); const u = usedRange(sheet()); if (u) select(u.r2, u.c2); }
    else if (k === 'Enter') { e.preventDefault(); moveInRange(e.shiftKey ? -1 : 1, 0); }
    else if (k === 'Tab') { e.preventDefault(); moveInRange(0, e.shiftKey ? -1 : 1); }
    else if (k === 'F2') { e.preventDefault(); startEdit(); }
    else if (k === 'Delete' || k === 'Backspace') {
      e.preventDefault();
      if (selChart) { deleteChart(selChart); return; }
      mutate(() => clearRect(sheet(), range, 'content'));
    }
    else if (mod && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (mod && k.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    else if (mod && k.toLowerCase() === 'b') { e.preventDefault(); toggleStyle('b'); }
    else if (mod && k.toLowerCase() === 'i') { e.preventDefault(); toggleStyle('i'); }
    else if (mod && k.toLowerCase() === 'u') { e.preventDefault(); toggleStyle('u'); }
    else if (mod && k.toLowerCase() === 'a') { e.preventDefault(); const u = usedRange(sheet()); range = u ?? { r1: 0, c1: 0, r2: geo.nRows - 1, c2: geo.nCols - 1 }; }
    else if (mod && k.toLowerCase() === 'd') { e.preventDefault(); fillDir('down'); }
    else if (mod && k.toLowerCase() === 'r') { e.preventDefault(); fillDir('right'); }
    else if (mod && k.toLowerCase() === 'f') { e.preventDefault(); find(); }
    else if (mod && k.toLowerCase() === 'h') { e.preventDefault(); replaceAll(); }
    else if (k === 'F3') { e.preventDefault(); find(e.shiftKey ? -1 : 1); }
    else if (mod && k === ';') { e.preventDefault(); startEdit(formatValue(Math.floor(Date.now() / 86400000) + 25569, 'DATE', lang)); }
    else if (!mod && !e.altKey && k.length === 1) { e.preventDefault(); startEdit(k); }
  }
  function moveInRange(dr: number, dc: number) {
    const single = range.r1 === range.r2 && range.c1 === range.c2;
    if (single) { move(dr, dc, false); return; }
    let { r, c } = sel;
    r += dr; c += dc;
    if (c > range.c2) { c = range.c1; r++; } if (c < range.c1) { c = range.c2; r--; }
    if (r > range.r2) { r = range.r1; c = dc ? c : c + 1 > range.c2 ? range.c1 : c + 1; } if (r < range.r1) r = range.r2;
    sel = { r, c };
    ensureVisible(r, c);
  }
  function jump(dr: number, dc: number, extend: boolean) {
    const sh = sheet();
    const filled = (r: number, c: number) => { const x = sh.cells.get(key(r, c)); return !!x && (x.v !== undefined || x.f !== undefined); };
    const from = extend ? extendHead : sel;
    let r = from.r, c = from.c;
    const max = 100000;
    const startFilled = filled(r, c) && filled(r + dr, c + dc);
    for (let i = 0; i < max; i++) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nc < 0 || nr > geo.nRows + 1000) break;
      if (startFilled ? !filled(nr, nc) : filled(nr, nc)) { if (!startFilled) { r = nr; c = nc; } break; }
      r = nr; c = nc;
      if (!startFilled && i > (dr ? usedRange(sh)?.r2 ?? 0 : usedRange(sh)?.c2 ?? 0) + 2) break;
    }
    extendHead = { r, c };
    select(r, c, extend);
  }

  // ---------------------------------------------------------------- clipboard
  function onCopy(e: ClipboardEvent, cut = false) {
    if (edit) return;
    e.preventDefault();
    clip = copyRect(sheet(), range, (r, c) => display(r, c), wb.active, cut);
    e.clipboardData?.setData('text/plain', clip.text);
  }
  function onPaste(e: ClipboardEvent) {
    if (edit) return;
    e.preventDefault();
    pasteText(e.clipboardData?.getData('text/plain') ?? '');
  }
  function pasteText(text: string) {
    if (clip && text.replace(/\r/g, '') === clip.text) {
      const c0 = clip;
      mutate(() => { range = pasteClip(wb, wb.active, c0, sel.r, sel.c, range); });
      if (c0.cut) clip = null;
      return;
    }
    if (!text) return;
    const rows = parseTsv(text);
    mutate(() => {
      const sh = sheet();
      rows.forEach((row, i) => row.forEach((txt, j) => {
        const p = parseInput(txt, lang);
        if (p.f !== undefined) { try { setCell(sh, sel.r + i, sel.c + j, { f: canonicalFormula(p.f, lang) }); } catch { setCell(sh, sel.r + i, sel.c + j, { v: txt }); } }
        else setCell(sh, sel.r + i, sel.c + j, { v: p.v ?? null });
        if (p.fmt) setCell(sh, sel.r + i, sel.c + j, { s: { ...(sh.cells.get(key(sel.r + i, sel.c + j))?.s ?? {}), fmt: p.fmt } });
      }));
      range = { r1: sel.r, c1: sel.c, r2: sel.r + rows.length - 1, c2: sel.c + Math.max(...rows.map((r) => r.length)) - 1 };
    });
  }

  // ---------------------------------------------------------------- formatting & commands
  function toggleStyle(k: 'b' | 'i' | 'u' | 's' | 'wrap' | 'border') {
    const on = !activeStyle[k];
    mutate(() => styleRect(sheet(), range, { [k]: on }));
  }
  function setStyle(p: Partial<CellStyle>) { mutate(() => styleRect(sheet(), range, p)); }
  function changeDecimals(d: number) {
    const v = value(sel.r, sel.c);
    let fmt = activeStyle.fmt;
    if (!fmt || fmt === 'General') {
      const s = typeof v === 'number' ? String(v) : '';
      const cur = s.includes('.') ? s.split('.')[1].length : 0;
      fmt = '0' + (cur ? '.' + '0'.repeat(cur) : '');
    }
    const m = /0(?:\.(0+))?/.exec(fmt);
    const cur = m?.[1]?.length ?? 0;
    const next = Math.max(0, Math.min(10, cur + d));
    const newFmt = fmt.replace(/0(?:\.0+)?/, '0' + (next ? '.' + '0'.repeat(next) : ''));
    setStyle({ fmt: newFmt });
  }
  function fillDir(dir: 'down' | 'right') {
    if (dir === 'down' && range.r2 > range.r1) mutate(() => fill(sheet(), { ...range, r2: range.r1 }, range));
    else if (dir === 'right' && range.c2 > range.c1) mutate(() => fill(sheet(), { ...range, c2: range.c1 }, range));
  }
  function rowColOp(op: 'rowAbove' | 'rowBelow' | 'colLeft' | 'colRight' | 'delRow' | 'delCol') {
    const nr = range.r2 - range.r1 + 1, nc = range.c2 - range.c1 + 1;
    mutate(() => {
      const idx = wb.active;
      if (op === 'rowAbove') insertDelete(wb, idx, 'row', range.r1, nr);
      else if (op === 'rowBelow') insertDelete(wb, idx, 'row', range.r2 + 1, nr);
      else if (op === 'colLeft') insertDelete(wb, idx, 'col', range.c1, nc);
      else if (op === 'colRight') insertDelete(wb, idx, 'col', range.c2 + 1, nc);
      else if (op === 'delRow') insertDelete(wb, idx, 'row', range.r1, -nr);
      else if (op === 'delCol') insertDelete(wb, idx, 'col', range.c1, -nc);
    });
  }
  function sort(asc: boolean) {
    const sh = sheet();
    let rect = range;
    if (rect.r1 === rect.r2 && rect.c1 === rect.c2) {
      rect = dataRegion(sh, sel.r, sel.c);
      if (hasHeader(sh, rect, (r, c) => value(r, c))) rect = { ...rect, r1: rect.r1 + 1 };
    }
    if (rect.r2 <= rect.r1) return;
    mutate(() => sortRect(sh, rect, sel.c, asc, (r, c) => value(r, c)));
  }
  function openFilter() {
    const sh = sheet();
    const u = usedRange(sh);
    const seen = new Map<string, boolean>();
    const current = sh.filter && sh.filter.col === sel.c ? new Set(sh.filter.values) : null;
    for (let r = sel.r + 1; r <= (u?.r2 ?? sel.r); r++) {
      const d = display(r, sel.c);
      if (!seen.has(d)) seen.set(d, current ? current.has(d) : true);
      if (seen.size > 300) break;
    }
    filterChoices = [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).map(([v, on]) => ({ v, on }));
  }
  function applyFilterChoice() {
    filterOpen = false;
    const values = filterChoices.filter((x) => x.on).map((x) => x.v);
    mutate(() => applyFilter(sheet(), sel.r, sel.c, values.length === filterChoices.length ? null : values, (r, c) => display(r, c)));
  }
  function autoSum(fn = 'SUM') {
    const sh = sheet();
    const isNum = (r: number, c: number) => typeof value(r, c) === 'number';
    if (range.r1 === range.r2 && range.c1 === range.c2) {
      let r = sel.r - 1;
      while (r >= 0 && isNum(r, sel.c)) r--;
      let target = '';
      if (r < sel.r - 1) target = rectToA1({ r1: r + 1, c1: sel.c, r2: sel.r - 1, c2: sel.c });
      else {
        let c = sel.c - 1;
        while (c >= 0 && isNum(sel.r, c)) c--;
        if (c < sel.c - 1) target = rectToA1({ r1: sel.r, c1: c + 1, r2: sel.r, c2: sel.c - 1 });
      }
      startEdit('=' + localizeFormula(`${fn}(${target})`, lang).replace(/\(\)$/, '('));
      return;
    }
    // range selected: results below each column
    mutate(() => {
      for (let c = range.c1; c <= range.c2; c++) setCell(sh, range.r2 + 1, c, { f: `${fn}(${rectToA1({ r1: range.r1, c1: c, r2: range.r2, c2: c })})` });
    });
  }
  function insertFunction(name: string) {
    const local = lang === 'de' ? (FN_DE[name] ?? name) : name;
    if (edit) { edit.text += local + '('; requestAnimationFrame(() => (edit?.bar ? barInput : cellInput)?.focus()); }
    else startEdit('=' + local + '(');
  }
  let lastFind = '';
  async function find(dir = 0) {
    let q = lastFind;
    if (!dir || !q) {
      q = (await promptUser(ct('findTitle'), ct('search').replace(' …', ''), lastFind)) ?? '';
      if (!q) return;
      lastFind = q;
    }
    const sh = sheet();
    const hits: [number, number][] = [];
    for (const k of sh.cells.keys()) { const i = k.indexOf(':'); const r = +k.slice(0, i), c = +k.slice(i + 1); if (display(r, c).toLowerCase().includes(q.toLowerCase())) hits.push([r, c]); }
    hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const next = dir < 0
      ? [...hits].reverse().find(([r, c]) => r < sel.r || (r === sel.r && c < sel.c)) ?? hits[hits.length - 1]
      : hits.find(([r, c]) => r > sel.r || (r === sel.r && c > sel.c)) ?? hits[0];
    if (!next) toast(ct('notFound', { q }));
    else select(next[0], next[1]);
  }

  async function replaceAll() {
    const q = (await promptUser(ct('replaceTitle'), ct('search').replace(' …', ''), lastFind)) ?? '';
    if (!q) return;
    lastFind = q;
    const r = await promptUser(ct('replaceTitle'), ct('replaceWith'), '');
    if (r == null) return;
    const src = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const has = new RegExp(src, 'i'), all = new RegExp(src, 'gi');
    const match = (c: { f?: string; v?: unknown }) => !c.f && typeof c.v === 'string' && has.test(c.v);
    let n = 0;
    if ([...sheet().cells.values()].some(match)) mutate(() => {
      for (const c of sheet().cells.values()) if (match(c)) { c.v = (c.v as string).replace(all, () => r); n++; }
    });
    toast(n ? ct('replaced', { n: String(n) }) : ct('notFound', { q }));
  }

  // ---------------------------------------------------------------- charts
  function insertChart(type: ChartType = 'column') {
    const sh = sheet();
    let rect = range;
    if (rect.r1 === rect.r2 && rect.c1 === rect.c2) rect = dataRegion(sh, sel.r, sel.c);
    if (rect.r1 === rect.r2 && rect.c1 === rect.c2) { toast(ct('selectData')); return; }
    const g = geo;
    const ch: Chart = {
      id: Math.random().toString(36).slice(2), type, range: rectToA1(rect), title: '',
      x: (g.colX[Math.min(Math.max(rect.c2, usedRange(sh)?.c2 ?? 0) + 1, g.nCols - 1)] / z) + 20, y: g.rowY[rect.r1] / z, w: 420, h: 260,
    };
    mutate(() => sh.charts.push(ch));
    selChart = ch.id;
  }
  function deleteChart(id: string) { mutate(() => { const sh = sheet(); sh.charts = sh.charts.filter((c) => c.id !== id); }); selChart = null; }
  function chartSvgFor(ch: Chart): string {
    version; lang;
    const sh = sheet();
    return chartSvg(ch, chartData(ch, sh, (r, c) => value(r, c, sh), lang), Math.round(ch.w * z), Math.round(ch.h * z), lang, settings.theme === 'dark' ? 'dark' : 'light');
  }
  const charts = $derived.by(() => { version; return [...sheet().charts]; });
  const selectedChart = $derived.by(() => { version; return charts.find((c) => c.id === selChart) ?? null; });

  // ---------------------------------------------------------------- sheets
  function switchSheet(i: number) { if (edit) commit(); wb.active = i; sel = { r: 0, c: 0 }; range = { r1: 0, c1: 0, r2: 0, c2: 0 }; selChart = null; version++; scroller.scrollTo(0, 0); }
  function newSheetTab() { mutate(() => { wb.active = addSheet(wb, lang === 'de' ? 'Tabelle' : 'Sheet'); }); }
  async function renameTab(i: number) {
    const name = await promptUser(ct('renameTitle'), ct('sheetName'), wb.sheets[i].name);
    if (!name) return;
    history.push(wb);
    if (!renameSheet(wb, i, name)) { toast('✕ ' + name, 'error'); return; }
    changed();
  }
  async function deleteTab(i: number) {
    if (wb.sheets.length < 2) return;
    const r = await askUser(ct('deleteSheet'), ct('deleteSheetQ', { name: wb.sheets[i].name }), [
      { id: 'no', label: t('dlg.cancel') }, { id: 'yes', label: ct('delete'), danger: true },
    ]);
    if (r !== 'yes') return;
    mutate(() => { wb.sheets.splice(i, 1); wb.active = Math.min(wb.active, wb.sheets.length - 1); });
  }
  function moveTab(i: number, d: number) {
    const j = i + d;
    if (j < 0 || j >= wb.sheets.length) return;
    mutate(() => { const [s] = wb.sheets.splice(i, 1); wb.sheets.splice(j, 0, s); wb.active = j; });
  }
  function tabMenu(e: MouseEvent, i: number) {
    e.preventDefault();
    ctx = { x: e.clientX, y: e.clientY, items: [
      { label: ct('rename'), action: () => renameTab(i) },
      { label: ct('moveLeft'), disabled: i === 0, action: () => moveTab(i, -1) },
      { label: ct('moveRight'), disabled: i === wb.sheets.length - 1, action: () => moveTab(i, 1) },
      'sep',
      { label: ct('deleteSheet'), disabled: wb.sheets.length < 2, action: () => deleteTab(i) },
    ] };
  }
  function cellMenu(e: MouseEvent) {
    e.preventDefault();
    const { r, c } = cellAt(e);
    if (r < range.r1 || r > range.r2 || c < range.c1 || c > range.c2) select(r, c);
    ctx = { x: e.clientX, y: e.clientY, items: [
      { label: t('menu.cut'), icon: 'cut', action: () => exec('cut') },
      { label: t('menu.copy'), icon: 'copy', action: () => exec('copy') },
      { label: t('menu.paste'), icon: 'paste', action: () => exec('paste') },
      'sep',
      { label: ct('insRowAbove'), action: () => rowColOp('rowAbove') },
      { label: ct('insRowBelow'), action: () => rowColOp('rowBelow') },
      { label: ct('insColLeft'), action: () => rowColOp('colLeft') },
      { label: ct('insColRight'), action: () => rowColOp('colRight') },
      { label: ct('delRow'), action: () => rowColOp('delRow') },
      { label: ct('delCol'), action: () => rowColOp('delCol') },
      'sep',
      { label: ct('sortAsc'), action: () => sort(true) },
      { label: ct('sortDesc'), action: () => sort(false) },
      { label: ct('clear'), action: () => mutate(() => clearRect(sheet(), range, 'content')) },
      { label: ct('clearFormat'), icon: 'eraser', action: () => mutate(() => clearRect(sheet(), range, 'format')) },
      { label: ct('autofit'), action: () => autofit(sel.c) },
    ] };
  }

  // ---------------------------------------------------------------- API
  function exec(cmd: string, arg?: unknown): boolean | void {
    switch (cmd) {
      case 'undo': undo(); break;
      case 'redo': redo(); break;
      case 'copy': case 'cut': sink.focus(); clip = copyRect(sheet(), range, (r, c) => display(r, c), wb.active, cmd === 'cut'); clipWrite(clip.text).catch(() => document.execCommand('copy')); break;
      case 'paste': sink.focus(); clipRead().then((c) => pasteText(c.text)).catch(() => toast(settings.lang === 'de' ? 'Zwischenablage nicht verfügbar – bitte Strg/⌘+V benutzen.' : 'Clipboard not available – please use Ctrl/⌘+V.')); break;
      case 'selectAll': { const u = usedRange(sheet()); if (u) range = u; break; }
      case 'find': find(); break;
      case 'findNext': find(1); break;
      case 'findPrev': find(-1); break;
      case 'replace': replaceAll(); break;
      case 'bold': toggleStyle('b'); break;
      case 'italic': toggleStyle('i'); break;
      case 'underline': toggleStyle('u'); break;
      case 'rowcol': rowColOp(arg as 'rowAbove'); break;
      case 'sort': sort(arg as boolean); break;
      case 'filter': if (sheet().filter) mutate(() => applyFilter(sheet(), 0, 0, null, () => '')); else { openFilter(); filterOpen = true; } break;
      case 'chart': insertChart((arg as ChartType) ?? 'column'); break;
      case 'autosum': autoSum((arg as string) ?? 'SUM'); break;
      case 'fillDown': fillDir('down'); break;
      case 'fillRight': fillDir('right'); break;
      case 'format': setStyle({ fmt: arg as string | undefined }); break;
      case 'newSheet': newSheetTab(); break;
      case 'pdf': exportDoc(doc, 'pdf', 'PDF'); break;
      case 'csv': exportDoc(doc, 'csv', 'CSV'); break;
      case 'isEmpty': return wb.sheets.every((s) => s.cells.size === 0);
      case 'markSaved': savedVersion = version; break;
      case 'focus': focusGrid(); break;
    }
  }
  async function serialize(ext: string): Promise<Uint8Array> {
    if (edit) commit();
    return exportCalc(wb, values, ext, lang, doc.title.replace(/\.[^.]+$/, ''));
  }

  onMount(() => {
    values = recalc(wb);
    apis.set(doc.id, { exec, serialize, focus: focusGrid });
    if (doc.initial) {
      const bytes = doc.initial;
      doc.initial = null;
      loading = true;
      importCalc(bytes, doc.ext, lang)
        .then((w) => { wb = w; values = recalc(wb); version++; savedVersion = version; markDirty(doc.id, false); })
        .catch((e) => toast(String(e?.message ?? e), 'error', 8000))
        .finally(() => (loading = false));
    }
    onScroll();
    const ro = new ResizeObserver(onScroll);
    ro.observe(scroller);
    focusGrid();
    return () => ro.disconnect();
  });
  $effect(() => { if (active) untrack(() => { onScroll(); focusGrid(); }); });
  $effect(() => { if (filterOpen) untrack(openFilter); });
  const tabs = $derived.by(() => { version; return wb.sheets.map((s) => s.name); });

  const fmtPresetId = $derived(FORMAT_PRESETS.find((p) => p.fmt === activeStyle.fmt)?.id ?? (activeStyle.fmt ? 'custom' : 'general'));
  const fnList = $derived(FUNCTION_NAMES.map((n) => ({ n, local: lang === 'de' ? (FN_DE[n] ?? n) : n })).filter((x) => !fnSearch || x.local.toLowerCase().includes(fnSearch.toLowerCase())).sort((a, b) => a.local.localeCompare(b.local)));
  const nameBox = $derived(range.r1 === range.r2 && range.c1 === range.c2 ? a1(sel.r, sel.c) : rectToA1({ ...range, r2: Math.min(range.r2, 1048575), c2: Math.min(range.c2, 16383) }));
  function gotoName(e: KeyboardEvent) {
    if (e.key !== 'Enter') return;
    const r = parseA1Range((e.target as HTMLInputElement).value);
    if (r) { sel = { r: r.r1, c: r.c1 }; range = r; selChart = null; ensureVisible(r.r1, r.c1); focusGrid(); }
  }
  const num = (v: number) => formatValue(Math.round(v * 1e6) / 1e6, undefined, lang);
</script>

<svelte:window onmousemove={onWindowMove} onmouseup={onWindowUp} />

<div class="module calc-module">
  <!-- ================= toolbar -->
  <div class="toolbar wrap">
    <button class="tb-btn" title={t('menu.newCalc')} onclick={() => newDoc('calc')}>{@html icon('plus')}</button>
    <button class="tb-btn" title={t('menu.open')} onclick={() => openDialog('calc')}>{@html icon('open')}</button>
    <button class="tb-btn" title={t('menu.save')} onclick={() => saveDoc(doc)}>{@html icon('save')}</button>
    <button class="tb-btn" title={t('menu.exportPdf')} onclick={() => exec('pdf')}>{@html icon('pdf')}</button>
    <span class="tb-sep"></span>
    <button class="tb-btn" title={t('menu.undo')} onclick={undo}>{@html icon('undo')}</button>
    <button class="tb-btn" title={t('menu.redo')} onclick={redo}>{@html icon('redo')}</button>
    <span class="tb-sep"></span>
    <button class="tb-btn" class:on={activeStyle.b} title={ct('bold')} onclick={() => toggleStyle('b')}>{@html icon('bold')}</button>
    <button class="tb-btn" class:on={activeStyle.i} title={ct('italic')} onclick={() => toggleStyle('i')}>{@html icon('italic')}</button>
    <button class="tb-btn" class:on={activeStyle.u} title={ct('underline')} onclick={() => toggleStyle('u')}>{@html icon('underline')}</button>
    <button class="tb-btn" class:on={activeStyle.s} title={ct('strike')} onclick={() => toggleStyle('s')}>{@html icon('strike')}</button>
    <select class="tb-select" style="width:64px" title={ct('fontSize')} value={String(activeStyle.size ?? 11)} onchange={(e) => setStyle({ size: +(e.target as HTMLSelectElement).value })}>
      {#each [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36] as s}<option value={String(s)}>{s}</option>{/each}
    </select>
    <ColorPicker kind="text" current={activeStyle.color ?? null} onpick={(c) => setStyle({ color: c ?? undefined })} />
    <ColorPicker kind="highlight" current={activeStyle.bg ?? null} onpick={(c) => setStyle({ bg: c ?? undefined })} />
    <span class="tb-sep"></span>
    <button class="tb-btn" class:on={activeStyle.align === 'left'} title={ct('left')} onclick={() => setStyle({ align: activeStyle.align === 'left' ? undefined : 'left' })}>{@html icon('alignLeft')}</button>
    <button class="tb-btn" class:on={activeStyle.align === 'center'} title={ct('center')} onclick={() => setStyle({ align: activeStyle.align === 'center' ? undefined : 'center' })}>{@html icon('alignCenter')}</button>
    <button class="tb-btn" class:on={activeStyle.align === 'right'} title={ct('right')} onclick={() => setStyle({ align: activeStyle.align === 'right' ? undefined : 'right' })}>{@html icon('alignRight')}</button>
    <button class="tb-btn" class:on={activeStyle.wrap} title={ct('wrap')} onclick={() => toggleStyle('wrap')}>{@html icon('wrap')}</button>
    <button class="tb-btn" class:on={activeStyle.border} title={ct('border')} onclick={() => toggleStyle('border')}>{@html icon('table')}</button>
    <span class="tb-sep"></span>
    <select class="tb-select" style="width:150px" title={ct('format')} value={fmtPresetId} onchange={(e) => setStyle({ fmt: FORMAT_PRESETS.find((p) => p.id === (e.target as HTMLSelectElement).value)?.fmt })}>
      {#each FORMAT_PRESETS as p}<option value={p.id}>{p[lang]}</option>{/each}
      {#if fmtPresetId === 'custom'}<option value="custom">{activeStyle.fmt}</option>{/if}
    </select>
    <button class="tb-btn txt" title={ct('currency')} onclick={() => setStyle({ fmt: lang === 'de' ? '#,##0.00 "€"' : '"$"#,##0.00' })}>{lang === 'de' ? '€' : '$'}</button>
    <button class="tb-btn txt" title={ct('percent')} onclick={() => setStyle({ fmt: '0%' })}>%</button>
    <button class="tb-btn txt" title={ct('decLess')} onclick={() => changeDecimals(-1)}>,0←</button>
    <button class="tb-btn txt" title={ct('decMore')} onclick={() => changeDecimals(1)}>,00→</button>
    <span class="tb-sep"></span>
    <button class="tb-btn txt" title={ct('autosum')} onclick={() => autoSum()}>Σ</button>
    <Popover cls="tb-btn txt" title={ct('functions')}>
      {#snippet button()}<i>fx</i><span class="caret">▾</span>{/snippet}
      {#snippet children()}
        <div class="fn-pop">
          <input type="text" placeholder={ct('search')} bind:value={fnSearch} />
          <div class="fn-list">
            {#each fnList as f}<button class="menu-item" onclick={() => insertFunction(f.n)}><span class="mi-label">{f.local}</span></button>{/each}
          </div>
        </div>
      {/snippet}
    </Popover>
    <button class="tb-btn" title={ct('sortAsc')} onclick={() => sort(true)}>{@html icon('sort')}<span class="sort-dir">A→Z</span></button>
    <button class="tb-btn" title={ct('sortDesc')} onclick={() => sort(false)}><span class="sort-dir">Z→A</span></button>
    <Popover cls="tb-btn wide" title={ct('filter')} bind:open={filterOpen}>
      {#snippet button()}<span class="filter-ic" class:on={!!sheet().filter}>⏷</span>{ct('filter')}{/snippet}
      {#snippet children()}
        <div class="filter-pop">
          <div class="fp-head">{colName(sel.c)}{sel.r + 1}: {display(sel.r, sel.c) || '—'}</div>
          <label class="chk"><input type="checkbox" checked={filterChoices.every((x) => x.on)} onchange={(e) => { const on = (e.target as HTMLInputElement).checked; filterChoices = filterChoices.map((x) => ({ ...x, on })); }} /> {ct('filterAll')}</label>
          <div class="fp-list">
            {#each filterChoices as fc}
              <label class="chk"><input type="checkbox" bind:checked={fc.on} /> {fc.v || ct('filterEmpty')}</label>
            {/each}
          </div>
          <div class="fp-foot">
            <button class="btn small" onclick={() => { filterOpen = false; mutate(() => applyFilter(sheet(), 0, 0, null, () => '')); }}>{ct('filterOff')}</button>
            <button class="btn small primary" onclick={applyFilterChoice}>{ct('apply')}</button>
          </div>
        </div>
      {/snippet}
    </Popover>
    <Popover cls="tb-btn wide" title={ct('insertChart')} bind:open={chartPopOpen}>
      {#snippet button()}{@html icon('present')}<span class="caret">▾</span>{/snippet}
      {#snippet children()}
        <div class="menu-list">
          {#each [['column', 'column'], ['bar', 'bar'], ['line', 'line'], ['area', 'area'], ['pie', 'pie']] as [ty, lbl]}
            <button class="menu-item" onclick={() => { chartPopOpen = false; insertChart(ty as ChartType); }}><span class="mi-label">{ct(lbl as 'bar')}</span></button>
          {/each}
        </div>
      {/snippet}
    </Popover>
  </div>

  <!-- ================= formula bar -->
  <div class="formula-bar">
    <input class="name-box" value={nameBox} onkeydown={gotoName} onfocus={(e) => (e.target as HTMLInputElement).select()} />
    <span class="fx">fx</span>
    <input class="fbar" bind:this={barInput} value={barText} spellcheck="false"
      onfocus={() => { if (!edit) startEdit(undefined, true); }}
      oninput={(e) => { if (edit) edit.text = (e.target as HTMLInputElement).value; else startEdit((e.target as HTMLInputElement).value, true); }}
      onkeydown={editKey} />
  </div>

  <!-- ================= grid -->
  <div class="grid-wrap" style="--rh:{RH}px; --ch:{CH}px; --z:{z}">
    <div class="corner"></div>
    <div class="col-heads">
      <div class="col-heads-inner" style="transform:translateX({-scroll.x}px)">
        {#each Array(vis.c2 - vis.c1 + 1) as _, i}
          {@const c = vis.c1 + i}
          <div class="ch" class:on={c >= range.c1 && c <= range.c2} style="left:{geo.colX[c]}px;width:{geo.colX[c + 1] - geo.colX[c]}px" role="presentation"
            onmousedown={(e) => onColHeaderDown(e, c)} ondblclick={(e) => (e.target as HTMLElement).classList.contains('rs') && autofit(c)}>
            {colName(c)}{#if sheet().filter?.col === c}<span class="filter-mark">⏷</span>{/if}<span class="rs"></span>
          </div>
        {/each}
      </div>
    </div>
    <div class="row-heads">
      <div class="row-heads-inner" style="transform:translateY({-scroll.y}px)">
        {#each Array(vis.r2 - vis.r1 + 1) as _, i}
          {@const r = vis.r1 + i}
          {#if geo.rowY[r + 1] > geo.rowY[r]}
            <div class="rh" class:on={r >= range.r1 && r <= range.r2} style="top:{geo.rowY[r]}px;height:{geo.rowY[r + 1] - geo.rowY[r]}px" role="presentation" onmousedown={(e) => onRowHeaderDown(e, r)}>
              {r + 1}<span class="rs"></span>
            </div>
          {/if}
        {/each}
      </div>
    </div>
    <div class="cells-scroll" bind:this={scroller} onscroll={onScroll} role="presentation"
      onmousedown={onCellsDown} ondblclick={() => startEdit()} oncontextmenu={cellMenu}>
      <div class="cells-canvas" style="width:{geo.colX[geo.nCols]}px;height:{geo.rowY[geo.nRows]}px;font-size:{13.75 * z}px">
        {#each Array(vis.c2 - vis.c1 + 1) as _, i}<div class="vline" style="left:{geo.colX[vis.c1 + i + 1] - 1}px"></div>{/each}
        {#each Array(vis.r2 - vis.r1 + 1) as _, i}{#if geo.rowY[vis.r1 + i + 1] > geo.rowY[vis.r1 + i]}<div class="hline" style="top:{geo.rowY[vis.r1 + i + 1] - 1}px"></div>{/if}{/each}
        {#each cells as cv (cv.r + ':' + cv.c)}
          <div class={cv.cls} style={cv.style}><span>{cv.text}</span></div>
        {/each}
        <div class="sel-range" style="left:{selBox.x}px;top:{selBox.y}px;width:{selBox.w}px;height:{selBox.h}px"></div>
        <div class="sel-active" style="left:{activeBox.x}px;top:{activeBox.y}px;width:{activeBox.w}px;height:{activeBox.h}px"></div>
        {#if !edit}
          <div class="fill-handle" style="left:{selBox.x + selBox.w - 4}px;top:{selBox.y + selBox.h - 4}px" role="presentation"
            onmousedown={(e) => { e.stopPropagation(); e.preventDefault(); drag = { mode: 'fill' }; }}></div>
        {/if}
        {#if fillBox}<div class="fill-preview" style="left:{fillBox.x}px;top:{fillBox.y}px;width:{fillBox.w}px;height:{fillBox.h}px"></div>{/if}
        {#each refBoxes as rb}<div class="ref-box" style="left:{rb.x}px;top:{rb.y}px;width:{rb.w}px;height:{rb.h}px;--rc:{rb.color}"></div>{/each}
        {#if edit && !edit.bar}
          <input class="cell-edit" bind:this={cellInput} bind:value={edit.text} spellcheck="false" onkeydown={editKey}
            onmousedown={(e) => e.stopPropagation()}
            style="left:{activeBox.x}px;top:{activeBox.y}px;min-width:{activeBox.w}px;height:{activeBox.h}px;font-size:{(activeStyle.size ?? 11) * 1.25 * z}px" />
        {/if}
        {#each charts as ch (ch.id)}
          <div class="chart-box" class:sel={selChart === ch.id} style="left:{ch.x * z}px;top:{ch.y * z}px;width:{ch.w * z}px;height:{ch.h * z}px" role="presentation"
            onmousedown={(e) => { e.stopPropagation(); if (edit) commit(); selChart = ch.id; history.push(wb); drag = { mode: 'chart', chart: ch, ox: e.clientX, oy: e.clientY }; focusGrid(); }}
            oncontextmenu={(e) => e.stopPropagation()}>
            {@html chartSvgFor(ch)}
            {#if selChart === ch.id}
              <div class="chart-resize" role="presentation" onmousedown={(e) => { e.stopPropagation(); history.push(wb); drag = { mode: 'chartsize', chart: ch, ox: e.clientX, oy: e.clientY }; }}></div>
            {/if}
          </div>
        {/each}
      </div>
    </div>
    {#if loading}<div class="word-loading"><span class="spinner"></span></div>{/if}
  </div>

  {#if selectedChart}
    <div class="chart-bar">
      <span>{ct('chart')}:</span>
      <select value={selectedChart.type} onchange={(e) => mutate(() => (selectedChart!.type = (e.target as HTMLSelectElement).value as ChartType))}>
        {#each ['column', 'bar', 'line', 'area', 'pie'] as ty}<option value={ty}>{ct(ty as 'bar')}</option>{/each}
      </select>
      <input type="text" placeholder={ct('chartTitle')} value={selectedChart.title} onchange={(e) => mutate(() => (selectedChart!.title = (e.target as HTMLInputElement).value))} />
      <input type="text" class="range-in" value={selectedChart.range} onchange={(e) => { const v = (e.target as HTMLInputElement).value; if (parseA1Range(v)) mutate(() => (selectedChart!.range = v.toUpperCase())); }} />
      <label class="chk"><input type="checkbox" checked={!!selectedChart.byRow} onchange={(e) => mutate(() => (selectedChart!.byRow = (e.target as HTMLInputElement).checked))} /> {ct('seriesRows')}</label>
      <button class="btn small danger" onclick={() => deleteChart(selectedChart!.id)}>{ct('deleteChart')}</button>
    </div>
  {/if}

  <!-- ================= sheet tabs + status -->
  <div class="statusbar sheetbar">
    <div class="sheet-tabs">
      {#each tabs as name, i}
        <button class="sheet-tab" class:on={i === wb.active} onclick={() => switchSheet(i)} ondblclick={() => renameTab(i)} oncontextmenu={(e) => tabMenu(e, i)}>{name}</button>
      {/each}
      <button class="sheet-add" title={ct('addSheet')} onclick={newSheetTab}>{@html icon('plus')}</button>
    </div>
    <span class="grow"></span>
    {#if stats}
      <span>{ct('sum')}: <b>{num(stats.sum)}</b></span>
      <span>{ct('average')}: <b>{num(stats.avg)}</b></span>
      <span>{ct('count')}: <b>{stats.count}</b></span>
    {/if}
    <input class="zoom-range" type="range" min="50" max="200" step="10" bind:value={settings.calcZoom} onchange={persist} title={ct('zoom')} />
    <span class="zoom-val">{settings.calcZoom} %</span>
  </div>

  <textarea class="key-sink" bind:this={sink} onkeydown={gridKey} oncopy={(e) => onCopy(e)} oncut={(e) => onCopy(e, true)} onpaste={onPaste} aria-hidden="true" tabindex="-1"></textarea>
</div>

{#if ctx}
  <ContextMenu x={ctx.x} y={ctx.y} items={ctx.items} onclose={() => (ctx = null)} />
{/if}
