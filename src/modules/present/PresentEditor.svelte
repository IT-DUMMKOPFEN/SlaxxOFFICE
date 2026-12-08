<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { apis, markDirty, newDoc, openDialog, saveDoc, exportDoc, type Doc } from '../../lib/docs.svelte';
  import { settings, toast } from '../../lib/state.svelte';
  import { t, mk } from '../../lib/i18n';
  import { icon } from '../../lib/icons';
  import { pickFiles, clipRead, clipWrite } from '../../lib/platform';
  import type { MenuItem } from '../../lib/menu';
  import Popover from '../../components/Popover.svelte';
  import ContextMenu from '../../components/ContextMenu.svelte';
  import ColorPicker from '../word/ColorPicker.svelte';
  import SlideView from './SlideView.svelte';
  import Show from './Show.svelte';
  import { type Presentation, type Slide, type El, type ShapeKind, type Transition, type Layout, newPresentation, makeSlide, uid, clonePres, THEME, plainText } from './model';
  import { pt } from './i18n';
  import { importPresentation, exportPresentation } from './io';
  import { bytesToDataUrl, mimeFromName } from '../word/io/model';

  let { doc, active }: { doc: Doc; active: boolean } = $props();

  let pres = $state<Presentation>(newPresentation(settings.lang));
  let cur = $state(0);
  let selected = $state<string[]>([]);
  let editing = $state<string | null>(null);
  let pendingHtml: string | null = null;
  let showing = $state<number | null>(null);
  let ctx = $state<{ x: number; y: number; items: MenuItem[] } | null>(null);
  let loading = $state(false);
  let stageW = $state(800), stageH = $state(500);
  let stage: HTMLDivElement;
  let version = 0, savedVersion = 0;
  const undoStack: Presentation[] = [];
  const redoStack: Presentation[] = [];
  let clipEls: El[] = [];
  let dragIdx: number | null = null;

  const slide = $derived(pres.slides[cur] ?? pres.slides[0]);
  const scale = $derived(Math.max(0.1, Math.min((stageW - 48) / pres.w, (stageH - 40) / pres.h)));
  const thumbScale = $derived(168 / pres.w);
  const selEls = $derived(slide ? slide.els.filter((e) => selected.includes(e.id)) : []);
  const one = $derived(selEls.length === 1 ? selEls[0] : null);

  // ---------------------------------------------------------------- history
  function snapshot() {
    undoStack.push(clonePres($state.snapshot(pres) as Presentation));
    if (undoStack.length > 60) undoStack.shift();
    redoStack.length = 0;
  }
  function touched() { version++; markDirty(doc.id, version !== savedVersion); }
  function mutate(fn: () => void) { commitText(); snapshot(); fn(); touched(); }
  function undo() {
    commitText();
    const p = undoStack.pop();
    if (!p) return;
    redoStack.push(clonePres($state.snapshot(pres) as Presentation));
    pres = p; cur = Math.min(cur, pres.slides.length - 1); selected = []; touched();
  }
  function redo() {
    const p = redoStack.pop();
    if (!p) return;
    undoStack.push(clonePres($state.snapshot(pres) as Presentation));
    pres = p; cur = Math.min(cur, pres.slides.length - 1); selected = []; touched();
  }

  // ---------------------------------------------------------------- text editing
  function commitText() {
    if (editing && pendingHtml !== null) {
      const el = slide?.els.find((e) => e.id === editing);
      if (el && el.html !== pendingHtml) { snapshot(); el.html = pendingHtml; touched(); }
    }
    pendingHtml = null;
    editing = null;
  }
  function startText(el: El) {
    if (el.type === 'image' || el.shape === 'line') return;
    commitText();
    selected = [el.id];
    editing = el.id;
    pendingHtml = el.html ?? '';
  }
  function cmd(name: string, value?: string) {
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand(name, false, value);
    const node = stage.querySelector<HTMLElement>('.editing .tx-inner');
    if (node) pendingHtml = node.innerHTML;
  }

  // ---------------------------------------------------------------- element operations
  function addEl(el: Omit<El, 'id'>, edit = false) {
    const e: El = { id: uid(), ...el };
    mutate(() => slide.els.push(e));
    selected = [e.id];
    if (edit) requestAnimationFrame(() => startText(slide.els.find((x) => x.id === e.id)!));
  }
  function addTextBox() {
    const w = pres.w * 0.5, h = 60;
    addEl({ type: 'text', x: (pres.w - w) / 2, y: (pres.h - h) / 2, w, h, html: `<p>${settings.lang === 'de' ? 'Text' : 'Text'}</p>`, fontSize: 24, color: THEME.text, align: 'left', valign: 'top' }, true);
  }
  function addShape(kind: ShapeKind) {
    const s = Math.min(pres.w, pres.h) * 0.3;
    const w = kind === 'arrow' || kind === 'line' ? s * 1.4 : s, h = kind === 'line' ? 0 : kind === 'arrow' ? s * 0.5 : s;
    addEl({ type: 'shape', shape: kind, x: (pres.w - w) / 2, y: (pres.h - Math.max(h, 1)) / 2, w, h: Math.max(h, 1), fill: kind === 'line' ? null : THEME.accent, stroke: kind === 'line' ? '#222b38' : null, strokeW: kind === 'line' ? 3 : 2, html: '', fontSize: 20, color: '#ffffff', align: 'center', valign: 'middle' });
  }
  async function addImage() {
    const files = await pickFiles(pt('image'), [{ name: pt('imageFilter'), extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'] }]);
    for (const f of files) insertImageSrc(bytesToDataUrl(f.bytes, mimeFromName(f.name)));
  }
  function insertImageSrc(src: string) {
    const img = new Image();
    img.onload = () => {
      const max = 0.7;
      const s = Math.min((pres.w * max) / img.naturalWidth, (pres.h * max) / img.naturalHeight, 1);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      addEl({ type: 'image', src, x: (pres.w - w) / 2, y: (pres.h - h) / 2, w, h });
    };
    img.src = src;
  }
  function deleteSelected() {
    if (!selected.length) return;
    mutate(() => { slide.els = slide.els.filter((e) => !selected.includes(e.id)); });
    selected = [];
  }
  function arrange(front: boolean) {
    mutate(() => {
      const sel = slide.els.filter((e) => selected.includes(e.id));
      const rest = slide.els.filter((e) => !selected.includes(e.id));
      slide.els = front ? [...rest, ...sel] : [...sel, ...rest];
    });
  }
  function setOnSelected(patch: Partial<El>) {
    if (!selEls.length) return;
    mutate(() => { for (const e of selEls) Object.assign(e, patch); });
  }
  // elements stay in an internal clipboard; their text also goes to the system clipboard
  let clipMark = '';
  function copyEls() {
    if (!selEls.length) return;
    clipEls = JSON.parse(JSON.stringify($state.snapshot(selEls)));
    clipMark = selEls.map((e) => plainText(e.html ?? '')).filter(Boolean).join('\n') || '\u200b';
    clipWrite(clipMark).catch(() => {});
  }
  function cutEls() { copyEls(); deleteSelected(); }
  const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  async function paste() {
    let text = '';
    try { text = (await clipRead()).text.replace(/\r\n?/g, '\n'); } catch { /* use internal clipboard */ }
    if (editing) {
      const node = stage.querySelector<HTMLElement>('.editing .tx-inner');
      node?.focus();
      if (text) document.execCommand('insertText', false, text);
      return;
    }
    if (clipEls.length && (!text || text === clipMark)) { pasteEls(); return; }
    if (!text.trim()) { if (clipEls.length) pasteEls(); return; }
    // text from another program -> new text box
    const lines = text.trim().split('\n');
    const w = pres.w * 0.6, h = Math.min(pres.h * 0.8, 40 + lines.length * 30);
    addEl({ type: 'text', x: (pres.w - w) / 2, y: (pres.h - h) / 2, w, h, html: lines.map((l) => `<p>${escHtml(l)}</p>`).join(''), fontSize: 24, color: THEME.text, align: 'left', valign: 'top' });
  }
  function duplicateEls() {
    const keep = clipEls;
    clipEls = JSON.parse(JSON.stringify($state.snapshot(selEls)));
    pasteEls();
    clipEls = keep;
  }
  function pasteEls() {
    if (!clipEls.length) return;
    const copies = clipEls.map((e) => ({ ...JSON.parse(JSON.stringify(e)), id: uid(), x: e.x + 16, y: e.y + 16 }));
    mutate(() => slide.els.push(...copies));
    selected = copies.map((c) => c.id);
    clipEls = copies;
  }

  // ---------------------------------------------------------------- slides
  function addSlide(layout: Layout) {
    mutate(() => { pres.slides.splice(cur + 1, 0, makeSlide(layout, pres, settings.lang)); });
    cur = cur + 1; selected = [];
  }
  function duplicateSlide(i = cur) {
    mutate(() => {
      const copy: Slide = JSON.parse(JSON.stringify($state.snapshot(pres.slides[i])));
      copy.id = uid();
      copy.els.forEach((e) => (e.id = uid()));
      pres.slides.splice(i + 1, 0, copy);
    });
    cur = i + 1;
  }
  function deleteSlide(i = cur) {
    if (pres.slides.length < 2) return;
    mutate(() => { pres.slides.splice(i, 1); });
    cur = Math.min(cur, pres.slides.length - 1); selected = [];
  }
  function moveSlide(from: number, to: number) {
    if (to < 0 || to >= pres.slides.length || from === to) return;
    mutate(() => { const [s] = pres.slides.splice(from, 1); pres.slides.splice(to, 0, s); });
    cur = to;
  }
  function slideMenu(e: MouseEvent, i: number) {
    e.preventDefault();
    cur = i;
    ctx = { x: e.clientX, y: e.clientY, items: [
      { label: pt('newSlide'), icon: 'plus', action: () => addSlide('titleContent') },
      { label: pt('duplicate'), icon: 'copy', action: () => duplicateSlide(i) },
      { label: pt('moveUp'), disabled: i === 0, action: () => moveSlide(i, i - 1) },
      { label: pt('moveDown'), disabled: i === pres.slides.length - 1, action: () => moveSlide(i, i + 1) },
      'sep',
      { label: pt('deleteSlide'), icon: 'x', disabled: pres.slides.length < 2, action: () => deleteSlide(i) },
    ] };
  }
  function setRatio(r: '16:9' | '4:3') {
    const nw = r === '16:9' ? 960 : 720;
    if (nw === pres.w) return;
    mutate(() => {
      const f = nw / pres.w;
      for (const s of pres.slides) for (const e of s.els) { e.x *= f; e.w *= f; }
      pres.w = nw;
    });
  }

  // ---------------------------------------------------------------- mouse on canvas
  let drag: null | { el: El; handle?: string; sx: number; sy: number; orig: { x: number; y: number; w: number; h: number }; others: { el: El; x: number; y: number }[]; moved: boolean } = null;
  function onElDown(e: MouseEvent, el: El, handle?: string) {
    if (e.button !== 0) return;
    if (editing === el.id) return;
    e.stopPropagation();
    e.preventDefault();
    commitText();
    if (e.shiftKey) selected = selected.includes(el.id) ? selected.filter((x) => x !== el.id) : [...selected, el.id];
    else if (!selected.includes(el.id)) selected = [el.id];
    const others = slide.els.filter((x) => selected.includes(x.id) && x.id !== el.id).map((x) => ({ el: x, x: x.x, y: x.y }));
    drag = { el, handle, sx: e.clientX, sy: e.clientY, orig: { x: el.x, y: el.y, w: el.w, h: el.h }, others, moved: false };
  }
  function onMove(e: MouseEvent) {
    if (!drag) return;
    const dx = (e.clientX - drag.sx) / scale, dy = (e.clientY - drag.sy) / scale;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 2) return;
    if (!drag.moved) { snapshot(); drag.moved = true; }
    const { el, orig, handle } = drag;
    if (!handle) {
      let nx = orig.x + dx, ny = orig.y + dy;
      // snap to slide centre and edges
      const snap = 6 / scale;
      const cx = nx + el.w / 2, cy = ny + el.h / 2;
      if (Math.abs(cx - pres.w / 2) < snap) nx = pres.w / 2 - el.w / 2;
      if (Math.abs(cy - pres.h / 2) < snap) ny = pres.h / 2 - el.h / 2;
      if (Math.abs(nx) < snap) nx = 0;
      if (Math.abs(ny) < snap) ny = 0;
      el.x = Math.round(nx); el.y = Math.round(ny);
      for (const o of drag.others) { o.el.x = Math.round(o.x + dx); o.el.y = Math.round(o.y + dy); }
    } else {
      let { x, y, w, h } = orig;
      if (handle.includes('e')) w = orig.w + dx;
      if (handle.includes('s')) h = orig.h + dy;
      if (handle.includes('w')) { w = orig.w - dx; x = orig.x + dx; }
      if (handle.includes('n')) { h = orig.h - dy; y = orig.y + dy; }
      if (e.shiftKey && el.type !== 'text' && handle.length === 2) { const r = orig.w / orig.h; if (w / h > r) w = h * r; else h = w / r; }
      if (el.type === 'image' && handle.length === 2 && !e.altKey) { const r = orig.w / orig.h; if (Math.abs(dx) > Math.abs(dy)) h = w / r; else w = h * r; if (handle.includes('n')) y = orig.y + orig.h - h; if (handle.includes('w')) x = orig.x + orig.w - w; }
      const minH = el.shape === 'line' ? 1 : 12;
      el.x = Math.round(x); el.y = Math.round(y); el.w = Math.max(12, Math.round(w)); el.h = Math.max(minH, Math.round(h));
    }
  }
  function onUp() { if (drag?.moved) touched(); drag = null; }
  function stageMenu(e: MouseEvent) {
    const elNode = (e.target as HTMLElement).closest<HTMLElement>('.sel-el');
    if (elNode?.classList.contains('editing')) return; // native menu while typing
    e.preventDefault();
    const id = elNode?.dataset.id;
    if (id && !selected.includes(id)) { commitText(); selected = [id]; }
    if (!id) { commitText(); selected = []; }
    const has = selected.length > 0;
    ctx = { x: e.clientX, y: e.clientY, items: [
      { label: t('menu.cut'), icon: 'cut', kbd: `${mk()}+X`, disabled: !has, action: () => cutEls() },
      { label: t('menu.copy'), icon: 'copy', kbd: `${mk()}+C`, disabled: !has, action: () => copyEls() },
      { label: t('menu.paste'), icon: 'paste', kbd: `${mk()}+V`, action: () => paste() },
      { label: pt('dupEl'), kbd: `${mk()}+D`, disabled: !has, action: () => duplicateEls() },
      'sep',
      { label: pt('front'), disabled: !has, action: () => arrange(true) },
      { label: pt('back'), disabled: !has, action: () => arrange(false) },
      'sep',
      { label: pt('delete'), icon: 'x', disabled: !has, action: () => deleteSelected() },
    ] };
  }
  function onStageDown(e: MouseEvent) {
    if ((e.target as HTMLElement).closest('.sel-el')) return;
    commitText();
    selected = [];
  }

  // ---------------------------------------------------------------- keys
  function onKey(e: KeyboardEvent) {
    if (!active || showing !== null) return;
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, select, [contenteditable="true"]')) {
      if (e.key === 'Escape' && editing) { e.preventDefault(); const id = editing; commitText(); selected = [id]; }
      return;
    }
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === 'F5') { e.preventDefault(); present(e.shiftKey ? cur : 0); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && selected.length) { e.preventDefault(); deleteSelected(); }
    else if (e.key === 'Escape') selected = [];
    else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    else if (mod && e.key.toLowerCase() === 'c' && selected.length) { e.preventDefault(); copyEls(); }
    else if (mod && e.key.toLowerCase() === 'x' && selected.length) { e.preventDefault(); cutEls(); }
    else if (mod && e.key.toLowerCase() === 'v') { e.preventDefault(); paste(); }
    else if (mod && e.key.toLowerCase() === 'd' && selected.length) { e.preventDefault(); duplicateEls(); }
    else if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); selected = slide.els.map((x) => x.id); }
    else if (e.key.startsWith('Arrow') && selected.length) {
      e.preventDefault();
      const d = e.shiftKey ? 10 : 1;
      mutate(() => { for (const el of selEls) { if (e.key === 'ArrowLeft') el.x -= d; if (e.key === 'ArrowRight') el.x += d; if (e.key === 'ArrowUp') el.y -= d; if (e.key === 'ArrowDown') el.y += d; } });
    }
    else if ((e.key === 'PageDown' || e.key === 'ArrowDown') && !selected.length) { cur = Math.min(pres.slides.length - 1, cur + 1); }
    else if ((e.key === 'PageUp' || e.key === 'ArrowUp') && !selected.length) { cur = Math.max(0, cur - 1); }
    else if (e.key === 'Enter' && one && (one.type === 'text' || one.type === 'shape')) { e.preventDefault(); startText(one); }
  }

  function present(from: number) { commitText(); selected = []; showing = from; }

  // ---------------------------------------------------------------- API
  function exec(c: string, arg?: unknown): boolean | void {
    switch (c) {
      case 'undo': undo(); break;
      case 'redo': redo(); break;
      case 'copy': case 'cut': {
        if (editing) {
          const s = window.getSelection()?.toString() ?? '';
          if (s) clipWrite(s).then(() => { if (c === 'cut') document.execCommand('delete'); }).catch(() => document.execCommand(c));
        } else if (c === 'cut') cutEls(); else copyEls();
        break;
      }
      case 'paste': paste(); break;
      case 'selectAll': selected = slide.els.map((x) => x.id); break;
      case 'newSlide': addSlide((arg as Layout) ?? 'titleContent'); break;
      case 'duplicateSlide': duplicateSlide(); break;
      case 'deleteSlide': deleteSlide(); break;
      case 'textbox': addTextBox(); break;
      case 'image': addImage(); break;
      case 'shape': addShape((arg as ShapeKind) ?? 'rect'); break;
      case 'present': present((arg as number) ?? 0); break;
      case 'transition': mutate(() => (slide.transition = arg as Transition)); break;
      case 'ratio': setRatio(arg as '16:9'); break;
      case 'pdf': exportDoc(doc, 'pdf', 'PDF'); break;
      case 'isEmpty': return pres.slides.length === 1 && version === 0;
      case 'markSaved': savedVersion = version; break;
      case 'focus': break;
    }
  }
  async function serialize(ext: string): Promise<Uint8Array> {
    commitText();
    return exportPresentation($state.snapshot(pres) as Presentation, ext, doc.title.replace(/\.[^.]+$/, ''));
  }

  onMount(() => {
    apis.set(doc.id, { exec, serialize, focus: () => {} });
    if (doc.initial) {
      const bytes = doc.initial;
      doc.initial = null;
      loading = true;
      importPresentation(bytes, doc.ext)
        .then((p) => { pres = p; cur = 0; version = 0; savedVersion = 0; markDirty(doc.id, false); })
        .catch((e) => toast(String(e?.message ?? e), 'error', 8000))
        .finally(() => (loading = false));
    }
    const ro = new ResizeObserver(() => { stageW = stage.clientWidth; stageH = stage.clientHeight; });
    ro.observe(stage);
    return () => ro.disconnect();
  });
  $effect(() => { cur; untrack(() => { commitText(); selected = []; }); });

  const LAYOUTS: [Layout, 'lTitle' | 'lTitleContent' | 'lTwo' | 'lSection' | 'lTitleOnly' | 'lBlank'][] = [
    ['title', 'lTitle'], ['titleContent', 'lTitleContent'], ['twoContent', 'lTwo'], ['section', 'lSection'], ['titleOnly', 'lTitleOnly'], ['blank', 'lBlank'],
  ];
  const SHAPES: ShapeKind[] = ['rect', 'roundRect', 'ellipse', 'triangle', 'diamond', 'arrow', 'star', 'line'];
  const SIZES = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 54, 66, 80, 96];
  const TRANS: [Transition, 'tNone' | 'tFade' | 'tPush' | 'tWipe' | 'tZoom'][] = [['none', 'tNone'], ['fade', 'tFade'], ['push', 'tPush'], ['wipe', 'tWipe'], ['zoom', 'tZoom']];
  let layoutOpen = $state(false);
  let shapeOpen = $state(false);
  let presentOpen = $state(false);
