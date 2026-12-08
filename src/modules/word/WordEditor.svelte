<script lang="ts">
  import { onMount, onDestroy, untrack } from 'svelte';
  import { Editor } from '@tiptap/core';
  import type { Node as PMNode } from '@tiptap/pm/model';
  import { apis, markDirty, newDoc, openDialog, saveDoc, exportDoc, promptUser, type Doc } from '../../lib/docs.svelte';
  import { settings, persist, toast } from '../../lib/state.svelte';
  import { t } from '../../lib/i18n';
  import { icon } from '../../lib/icons';
  import { pickFiles, clipRead, clipWrite } from '../../lib/platform';
  import type { MenuItem } from '../../lib/menu';
  import Popover from '../../components/Popover.svelte';
  import ContextMenu from '../../components/ContextMenu.svelte';
  import ColorPicker from './ColorPicker.svelte';
  import { wordExtensions } from './extensions';
  import { refreshSpell, wordAt } from './spellcheck';
  import { findKey } from './find';
  import { wt } from './i18n';
  import { importWord, exportWord } from './io';
  import { type WordMeta, PAGE_SIZES, defaultMeta, bytesToDataUrl, mimeFromName, type PageSize } from './io/model';
  import {
    SPELL_LANGS, spellAvailable, installedLangs, ensureLang, suggest, addToDictionary, ignored, defaultSpellLang, langName,
    personalWords, removeFromDictionary, detectLanguage, dictForLanguage,
  } from '../../lib/spell';
  import * as tf from '../text/transform';

  let { doc, active }: { doc: Doc; active: boolean } = $props();

  let host: HTMLDivElement;
  let paperEl: HTMLDivElement;
  let editor: Editor | null = $state(null);
  let tick = $state(0);
  let meta = $state<WordMeta>(defaultMeta());
  let savedDoc: PMNode | null = null;
  let metaDirty = false;
  let loading = $state(false);

  let spellLang = $state(settings.spellLang || defaultSpellLang(settings.lang));
  let installed = $state<Map<string, boolean>>(new Map());
  let ctx = $state<{ x: number; y: number; items: MenuItem[] } | null>(null);
  let pages = $state(1);
  let personalOpen = $state(false);
  let personalList = $state<string[]>([]);

  // find & replace
  let findOpen = $state(false);
  let findQuery = $state('');
  let replaceText = $state('');
  let fMatchCase = $state(false);
  let fWholeWord = $state(false);
  let fRegex = $state(false);
  let findInput: HTMLInputElement | undefined = $state();

  const MM = 3.7795; // px per mm
  const pageW = $derived((meta.page.landscape ? PAGE_SIZES[meta.page.size][1] : PAGE_SIZES[meta.page.size][0]) * MM);
  const pageH = $derived((meta.page.landscape ? PAGE_SIZES[meta.page.size][0] : PAGE_SIZES[meta.page.size][1]) * MM);

  const FONTS = ['Calibri', 'Arial', 'Helvetica', 'Times New Roman', 'Georgia', 'Garamond', 'Cambria', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Segoe UI', 'Inter', 'Palatino', 'Courier New', 'Menlo', 'Comic Sans MS'];
  const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48, 60, 72];
  const LINE_HEIGHTS = ['1', '1.15', '1.5', '2', '2.5', '3'];

  // ---------------------------------------------------------------- reactive editor state
  const is = (name: string, attrs?: Record<string, unknown>) => { tick; return editor?.isActive(name, attrs) ?? false; };
  const textAttr = (k: string): string | null => { tick; return (editor?.getAttributes('textStyle')[k] as string) ?? null; };
  const blockStyle = $derived.by(() => {
    tick;
    if (!editor) return 'p';
    for (const l of [1, 2, 3, 4]) if (editor.isActive('heading', { level: l })) return 'h' + l;
    if (editor.isActive('codeBlock')) return 'code';
    if (editor.isActive('blockquote')) return 'quote';
    return 'p';
  });
  const curFont = $derived.by(() => { tick; return (textAttr('fontFamily') ?? '').split(',')[0].replace(/["']/g, ''); });
  const curSize = $derived.by(() => { tick; const s = textAttr('fontSize'); return s ? String(parseFloat(s)) : ''; });
  const curAlign = $derived.by(() => {
    tick;
    for (const a of ['center', 'right', 'justify']) if (editor?.isActive({ textAlign: a })) return a;
    return 'left';
  });
  const counts = $derived.by(() => {
    tick;
    const s = editor?.storage.characterCount as { words: () => number; characters: () => number } | undefined;
    return { words: s?.words() ?? 0, chars: s?.characters() ?? 0 };
  });
  const findInfo = $derived.by(() => { tick; const s = editor ? findKey.getState(editor.state) : null; return { n: s?.results.length ?? 0, i: s?.index ?? -1 }; });

  function chain() { return editor!.chain().focus(); }

  // ---------------------------------------------------------------- formatting commands
  function setStyle(v: string) {
    const c = chain();
    if (editor!.isActive('blockquote') && v !== 'quote') c.lift('blockquote');
    if (v === 'p') c.setParagraph();
    else if (v.startsWith('h')) c.setHeading({ level: +v[1] as 1 | 2 | 3 | 4 });
    else if (v === 'quote') { if (!editor!.isActive('blockquote')) c.setParagraph().setBlockquote(); }
    else if (v === 'code') c.toggleCodeBlock();
    c.run();
  }

  function setFont(f: string) {
    if (!f) chain().unsetFontFamily().run();
    else chain().setFontFamily(/\s/.test(f) ? `"${f}"` : f).run();
  }
  function setSize(v: string) {
    const n = parseFloat(v.replace(',', '.'));
    if (!n || n < 4 || n > 400) chain().unsetFontSize().run();
    else chain().setFontSize(`${n}pt`).run();
  }
  function growFont(d: number) {
    const cur = parseFloat(curSize) || 11;
    const i = SIZES.findIndex((s) => s >= cur);
    const next = SIZES[Math.max(0, Math.min(SIZES.length - 1, (i < 0 ? SIZES.length - 1 : i) + d))];
    setSize(String(next));
  }

  async function insertLink() {
    const prev = editor!.getAttributes('link').href ?? '';
    const url = await promptUser(wt('linkTitle'), wt('linkUrl'), prev || 'https://');
    if (url === null) return;
    if (!url || url === 'https://') { chain().extendMarkRange('link').unsetLink().run(); return; }
    if (editor!.state.selection.empty && !editor!.isActive('link')) {
      chain().insertContent({ type: 'text', text: url, marks: [{ type: 'link', attrs: { href: url } }] }).run();
    } else chain().extendMarkRange('link').setLink({ href: url }).run();
  }

  async function insertImage() {
    const files = await pickFiles(wt('image'), [{ name: wt('imageFilter'), extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'svg'] }]);
    for (const f of files) addImage(bytesToDataUrl(f.bytes, mimeFromName(f.name)));
  }
  function addImage(src: string) {
    const img = new Image();
    img.onload = () => {
      const maxW = pageW - (meta.page.margins.left + meta.page.margins.right) * MM;
      const w = Math.min(img.naturalWidth, maxW);
      chain().setImage({ src, width: Math.round(w) } as never).run();
    };
    img.src = src;
  }

  function insertTable(cols: number, rows: number) {
    chain().insertTable({ rows, cols, withHeaderRow: true }).run();
    tablePickOpen = false;
  }
  let tablePickOpen = $state(false);
  let tableHover = $state({ c: 3, r: 3 });

  /** Change case of the selection, keeping formatting */
  function changeCase(fn: (s: string) => string) {
    const ed = editor!;
    let { from, to } = ed.state.selection;
    if (from === to) {
      const rp = ed.state.doc.resolve(from);
      const text = rp.parent.textContent;
      const off = rp.parentOffset;
      const l = /[\p{L}\p{N}]*$/u.exec(text.slice(0, off))![0].length;
      const r = /^[\p{L}\p{N}]*/u.exec(text.slice(off))![0].length;
      from -= l; to += r;
      if (from === to) return;
    }
    const segs: { s: number; e: number; text: string; marks: readonly import('@tiptap/pm/model').Mark[] }[] = [];
    ed.state.doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isText) return true;
      const s = Math.max(from, pos), e = Math.min(to, pos + node.nodeSize);
      if (s < e) segs.push({ s, e, text: node.text!.slice(s - pos, e - pos), marks: node.marks });
      return false;
    });
    const whole = segs.map((x) => x.text).join('');
    const converted = fn(whole);
    const tr = ed.state.tr;
    const sameLen = converted.length === whole.length;
    let off = 0;
    const parts = segs.map((sg) => {
      const p = sameLen ? converted.slice(off, off + sg.text.length) : fn(sg.text);
      off += sg.text.length;
      return p;
    });
    for (let i = segs.length - 1; i >= 0; i--) {
      if (parts[i] !== segs[i].text) tr.replaceWith(segs[i].s, segs[i].e, ed.schema.text(parts[i], segs[i].marks));
    }
    ed.view.dispatch(tr);
    ed.commands.focus();
  }

  // ---------------------------------------------------------------- find & replace
  function openFind(replace = false) {
    findOpen = true;
    const sel = editor!.state.doc.textBetween(editor!.state.selection.from, editor!.state.selection.to);
    if (sel && sel.length < 80 && !sel.includes('\n')) findQuery = sel;
    requestAnimationFrame(() => { (replace ? document.querySelector<HTMLInputElement>('.find-bar .rep') : findInput)?.focus(); findInput?.select(); });
    applyFind();
  }
  function applyFind() {
    editor?.commands.setFind({ query: findQuery, matchCase: fMatchCase, wholeWord: fWholeWord, regex: fRegex });
  }
  function closeFind() {
    findOpen = false;
    editor?.commands.clearFind();
    editor?.commands.focus();
  }

  // ---------------------------------------------------------------- spell check
  async function refreshInstalled() { installed = new Map(await installedLangs()); }

  async function setSpellLang(code: string, remember = true) {
    if (!spellAvailable) { toast(wt('spellWeb')); return; }
    if (!installed.size) await refreshInstalled();
    if (!installed.has(code)) {
      toast(wt('downloading', { lang: langName(code, settings.lang) }), 'info', 2500);
      try {
        await ensureLang(code);
        await refreshInstalled();
        toast(wt('downloaded', { lang: langName(code, settings.lang) }), 'ok');
      } catch (e) {
        toast(wt('dlFailed', { lang: langName(code, settings.lang), err: String(e) }), 'error', 6000);
        return;
      }
    }
    spellLang = code;
    if (remember) { settings.spellLang = code; persist(); }
    if (editor) refreshSpell(editor.view);
  }

  function toggleSpell() {
    if (!spellAvailable) { toast(wt('spellWeb')); return; }
    settings.spellCheck = !settings.spellCheck;
    persist();
    if (editor) refreshSpell(editor.view);
  }

  async function openPersonal() {
    personalList = await personalWords();
    personalOpen = true;
  }

  async function onContextMenu(e: MouseEvent) {
    if (!editor) return;
    e.preventDefault();
    const view = editor.view;
    const pos = view.posAtCoords({ left: e.clientX, top: e.clientY });
    const items: MenuItem[] = [];
    const hit = pos && settings.spellCheck ? wordAt(view, pos.pos) : null;
    if (hit) {
      const sugg = await suggest(spellLang, hit.word);
      if (sugg.length) {
        for (const s of sugg.slice(0, 7)) {
          items.push({
            label: s,
            action: () => {
              const marks = editor!.state.doc.resolve(hit.from + 1).marks();
              editor!.view.dispatch(editor!.state.tr.replaceWith(hit.from, hit.to, editor!.schema.text(s, marks)));
              editor!.commands.focus();
            },
          });
        }
      } else items.push({ label: wt('noSuggestions'), disabled: true });
      items.push('sep');
      items.push({ label: wt('ignoreAll'), action: () => { ignored.add(hit.word); refreshSpell(editor!.view); } });
      items.push({ label: wt('addWord'), icon: 'plus', action: async () => { await addToDictionary(hit.word); refreshSpell(editor!.view); } });
      items.push('sep');
    }
    items.push(
      { label: t('menu.cut'), icon: 'cut', action: () => exec('cut') },
      { label: t('menu.copy'), icon: 'copy', action: () => exec('copy') },
      { label: t('menu.paste'), icon: 'paste', action: () => exec('paste') },
    );
    if (editor.isActive('link')) items.push('sep', { label: wt('link') + ' …', icon: 'link', action: insertLink }, { label: wt('removeLink'), action: () => chain().extendMarkRange('link').unsetLink().run() });
    if (editor.isActive('table')) items.push('sep', ...tableMenu());
    ctx = { x: e.clientX, y: e.clientY, items };
  }

  function tableMenu(): MenuItem[] {
    const inT = editor?.isActive('table') ?? false;
    return [
      { label: wt('rowAbove'), disabled: !inT, action: () => chain().addRowBefore().run() },
      { label: wt('rowBelow'), disabled: !inT, action: () => chain().addRowAfter().run() },
      { label: wt('colLeft'), disabled: !inT, action: () => chain().addColumnBefore().run() },
      { label: wt('colRight'), disabled: !inT, action: () => chain().addColumnAfter().run() },
      'sep',
      { label: wt('merge'), disabled: !inT, action: () => chain().mergeCells().run() },
      { label: wt('split'), disabled: !inT, action: () => chain().splitCell().run() },
      { label: wt('headerRow'), disabled: !inT, action: () => chain().toggleHeaderRow().run() },
      'sep',
      { label: wt('delRow'), disabled: !inT, action: () => chain().deleteRow().run() },
      { label: wt('delCol'), disabled: !inT, action: () => chain().deleteColumn().run() },
      { label: wt('delTable'), disabled: !inT, action: () => chain().deleteTable().run() },
    ];
  }

  // ---------------------------------------------------------------- page setup
  function setPage(p: Partial<WordMeta['page']>) {
    meta.page = { ...meta.page, ...p };
    metaChanged();
  }
  function setMargins(mm: number) { setPage({ margins: { top: mm, right: mm, bottom: mm, left: mm } }); }
  function metaChanged() { metaDirty = true; markDirty(doc.id, true); }

  // ---------------------------------------------------------------- clipboard
  async function paste() {
    try {
      const { text, html } = await clipRead();
      if (!editor) return;
      editor.commands.focus();
      // same pipeline as Cmd+V: Word/LibreOffice/web HTML keeps its formatting
      if (html) editor.view.pasteHTML(html);
      else if (text) editor.view.pasteText(text.replace(/\r\n?/g, '\n'));
    } catch {
      toast(settings.lang === 'de' ? 'Zwischenablage nicht verfügbar – bitte Strg/⌘+V benutzen.' : 'Clipboard not available – please use Ctrl/⌘+V.');
    }
  }
  function copy(cut: boolean) {
    if (!editor) return;
    const { state, view } = editor;
    if (state.selection.empty) return;
    const { dom, text } = view.serializeForClipboard(state.selection.content());
    clipWrite(text, dom.innerHTML)
      .then(() => { if (cut) editor?.chain().focus().deleteSelection().run(); else editor?.commands.focus(); })
      .catch(() => { editor?.commands.focus(); document.execCommand(cut ? 'cut' : 'copy'); });
  }

  // ---------------------------------------------------------------- API for menus/saving
  function exec(cmd: string, arg?: unknown): boolean | void {
    if (!editor) return;
    switch (cmd) {
      case 'undo': chain().undo().run(); break;
      case 'redo': chain().redo().run(); break;
      case 'cut': copy(true); break;
      case 'copy': copy(false); break;
      case 'paste': paste(); break;
      case 'selectAll': chain().selectAll().run(); break;
      case 'find': openFind(false); break;
      case 'replace': openFind(true); break;
      case 'findNext': if (!findOpen) openFind(); else editor.commands.findNext(); break;
      case 'findPrev': if (!findOpen) openFind(); else editor.commands.findPrev(); break;
      case 'case': changeCase(({ upper: tf.upper, lower: tf.lower, sentence: tf.sentence, title: tf.title, toggle: tf.toggle } as Record<string, (s: string) => string>)[arg as string] ?? tf.upper); break;
      case 'bold': chain().toggleBold().run(); break;
      case 'italic': chain().toggleItalic().run(); break;
      case 'underline': chain().toggleUnderline().run(); break;
      case 'strike': chain().toggleStrike().run(); break;
      case 'sup': chain().toggleSuperscript().run(); break;
      case 'sub': chain().toggleSubscript().run(); break;
      case 'clear': chain().unsetAllMarks().clearNodes().run(); break;
      case 'style': setStyle(arg as string); break;
      case 'align': chain().setTextAlign(arg as string).run(); break;
      case 'bullets': chain().toggleBulletList().run(); break;
      case 'numbers': chain().toggleOrderedList().run(); break;
      case 'indent': if (editor.isActive('listItem')) chain().sinkListItem('listItem').run(); else chain().indent().run(); break;
      case 'outdent': if (editor.isActive('listItem')) chain().liftListItem('listItem').run(); else chain().outdent().run(); break;
      case 'lineHeight': chain().setLineHeight(arg as string).run(); break;
      case 'link': insertLink(); break;
      case 'image': insertImage(); break;
      case 'table': insertTable(3, 3); break;
      case 'hr': chain().setHorizontalRule().run(); break;
      case 'insertDate': chain().insertContent(new Date().toLocaleString(settings.lang === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'long', timeStyle: 'short' })).run(); break;
      case 'pageBreak': chain().setPageBreak().run(); break;
      case 'pdf': exportDoc(doc, 'pdf', 'PDF'); break;
      case 'spellToggle': toggleSpell(); break;
      case 'autocorrect': settings.autoCorrect = !settings.autoCorrect; persist(); break;
      case 'spellLang': setSpellLang(arg as string); break;
      case 'personal': openPersonal(); break;
      case 'landscape': setPage({ landscape: !!arg }); break;
      case 'pageSize': setPage({ size: arg as PageSize }); break;
      case 'margins': setMargins(arg as number); break;
      case 'pageNumbers': meta.pageNumbers = !meta.pageNumbers; metaChanged(); break;
      case 'isEmpty': return editor.isEmpty;
      case 'markSaved': savedDoc = editor.state.doc; metaDirty = false; break;
      case 'focus': editor.commands.focus(); break;
      case 'tableMenu': return void 0;
    }
  }

  async function serialize(ext: string): Promise<Uint8Array> {
    const title = doc.title.replace(/\.[^.]+$/, '');
    return exportWord({ content: editor!.getJSON(), meta: $state.snapshot(meta) as WordMeta }, ext, () => editor!.getHTML(), title);
  }

  function handleFiles(files: FileList | File[] | null | undefined): boolean {
    const imgs = Array.from(files ?? []).filter((f) => f.type.startsWith('image/'));
    if (!imgs.length) return false;
    for (const f of imgs) {
      const r = new FileReader();
      r.onload = () => addImage(String(r.result));
      r.readAsDataURL(f);
    }
    return true;
  }

  // ---------------------------------------------------------------- lifecycle
  onMount(() => {
    const ed = new Editor({
      element: host,
      extensions: wordExtensions({
        spell: { getLang: () => spellLang, isEnabled: () => spellAvailable && settings.spellCheck, onError: (e) => console.warn('spell', e) },
        autocorrect: { isEnabled: () => settings.autoCorrect, getLang: () => spellLang },
        placeholder: () => wt('placeholder'),
      }),
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
      editorProps: {
        attributes: { spellcheck: 'false', class: 'word-doc' },
        handlePaste: (_v, e) => handleFiles(e.clipboardData?.files),
        handleDrop: (_v, e) => handleFiles((e as DragEvent).dataTransfer?.files),
        handleKeyDown: (_v, e) => {
          const mod = e.metaKey || e.ctrlKey;
          const k = e.key.toLowerCase();
          if (mod && !e.shiftKey && k === 'k') { e.preventDefault(); insertLink(); return true; }
          if (mod && !e.shiftKey && k === 'f') { e.preventDefault(); openFind(false); return true; }
          if (mod && !e.shiftKey && k === 'h') { e.preventDefault(); openFind(true); return true; }
          if (e.key === 'F3') { e.preventDefault(); exec(e.shiftKey ? 'findPrev' : 'findNext'); return true; }
          return false;
        },
      },
      onTransaction: () => { tick++; },
      onUpdate: ({ editor: e }) => { markDirty(doc.id, metaDirty || !savedDoc || !e.state.doc.eq(savedDoc)); },
    });
    editor = ed;
    savedDoc = ed.state.doc;
    apis.set(doc.id, { exec, serialize, focus: () => ed.commands.focus() });

    if (doc.initial) {
      const bytes = doc.initial;
      doc.initial = null;
      loading = true;
      importWord(bytes, doc.ext)
        .then((w) => {
          meta = w.meta;
          ed.commands.setContent(w.content, { emitUpdate: false });
          // a freshly loaded document is not "modified", and loading is not undoable
          savedDoc = ed.state.doc;
          metaDirty = false;
          markDirty(doc.id, false);
          // use the language of the document for spell checking
          const lang = detectLanguage(ed.state.doc.textBetween(0, Math.min(ed.state.doc.content.size, 20000), ' '));
          if (lang && lang !== spellLang.split('-')[0] && SPELL_LANGS.some((l) => l.code === dictForLanguage(lang, spellLang))) {
            setSpellLang(dictForLanguage(lang, spellLang), false);
          } else refreshSpell(ed.view);
        })
        .catch((e) => toast(wt('openFailed', { err: String(e?.message ?? e) }), 'error', 8000))
        .finally(() => { loading = false; });
    }
    refreshInstalled();
    if (active) requestAnimationFrame(() => ed.commands.focus());

    const ro = new ResizeObserver(() => {
      const contentH = paperEl ? paperEl.scrollHeight : 0;
      pages = Math.max(1, Math.ceil((contentH - 2) / pageH));
    });
    ro.observe(paperEl);
    return () => ro.disconnect();
  });

  onDestroy(() => editor?.destroy());

  $effect(() => { if (active && editor) untrack(() => requestAnimationFrame(() => editor?.commands.focus())); });
  $effect(() => { if (findOpen) { findQuery; fMatchCase; fWholeWord; fRegex; untrack(() => applyFind()); } });

  const spellMenuLangs = $derived([...SPELL_LANGS].sort((a, b) => a[settings.lang].localeCompare(b[settings.lang], settings.lang)));
