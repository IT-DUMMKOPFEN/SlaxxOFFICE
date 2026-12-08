<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { EditorState, Compartment, EditorSelection, type Text, type Extension } from '@codemirror/state';
  import {
    EditorView, keymap, lineNumbers, highlightActiveLineGutter, highlightSpecialChars, drawSelection, dropCursor,
    rectangularSelection, crosshairCursor, highlightActiveLine, highlightWhitespace, highlightTrailingWhitespace,
  } from '@codemirror/view';
  import { defaultKeymap, history, historyKeymap, indentWithTab, undo, redo, selectAll, toggleComment, copyLineDown } from '@codemirror/commands';
  import {
    search, searchKeymap, openSearchPanel, closeSearchPanel, findNext, findPrevious, gotoLine, highlightSelectionMatches,
  } from '@codemirror/search';
  import { foldGutter, foldKeymap, indentOnInput, bracketMatching, syntaxHighlighting, indentUnit } from '@codemirror/language';
  import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
  import { classHighlighter } from '@lezer/highlight';

  import { apis, markDirty, type Doc } from '../../lib/docs.svelte';
  import { settings, persist, toast } from '../../lib/state.svelte';
  import { t } from '../../lib/i18n';
  import { icon } from '../../lib/icons';
  import { caseMenu, linesMenu } from '../../lib/commands';
  import { clipRead, clipWrite } from '../../lib/platform';
  import Dropdown from '../../components/Dropdown.svelte';
  import { LANGS, langById, detectLang } from './languages';
  import { decode, encode, ENCODINGS, type Encoding, type Eol } from './encoding';
  import * as tf from './transform';
  import { newDoc, openDialog, saveDoc } from '../../lib/docs.svelte';

  let { doc, active }: { doc: Doc; active: boolean } = $props();

  let host: HTMLDivElement;
  let view: EditorView;
  let saved: Text;
  let original: Uint8Array | null = null;

  let langId = $state('plain');
  let encoding = $state<Encoding>('utf-8');
  let eol = $state<Eol>(navigator.platform.startsWith('Win') ? 'CRLF' : 'LF');
  let info = $state({ line: 1, col: 1, sel: 0, words: 0, chars: 0, lines: 1 });

  const cLang = new Compartment();
  const cWrap = new Compartment();
  const cNums = new Compartment();
  const cWs = new Compartment();
  const cTab = new Compartment();
  const cPhrases = new Compartment();

  const phrasesDe = {
    Find: 'Suchen', Replace: 'Ersetzen', next: 'weiter', previous: 'zurück', all: 'alle', 'match case': 'Groß/klein',
    regexp: 'Regex', 'by word': 'ganzes Wort', replace: 'ersetzen', 'replace all': 'alle ersetzen', close: 'schließen',
    'Go to line': 'Gehe zu Zeile', go: 'los', 'current match': 'aktueller Treffer', 'on line': 'in Zeile',
    'replaced match on line $': 'Treffer in Zeile $ ersetzt', 'replaced $ matches': '$ Treffer ersetzt',
    'Folded lines': 'Eingeklappte Zeilen', 'Unfolded lines': 'Ausgeklappte Zeilen', 'Fold line': 'Zeile einklappen', 'Unfold line': 'Zeile ausklappen',
    'folded code': 'eingeklappter Code', unfold: 'ausklappen', 'Control character': 'Steuerzeichen',
  };

  const wsExt = () => (settings.showWhitespace ? [highlightWhitespace(), highlightTrailingWhitespace()] : []);
  const numsExt = () => (settings.lineNumbers ? [lineNumbers(), highlightActiveLineGutter(), foldGutter()] : []);
  const tabExt = () => [EditorState.tabSize.of(settings.tabSize), indentUnit.of(' '.repeat(settings.tabSize))];
  const phrasesExt = () => (settings.lang === 'de' ? EditorState.phrases.of(phrasesDe) : []);

  async function setLanguage(id: string) {
    langId = id;
    let ext: Extension = [];
    try { ext = await langById(id).load(); } catch (e) { console.error(e); }
    view?.dispatch({ effects: cLang.reconfigure(ext) });
  }

  let statTimer = 0;
  function updateInfo() {
    const st = view.state;
    const head = st.selection.main.head;
    const line = st.doc.lineAt(head);
    let sel = 0;
    for (const r of st.selection.ranges) sel += r.to - r.from;
    info.line = line.number;
    info.col = head - line.from + 1;
    info.sel = sel;
    info.lines = st.doc.lines;
    clearTimeout(statTimer);
    statTimer = window.setTimeout(() => {
      const text = sel ? st.selection.ranges.map((r) => st.sliceDoc(r.from, r.to)).join(' ') : st.doc.toString();
      info.words = tf.countWords(text);
      info.chars = sel || st.doc.length;
    }, 120);
  }

  /** Replace every selection (or the whole document) with fn(text). Line-wise ops use full lines. */
  function transform(fn: (s: string) => string, linewise = false) {
    const st = view.state;
    const ranges = st.selection.ranges.some((r) => !r.empty)
      ? st.selection.ranges.filter((r) => !r.empty)
      : [EditorSelection.range(0, st.doc.length)];
    const changes = ranges.map((r) => {
      let from = r.from, to = r.to;
      if (linewise) {
        from = st.doc.lineAt(from).from;
        const endLine = st.doc.lineAt(to > from && st.doc.lineAt(to).from === to ? to - 1 : to);
        to = endLine.to;
      }
      return { from, to, insert: fn(st.sliceDoc(from, to)) };
    });
    const tr = st.update({ changes, scrollIntoView: true, userEvent: 'input.transform' });
    const sel = ranges.length === 1 && !st.selection.main.empty
      ? EditorSelection.single(changes[0].from, changes[0].from + changes[0].insert.length)
      : undefined;
    view.dispatch(sel ? { ...tr, selection: sel } : tr);
    view.focus();
  }

  const caseFns: Record<string, (s: string) => string> = {
    upper: tf.upper, lower: tf.lower, sentence: tf.sentence, title: tf.title, toggle: tf.toggle,
    camel: tf.camel, snake: tf.snake, kebab: tf.kebab,
  };

  function openReplace() {
    openSearchPanel(view);
    requestAnimationFrame(() => {
      const r = host.querySelector<HTMLInputElement>('.cm-search input[name=replace]');
      r?.focus();
    });
  }

  async function paste() {
    try {
      const { text } = await clipRead();
      if (text) view.dispatch(view.state.replaceSelection(text.replace(/\r\n?/g, '\n')), { scrollIntoView: true });
    } catch {
      toast(settings.lang === 'de' ? 'Zwischenablage nicht verfügbar – bitte Strg/⌘+V benutzen.' : 'Clipboard not available – please use Ctrl/⌘+V.');
    }
    view.focus();
  }

  function copy(cut: boolean) {
    const st = view.state;
    const text = st.selection.ranges.map((r) => st.sliceDoc(r.from, r.to)).join('\n');
    if (!text) return;
    clipWrite(text).catch(() => document.execCommand(cut ? 'cut' : 'copy'));
    if (cut) view.dispatch(st.replaceSelection(''));
    view.focus();
  }

  function insertDate() {
    const now = new Date();
    const s = now.toLocaleString(settings.lang === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
    view.dispatch(view.state.replaceSelection(s));
    view.focus();
  }

  function exec(cmd: string, arg?: unknown): boolean | void {
    if (!view) return;
    switch (cmd) {
      case 'undo': undo(view); break;
      case 'redo': redo(view); break;
      case 'cut': copy(true); break;
      case 'copy': copy(false); break;
      case 'paste': paste(); break;
      case 'selectAll': selectAll(view); break;
      case 'find': openSearchPanel(view); break;
      case 'replace': openReplace(); break;
      case 'findNext': findNext(view); break;
      case 'findPrev': findPrevious(view); break;
      case 'gotoLine': gotoLine(view); break;
      case 'case': transform(caseFns[arg as string]); break;
      case 'lines': transform((s) => tf.lineOp(arg as tf.LineOp, s), true); break;
      case 'tabsToSpaces': transform((s) => tf.tabsToSpaces(s, settings.tabSize), true); break;
      case 'spacesToTabs': transform((s) => tf.spacesToTabs(s, settings.tabSize), true); break;
      case 'comment': toggleComment(view); break;
      case 'duplicate': copyLineDown(view); break;
      case 'insertDate': insertDate(); break;
      case 'isEmpty': return view.state.doc.length === 0;
      case 'markSaved': saved = view.state.doc; break;
      case 'focus': view.focus(); break;
      case 'closeSearch': closeSearchPanel(view); break;
    }
    if (cmd !== 'isEmpty' && cmd !== 'markSaved') view.focus();
  }

  async function serialize(): Promise<Uint8Array> {
    const { bytes, lost } = encode(view.state.doc.toString(), encoding, eol);
    if (lost) toast(settings.lang === 'de'
      ? `${lost} Zeichen sind in ${encoding} nicht darstellbar und wurden durch „?“ ersetzt.`
      : `${lost} characters cannot be represented in ${encoding} and were replaced by “?”.`, 'error', 6000);
    original = bytes;
    return bytes;
  }

  function reencode(enc: Encoding) {
    // an unchanged file is re-read with the new encoding, otherwise only the save encoding changes
    if (original && !doc.dirty) {
      const d = decode(original, enc);
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: d.text } });
      saved = view.state.doc;
      markDirty(doc.id, false);
    }
    encoding = enc;
  }

  onMount(() => {
    let text = '';
    if (doc.initial) {
      original = doc.initial;
      const d = decode(doc.initial);
      text = d.text;
      encoding = d.encoding;
      eol = d.eol;
      doc.initial = null;
    }
    const extensions: Extension[] = [
      cNums.of(numsExt()),
      highlightSpecialChars(),
      history(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      syntaxHighlighting(classHighlighter),
      bracketMatching(),
      closeBrackets(),
      rectangularSelection(),
      crosshairCursor(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      search({ top: true }),
      cLang.of([]),
      cWrap.of(settings.wrap ? EditorView.lineWrapping : []),
      cWs.of(wsExt()),
      cTab.of(tabExt()),
      cPhrases.of(phrasesExt()),
      keymap.of([
        { key: 'Mod-h', run: () => (openReplace(), true) },
        { key: 'Mod-g', run: gotoLine },
        { key: 'Mod-Shift-u', run: () => (transform(tf.upper), true) },
        { key: 'Mod-Shift-l', run: () => (transform(tf.lower), true) },
        { key: 'F5', run: () => (insertDate(), true) },
        { key: 'Alt-z', run: () => { settings.wrap = !settings.wrap; persist(); return true; } },
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...searchKeymap,
        ...historyKeymap,
        ...foldKeymap,
        indentWithTab,
      ]),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) markDirty(doc.id, !u.state.doc.eq(saved));
        if (u.docChanged || u.selectionSet) updateInfo();
      }),
    ];
    view = new EditorView({ parent: host, state: EditorState.create({ doc: text, extensions }) });
    saved = view.state.doc;
    setLanguage(detectLang(doc.path ?? doc.title, text));
    updateInfo();
    apis.set(doc.id, { exec, serialize, focus: () => view.focus() });
    if (active) requestAnimationFrame(() => view.focus());
  });

  onDestroy(() => view?.destroy());

  // react to global view settings
  $effect(() => { const w = settings.wrap; view?.dispatch({ effects: cWrap.reconfigure(w ? EditorView.lineWrapping : []) }); });
  $effect(() => { settings.lineNumbers; view?.dispatch({ effects: cNums.reconfigure(numsExt()) }); });
  $effect(() => { settings.showWhitespace; view?.dispatch({ effects: cWs.reconfigure(wsExt()) }); });
  $effect(() => { settings.tabSize; view?.dispatch({ effects: cTab.reconfigure(tabExt()) }); });
  $effect(() => { settings.lang; view?.dispatch({ effects: cPhrases.reconfigure(phrasesExt()) }); });
  $effect(() => { if (active && view) requestAnimationFrame(() => { view.requestMeasure(); view.focus(); }); });

  const groups = [
    ['other', 'Text'], ['c64', 'C64 / Retro'], ['web', 'Web'], ['code', 'Code'], ['script', 'Scripts'], ['data', 'Daten / Data'],
  ] as const;