</script>

<svelte:window onmousemove={onMove} onmouseup={onUp} onkeydown={onKey} />

<div class="module present-module">
  <div class="toolbar wrap">
    <button class="tb-btn" title={t('menu.newPresent')} onclick={() => newDoc('present')}>{@html icon('plus')}</button>
    <button class="tb-btn" title={t('menu.open')} onclick={() => openDialog('present')}>{@html icon('open')}</button>
    <button class="tb-btn" title={t('menu.save')} onclick={() => saveDoc(doc)}>{@html icon('save')}</button>
    <button class="tb-btn" title={t('menu.exportPdf')} onclick={() => exec('pdf')}>{@html icon('pdf')}</button>
    <span class="tb-sep"></span>
    <button class="tb-btn" title={t('menu.undo')} onclick={undo}>{@html icon('undo')}</button>
    <button class="tb-btn" title={t('menu.redo')} onclick={redo}>{@html icon('redo')}</button>
    <span class="tb-sep"></span>
    <Popover cls="tb-btn wide labeled" title={pt('newSlide')} bind:open={layoutOpen}>
      {#snippet button()}{@html icon('plus')}<span>{pt('newSlide')}</span><span class="caret">▾</span>{/snippet}
      {#snippet children()}
        <div class="layout-grid">
          {#each LAYOUTS as [l, label]}
            <button class="layout-btn" onclick={() => { layoutOpen = false; addSlide(l); }}>
              <SlideView slide={makeSlide(l, pres, settings.lang)} w={pres.w} h={pres.h} scale={110 / pres.w} />
              <span>{pt(label)}</span>
            </button>
          {/each}
        </div>
      {/snippet}
    </Popover>
    <button class="tb-btn" title={pt('textbox')} onclick={addTextBox}><b class="tb-a">T</b></button>
    <button class="tb-btn" title={pt('image')} onclick={addImage}>{@html icon('image')}</button>
    <Popover cls="tb-btn wide" title={pt('shape')} bind:open={shapeOpen}>
      {#snippet button()}<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="9" width="10" height="10" rx="1"/><circle cx="16" cy="8" r="5"/></svg><span class="caret">▾</span>{/snippet}
      {#snippet children()}
        <div class="shape-grid">
          {#each SHAPES as s}
            <button class="shape-btn" title={pt(s)} onclick={() => { shapeOpen = false; addShape(s); }}>
              <svg viewBox="-2 -2 36 28" width="36" height="28"><path d={({ rect: 'M0,0H32V24H0Z', roundRect: 'M5,0H27Q32,0 32,5V19Q32,24 27,24H5Q0,24 0,19V5Q0,0 5,0Z', ellipse: 'M16,0A16,12 0 1 1 15.9,0Z', triangle: 'M16,0L32,24H0Z', diamond: 'M16,0L32,12L16,24L0,12Z', arrow: 'M0,7H20V0L32,12L20,24V17H0Z', star: 'M16,0L19.8,8.3L28.6,8.6L21.6,14.1L24.1,22.7L16,17.8L7.9,22.7L10.4,14.1L3.4,8.6L12.2,8.3Z', line: 'M0,24L32,0' } as Record<string, string>)[s]} fill={s === 'line' ? 'none' : 'currentColor'} stroke="currentColor" stroke-width={s === 'line' ? 2.5 : 0} /></svg>
            </button>
          {/each}
        </div>
      {/snippet}
    </Popover>
    <span class="tb-sep"></span>
    {#if one && (one.type === 'text' || one.type === 'shape')}
      <select class="tb-select" style="width:64px" title={pt('fontSize')} value={String(one.fontSize ?? 18)} onchange={(e) => setOnSelected({ fontSize: +(e.target as HTMLSelectElement).value })}>
        {#if !SIZES.includes(one.fontSize ?? 18)}<option value={String(one.fontSize ?? 18)}>{one.fontSize}</option>{/if}
        {#each SIZES as s}<option value={String(s)}>{s}</option>{/each}
      </select>
      <button class="tb-btn" title={pt('bold')} class:on={!editing && one.bold} onmousedown={(e) => e.preventDefault()} onclick={() => (editing ? cmd('bold') : setOnSelected({ bold: !one.bold }))}>{@html icon('bold')}</button>
      <button class="tb-btn" title={pt('italic')} onmousedown={(e) => e.preventDefault()} onclick={() => (editing ? cmd('italic') : null)} disabled={!editing}>{@html icon('italic')}</button>
      <button class="tb-btn" title={pt('underline')} onmousedown={(e) => e.preventDefault()} onclick={() => (editing ? cmd('underline') : null)} disabled={!editing}>{@html icon('underline')}</button>
      <ColorPicker kind="text" current={one.color ?? null} onpick={(c) => (editing ? cmd('foreColor', c ?? '#222b38') : setOnSelected({ color: c ?? '#222b38' }))} />
      <button class="tb-btn" class:on={(one.align ?? 'left') === 'left'} title={pt('left')} onclick={() => setOnSelected({ align: 'left' })}>{@html icon('alignLeft')}</button>
      <button class="tb-btn" class:on={one.align === 'center'} title={pt('center')} onclick={() => setOnSelected({ align: 'center' })}>{@html icon('alignCenter')}</button>
      <button class="tb-btn" class:on={one.align === 'right'} title={pt('right')} onclick={() => setOnSelected({ align: 'right' })}>{@html icon('alignRight')}</button>
      <button class="tb-btn" title={pt('bullets')} onmousedown={(e) => e.preventDefault()} onclick={() => (editing ? cmd('insertUnorderedList') : startText(one))}>{@html icon('listBullet')}</button>
      <button class="tb-btn" title={pt('numbers')} onmousedown={(e) => e.preventDefault()} onclick={() => (editing ? cmd('insertOrderedList') : startText(one))}>{@html icon('listOrdered')}</button>
      <select class="tb-select" style="width:84px" title="↕" value={one.valign ?? (one.type === 'shape' ? 'middle' : 'top')} onchange={(e) => setOnSelected({ valign: (e.target as HTMLSelectElement).value as El['valign'] })}>
        <option value="top">{pt('vTop')}</option><option value="middle">{pt('vMiddle')}</option><option value="bottom">{pt('vBottom')}</option>
      </select>
      <span class="tb-sep"></span>
    {/if}
    {#if selEls.length}
      {#if selEls.some((e) => e.type !== 'image')}
        <ColorPicker kind="highlight" current={one?.fill ?? null} onpick={(c) => setOnSelected({ fill: c })} />
        <span class="tb-label">{pt('fill')}</span>
        <ColorPicker kind="text" current={one?.stroke ?? null} onpick={(c) => setOnSelected({ stroke: c, strokeW: one?.strokeW ?? 2 })} />
        <span class="tb-label">{pt('stroke')}</span>
      {/if}
      <button class="tb-btn" title={pt('front')} onclick={() => arrange(true)}>⬆</button>
      <button class="tb-btn" title={pt('back')} onclick={() => arrange(false)}>⬇</button>
      <button class="tb-btn" title={pt('delete')} onclick={deleteSelected}>{@html icon('x')}</button>
    {:else}
      <ColorPicker kind="highlight" current={slide?.bg ?? '#ffffff'} onpick={(c) => mutate(() => (slide.bg = c ?? '#ffffff'))} />
      <span class="tb-label">{pt('background')}</span>
      <select class="tb-select" style="width:150px" title={pt('transition')} value={slide?.transition ?? 'none'} onchange={(e) => exec('transition', (e.target as HTMLSelectElement).value)}>
        {#each TRANS as [tr, label]}<option value={tr}>{pt(label)}</option>{/each}
      </select>
      <button class="btn small" onclick={() => mutate(() => pres.slides.forEach((s) => (s.transition = slide.transition)))}>{pt('allSlides')}</button>
      <select class="tb-select" style="width:76px" title={pt('ratio')} value={pres.w === 960 ? '16:9' : '4:3'} onchange={(e) => setRatio((e.target as HTMLSelectElement).value as '16:9')}>
        <option value="16:9">16:9</option><option value="4:3">4:3</option>
      </select>
    {/if}
    <span class="grow"></span>
    <Popover cls="btn primary present-btn" title={pt('present')} bind:open={presentOpen} align="right">
      {#snippet button()}▶ {pt('present')} <span class="caret">▾</span>{/snippet}
      {#snippet children()}
        <div class="menu-list">
          <button class="menu-item" onclick={() => { presentOpen = false; present(0); }}><span class="mi-label">{pt('fromStart')}</span><span class="mi-kbd">F5</span></button>
          <button class="menu-item" onclick={() => { presentOpen = false; present(cur); }}><span class="mi-label">{pt('fromCurrent')}</span><span class="mi-kbd">⇧+F5</span></button>
        </div>
      {/snippet}
    </Popover>
  </div>

  <div class="present-main">
    <aside class="slide-list">
      {#each pres.slides as s, i (s.id)}
        <div class="thumb-row" class:on={i === cur} role="presentation" draggable="true"
          ondragstart={() => (dragIdx = i)} ondragover={(e) => e.preventDefault()} ondrop={() => { if (dragIdx !== null) moveSlide(dragIdx, i); dragIdx = null; }}
          onclick={() => (cur = i)} oncontextmenu={(e) => slideMenu(e, i)}>
          <span class="thumb-no">{i + 1}{#if s.transition !== 'none'}<i class="tr-mark">✦</i>{/if}</span>
          <div class="thumb"><SlideView slide={s} w={pres.w} h={pres.h} scale={thumbScale} /></div>
        </div>
      {/each}
      <button class="thumb-add" onclick={() => addSlide('titleContent')}>{@html icon('plus')} {pt('newSlide')}</button>
    </aside>
    <div class="stage-col">
      <div class="stage" bind:this={stage} role="presentation" onmousedown={onStageDown} oncontextmenu={stageMenu}>
        {#if slide}
          <SlideView {slide} w={pres.w} h={pres.h} {scale} {selected} {editing} interactive cls="stage-slide"
            {onElDown} onElDbl={(e, el) => { e.stopPropagation(); startText(el); }}
            onTextInput={(_el, html) => (pendingHtml = html)} />
        {/if}
        {#if loading}<div class="word-loading"><span class="spinner"></span></div>{/if}
      </div>
      <textarea class="notes" placeholder={pt('notes')} value={slide?.notes ?? ''}
        onchange={(e) => mutate(() => (slide.notes = (e.target as HTMLTextAreaElement).value))}></textarea>
    </div>
  </div>
  <div class="statusbar">
    <span>{pt('slide')} {cur + 1} {pt('of')} {pres.slides.length}</span>
    <span class="grow"></span>
    <span>{pres.w === 960 ? '16:9' : '4:3'}</span>
    <span>{Math.round(scale * 100)} %</span>
  </div>
</div>

{#if showing !== null}
  <Show pres={$state.snapshot(pres) as Presentation} start={showing} onexit={(last) => { showing = null; cur = last; }} />
{/if}
{#if ctx}
  <ContextMenu x={ctx.x} y={ctx.y} items={ctx.items} onclose={() => (ctx = null)} />
{/if}