</script>

<div class="module word-module">
  <!-- ======================= toolbar row 1 -->
  <div class="toolbar wrap">
    <button class="tb-btn" title={t('menu.newWord')} onclick={() => newDoc('word')}>{@html icon('plus')}</button>
    <button class="tb-btn" title={t('menu.open')} onclick={() => openDialog('word')}>{@html icon('open')}</button>
    <button class="tb-btn" title={t('menu.save')} onclick={() => saveDoc(doc)}>{@html icon('save')}</button>
    <button class="tb-btn" title={wt('pdf')} onclick={() => exec('pdf')}>{@html icon('pdf')}</button>
    <span class="tb-sep"></span>
    <button class="tb-btn" title={t('menu.undo')} onclick={() => exec('undo')}>{@html icon('undo')}</button>
    <button class="tb-btn" title={t('menu.redo')} onclick={() => exec('redo')}>{@html icon('redo')}</button>
    <span class="tb-sep"></span>
    <select class="tb-select style-select" title={wt('styleNormal')} value={blockStyle} onchange={(e) => setStyle((e.target as HTMLSelectElement).value)}>
      <option value="p">{wt('styleNormal')}</option>
      <option value="h1">{wt('h1')}</option>
      <option value="h2">{wt('h2')}</option>
      <option value="h3">{wt('h3')}</option>
      <option value="h4">{wt('h4')}</option>
      <option value="quote">{wt('quote')}</option>
      <option value="code">{wt('code')}</option>
    </select>
    <select class="tb-select font-select" title={wt('font')} value={curFont} onchange={(e) => setFont((e.target as HTMLSelectElement).value)}>
      <option value="">{settings.lang === 'de' ? 'Standard (Calibri)' : 'Default (Calibri)'}</option>
      {#if curFont && !FONTS.includes(curFont)}<option value={curFont}>{curFont}</option>{/if}
      {#each FONTS as f}<option value={f} style="font-family:{f}">{f}</option>{/each}
    </select>
    <input class="tb-size" title={wt('size')} list="slaxx-sizes" value={curSize || '11'} onchange={(e) => setSize((e.target as HTMLInputElement).value)} onkeydown={(e) => e.key === 'Enter' && setSize((e.target as HTMLInputElement).value)} />
    <datalist id="slaxx-sizes">{#each SIZES as s}<option value={s}></option>{/each}</datalist>
    <button class="tb-btn txt" title="A+" onclick={() => growFont(1)}>A<sup>+</sup></button>
    <button class="tb-btn txt" title="A−" onclick={() => growFont(-1)}>A<sup>−</sup></button>
    <span class="tb-sep"></span>
    <button class="tb-btn" class:on={is('bold')} title="{wt('bold')} (Mod+B)" onclick={() => exec('bold')}>{@html icon('bold')}</button>
    <button class="tb-btn" class:on={is('italic')} title="{wt('italic')} (Mod+I)" onclick={() => exec('italic')}>{@html icon('italic')}</button>
    <button class="tb-btn" class:on={is('underline')} title="{wt('underline')} (Mod+U)" onclick={() => exec('underline')}>{@html icon('underline')}</button>
    <button class="tb-btn" class:on={is('strike')} title={wt('strike')} onclick={() => exec('strike')}>{@html icon('strike')}</button>
    <button class="tb-btn" class:on={is('superscript')} title={wt('sup')} onclick={() => exec('sup')}>{@html icon('sup')}</button>
    <button class="tb-btn" class:on={is('subscript')} title={wt('sub')} onclick={() => exec('sub')}>{@html icon('sub')}</button>
    <ColorPicker kind="text" current={textAttr('color')} onpick={(c) => (c ? chain().setColor(c).run() : chain().unsetColor().run())} />
    <ColorPicker kind="highlight" current={(() => { tick; return editor?.getAttributes('highlight').color ?? null; })()} onpick={(c) => (c ? chain().setHighlight({ color: c }).run() : chain().unsetHighlight().run())} />
    <button class="tb-btn" title={wt('clear')} onclick={() => exec('clear')}>{@html icon('eraser')}</button>
  </div>

  <!-- ======================= toolbar row 2 -->
  <div class="toolbar wrap second">
    <button class="tb-btn" class:on={curAlign === 'left'} title={wt('left')} onclick={() => exec('align', 'left')}>{@html icon('alignLeft')}</button>
    <button class="tb-btn" class:on={curAlign === 'center'} title={wt('center')} onclick={() => exec('align', 'center')}>{@html icon('alignCenter')}</button>
    <button class="tb-btn" class:on={curAlign === 'right'} title={wt('right')} onclick={() => exec('align', 'right')}>{@html icon('alignRight')}</button>
    <button class="tb-btn" class:on={curAlign === 'justify'} title={wt('justify')} onclick={() => exec('align', 'justify')}>{@html icon('alignJustify')}</button>
    <span class="tb-sep"></span>
    <button class="tb-btn" class:on={is('bulletList')} title={wt('bullets')} onclick={() => exec('bullets')}>{@html icon('listBullet')}</button>
    <button class="tb-btn" class:on={is('orderedList')} title={wt('numbers')} onclick={() => exec('numbers')}>{@html icon('listOrdered')}</button>
    <button class="tb-btn" title={wt('outdent')} onclick={() => exec('outdent')}>{@html icon('outdent')}</button>
    <button class="tb-btn" title={wt('indent')} onclick={() => exec('indent')}>{@html icon('indent')}</button>
    <Popover cls="tb-btn wide" title={wt('lineHeight')}>
      {#snippet button()}{@html icon('lineHeight')}<span class="caret">▾</span>{/snippet}
      {#snippet children()}
        <div class="menu-list">
          {#each LINE_HEIGHTS as lh}
            <button class="menu-item" onclick={() => exec('lineHeight', lh === '1.15' ? null : lh)}><span class="mi-label">{lh.replace('.', settings.lang === 'de' ? ',' : '.')}</span></button>
          {/each}
        </div>
      {/snippet}
    </Popover>
    <span class="tb-sep"></span>
    <button class="tb-btn" class:on={is('link')} title={wt('link')} onclick={() => exec('link')}>{@html icon('link')}</button>
    <button class="tb-btn" title={wt('image')} onclick={() => exec('image')}>{@html icon('image')}</button>
    <Popover cls="tb-btn wide" title={wt('table')} bind:open={tablePickOpen}>
      {#snippet button()}{@html icon('table')}<span class="caret">▾</span>{/snippet}
      {#snippet children()}
        <div class="table-pick">
          <div class="tp-grid" role="presentation" onmouseleave={() => (tableHover = { c: 3, r: 3 })}>
            {#each Array(8) as _, r}
              {#each Array(10) as __, c}
                <button class="tp-cell" class:on={c < tableHover.c && r < tableHover.r} aria-label="{c + 1}×{r + 1}"
                  onmouseenter={() => (tableHover = { c: c + 1, r: r + 1 })} onclick={() => insertTable(c + 1, r + 1)}></button>
              {/each}
            {/each}
          </div>
          <div class="tp-label">{wt('tableSize', { c: tableHover.c, r: tableHover.r })}</div>
          <div class="menu-sep"></div>
          <div class="menu-list flat">
            {#each tableMenu() as it}
              {#if it === 'sep'}<div class="menu-sep"></div>{:else}
                <button class="menu-item" disabled={it.disabled} class:disabled={it.disabled} onclick={() => { tablePickOpen = false; it.action?.(); }}><span class="mi-label">{it.label}</span></button>
              {/if}
            {/each}
          </div>
        </div>
      {/snippet}
    </Popover>
    <button class="tb-btn" title={wt('hr')} onclick={() => exec('hr')}>{@html icon('hr')}</button>
    <button class="tb-btn" title="{wt('pageBreak')} (Mod+Enter)" onclick={() => exec('pageBreak')}>{@html icon('pageBreak')}</button>
    <span class="tb-sep"></span>
    <button class="tb-btn" class:on={findOpen} title={wt('find')} onclick={() => (findOpen ? closeFind() : openFind())}>{@html icon('search')}</button>
    <Popover cls="tb-btn wide" title={wt('pageSetup')}>
      {#snippet button()}{@html icon('page')}<span class="caret">▾</span>{/snippet}
      {#snippet children()}
        <div class="page-setup">
          <label>{wt('paperSize')}
            <select value={meta.page.size} onchange={(e) => setPage({ size: (e.target as HTMLSelectElement).value as PageSize })}>
              <option value="A4">A4</option><option value="A5">A5</option><option value="Letter">US Letter</option><option value="Legal">US Legal</option>
            </select>
          </label>
          <div class="seg wide">
            <button class:on={!meta.page.landscape} onclick={() => setPage({ landscape: false })}>{wt('portrait')}</button>
            <button class:on={meta.page.landscape} onclick={() => setPage({ landscape: true })}>{wt('landscape')}</button>
          </div>
          <label>{wt('margins')}
            <select value={meta.page.margins.left === 13 ? 13 : meta.page.margins.left === 35 ? 35 : 25} onchange={(e) => setMargins(+(e.target as HTMLSelectElement).value)}>
              <option value={25}>{wt('mNormal')}</option><option value={13}>{wt('mNarrow')}</option><option value={35}>{wt('mWide')}</option>
            </select>
          </label>
          <label class="chk"><input type="checkbox" checked={meta.pageNumbers} onchange={() => exec('pageNumbers')} /> {wt('pageNumbers')}</label>
        </div>
      {/snippet}
    </Popover>
    <span class="grow"></span>
    <button class="tb-btn" class:on={settings.spellCheck && spellAvailable} title={wt('spellOn')} onclick={toggleSpell}>{@html icon('spell')}</button>
    <select class="tb-select lang-select" title={wt('spellLang')} value={spellLang} onchange={(e) => setSpellLang((e.target as HTMLSelectElement).value)}>
      {#each spellMenuLangs as l}
        <option value={l.code}>{l[settings.lang]}{installed.has(l.code) ? '' : ' ⤓'}</option>
      {/each}
    </select>
  </div>

  {#if findOpen}
    <div class="find-bar">
      {@html icon('search')}
      <input bind:this={findInput} type="text" placeholder={wt('find')} bind:value={findQuery}
        onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.shiftKey ? editor?.commands.findPrev() : editor?.commands.findNext(); } if (e.key === 'Escape') closeFind(); }} />
      <span class="find-count">{findQuery ? (findInfo.n ? `${findInfo.i + 1} / ${findInfo.n}` : wt('noHits')) : ''}</span>
      <button class="tb-btn" title={wt('prev')} onclick={() => editor?.commands.findPrev()}>↑</button>
      <button class="tb-btn" title={wt('next')} onclick={() => editor?.commands.findNext()}>↓</button>
      <label class="chk"><input type="checkbox" bind:checked={fMatchCase} /> {wt('matchCase')}</label>
      <label class="chk"><input type="checkbox" bind:checked={fWholeWord} /> {wt('wholeWord')}</label>
      <label class="chk"><input type="checkbox" bind:checked={fRegex} /> {wt('regex')}</label>
      <span class="tb-sep"></span>
      <input class="rep" type="text" placeholder={wt('replaceWith')} bind:value={replaceText}
        onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); editor?.commands.replaceCurrent(replaceText); } if (e.key === 'Escape') closeFind(); }} />
      <button class="btn small" onclick={() => editor?.commands.replaceCurrent(replaceText)}>{wt('replace')}</button>
      <button class="btn small" onclick={() => editor?.commands.replaceAll(replaceText)}>{wt('replaceAll')}</button>
      <span class="grow"></span>
      <button class="icon-btn tiny" title={t('dlg.close')} onclick={closeFind}>{@html icon('x')}</button>
    </div>
  {/if}

  <!-- ======================= page -->
  <div class="word-scroll" oncontextmenu={onContextMenu} role="presentation">
    <div class="paper-zoom" style="zoom:{settings.wordZoom / 100}">
      <div class="paper" bind:this={paperEl}
        style="width:{pageW}px; min-height:{pageH}px; padding:{meta.page.margins.top * MM}px {meta.page.margins.right * MM}px {meta.page.margins.bottom * MM}px {meta.page.margins.left * MM}px; --page-h:{pageH}px">
        <input class="hf header" type="text" placeholder={wt('headerPh')} bind:value={meta.header} oninput={metaChanged}
          style="top:{Math.max(6, meta.page.margins.top * MM * 0.4)}px; left:{meta.page.margins.left * MM}px; right:{meta.page.margins.right * MM}px" />
        {#each Array(Math.max(0, pages - 1)) as _, i}
          <div class="page-sep" style="top:{(i + 1) * pageH}px"><span>{wt('page')} {i + 2}</span></div>
        {/each}
        <div class="word-host" bind:this={host}></div>
        <div class="hf footer" style="left:{meta.page.margins.left * MM}px; right:{meta.page.margins.right * MM}px; bottom:{Math.max(6, meta.page.margins.bottom * MM * 0.35)}px">
          <input type="text" placeholder={wt('footerPh')} bind:value={meta.footer} oninput={metaChanged} />
          {#if meta.pageNumbers}<span class="pn">{pages} / {pages}</span>{/if}
        </div>
      </div>
    </div>
    {#if loading}<div class="word-loading"><span class="spinner"></span></div>{/if}
  </div>

  <div class="statusbar">
    <span>{wt('page')} {pages === 1 ? '1' : `1–${pages}`}</span>
    <span>{counts.words.toLocaleString()} {wt('words')}</span>
    <span>{counts.chars.toLocaleString()} {wt('chars')}</span>
    <span class="grow"></span>
    <button class="sb-btn" class:on={settings.autoCorrect} onclick={() => exec('autocorrect')} title={wt('autocorrect')}>{wt('autocorrect')} {settings.autoCorrect ? '✓' : '–'}</button>
    <button class="sb-btn" class:on={settings.spellCheck && spellAvailable} onclick={toggleSpell} title={wt('spellOn')}>ABC {settings.spellCheck && spellAvailable ? '✓' : '–'}</button>
    <span>{langName(spellLang, settings.lang)}</span>
    <span>{meta.page.size}{meta.page.landscape ? ' ⟷' : ''}</span>
    <input class="zoom-range" type="range" min="50" max="200" step="10" bind:value={settings.wordZoom} onchange={persist} title={wt('zoom')} />
    <span class="zoom-val">{settings.wordZoom} %</span>
  </div>
</div>

{#if ctx}
  <ContextMenu x={ctx.x} y={ctx.y} items={ctx.items} onclose={() => (ctx = null)} />
{/if}

<svelte:window onkeydown={(e) => { if (personalOpen && e.key === 'Escape') { e.preventDefault(); personalOpen = false; } }} />
{#if personalOpen}
  <div class="modal-back" role="presentation" onmousedown={(e) => e.target === e.currentTarget && (personalOpen = false)}>
    <div class="modal small" role="dialog" aria-modal="true">
      <div class="modal-head">{@html icon('spell')}<h2>{wt('personalTitle')}</h2><span class="grow"></span>
        <button class="icon-btn" onclick={() => (personalOpen = false)}>{@html icon('x')}</button></div>
      <div class="modal-body">
        {#if personalList.length}
          <ul class="word-list">
            {#each personalList as w}
              <li><span>{w}</span><button class="btn small danger" onclick={async () => { await removeFromDictionary(w); personalList = await personalWords(); if (editor) refreshSpell(editor.view); }}>{wt('remove')}</button></li>
            {/each}
          </ul>
        {:else}<p class="muted">{wt('personalEmpty')}</p>{/if}
      </div>
    </div>
  </div>
{/if}