</script>

<div class="module text-module" style="--te-font: {settings.fontSize}px">
  <div class="toolbar">
    <button class="tb-btn" title={t('menu.newText')} onclick={() => newDoc('text')}>{@html icon('plus')}</button>
    <button class="tb-btn" title={t('menu.open')} onclick={() => openDialog('text')}>{@html icon('open')}</button>
    <button class="tb-btn" title={t('menu.save')} onclick={() => saveDoc(doc)}>{@html icon('save')}</button>
    <span class="tb-sep"></span>
    <button class="tb-btn" title={t('menu.undo')} onclick={() => exec('undo')}>{@html icon('undo')}</button>
    <button class="tb-btn" title={t('menu.redo')} onclick={() => exec('redo')}>{@html icon('redo')}</button>
    <span class="tb-sep"></span>
    <button class="tb-btn" title={t('menu.find')} onclick={() => exec('find')}>{@html icon('search')}</button>
    <button class="tb-btn" title={t('menu.replace')} onclick={() => exec('replace')}>{@html icon('replace')}</button>
    <button class="tb-btn" title={t('menu.gotoLine')} onclick={() => exec('gotoLine')}>{@html icon('goto')}</button>
    <span class="tb-sep"></span>
    <button class="tb-btn txt" title={t('menu.upper')} onclick={() => exec('case', 'upper')}>AB</button>
    <button class="tb-btn txt" title={t('menu.lower')} onclick={() => exec('case', 'lower')}>ab</button>
    <button class="tb-btn txt" title={t('menu.title')} onclick={() => exec('case', 'title')}>Ab</button>
    <Dropdown items={caseMenu} cls="tb-btn wide" title={t('menu.case')}>
      {#snippet button()}{@html icon('case')}<span class="caret">▾</span>{/snippet}
    </Dropdown>
    <Dropdown items={linesMenu} cls="tb-btn wide" title={t('menu.lines')}>
      {#snippet button()}{@html icon('sort')}<span class="caret">▾</span>{/snippet}
    </Dropdown>
    <button class="tb-btn" title={t('menu.comment')} onclick={() => exec('comment')}>{@html icon('comment')}</button>
    <span class="tb-sep"></span>
    <button class="tb-btn" class:on={settings.wrap} title={t('menu.wrap')} onclick={() => { settings.wrap = !settings.wrap; persist(); }}>{@html icon('wrap')}</button>
    <button class="tb-btn" class:on={settings.lineNumbers} title={t('menu.lineNumbers')} onclick={() => { settings.lineNumbers = !settings.lineNumbers; persist(); }}>{@html icon('lines')}</button>
    <button class="tb-btn" class:on={settings.showWhitespace} title={t('menu.whitespace')} onclick={() => { settings.showWhitespace = !settings.showWhitespace; persist(); }}>{@html icon('whitespace')}</button>
    <span class="grow"></span>
    <label class="tb-lang" title="Syntax">
      <select value={langId} onchange={(e) => setLanguage((e.target as HTMLSelectElement).value)}>
        {#each groups as [g, label]}
          <optgroup {label}>
            {#each LANGS.filter((l) => l.group === g) as l}
              <option value={l.id}>{l.id === 'plain' ? t('status.plain') : l.name}</option>
            {/each}
          </optgroup>
        {/each}
      </select>
    </label>
  </div>

  <div class="te-host" bind:this={host}></div>

  <div class="statusbar">
    <span>{t('status.line')} {info.line}, {t('status.col')} {info.col}</span>
    {#if info.sel}<span class="accent">{info.sel} {t('status.sel')}</span>{/if}
    <span>{info.words.toLocaleString()} {t('status.words')}</span>
    <span>{info.chars.toLocaleString()} {t('status.chars')}</span>
    <span>{info.lines.toLocaleString()} {t('status.lines')}</span>
    <span class="grow"></span>
    <select class="sb-select" title="Tab" value={settings.tabSize} onchange={(e) => { settings.tabSize = +(e.target as HTMLSelectElement).value; persist(); }}>
      {#each [2, 3, 4, 8] as n}<option value={n}>{t('status.spaces')}: {n}</option>{/each}
    </select>
    <select class="sb-select" title="Encoding" value={encoding} onchange={(e) => reencode((e.target as HTMLSelectElement).value as Encoding)}>
      {#each ENCODINGS as en}<option value={en.id}>{en.name}</option>{/each}
    </select>
    <select class="sb-select" title="EOL" value={eol} onchange={(e) => { eol = (e.target as HTMLSelectElement).value as Eol; markDirty(doc.id, true); }}>
      <option value="LF">LF (macOS/Linux)</option>
      <option value="CRLF">CRLF (Windows)</option>
      <option value="CR">CR (C64/Classic Mac)</option>
    </select>
    <span>{Math.round((settings.fontSize / 14) * 100)} %</span>
  </div>
</div>
