// SlaxxOFFICE – spell check decorations for the Word Editor (ProseMirror plugin)
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';
import { cachedCorrect, checkWords } from '../../lib/spell';

export interface SpellOptions {
  getLang: () => string;
  isEnabled: () => boolean;
  onError?: (e: unknown) => void;
}

export interface WordHit { from: number; to: number; word: string }

export const spellKey = new PluginKey<DecorationSet>('slaxxSpell');

// letters incl. combining marks, inner apostrophes and hyphens ("don't", "E-Mail")
const WORD_RE = /[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu;

function shouldSkip(word: string): boolean {
  if (word.length < 2) return true;
  if (/^[\p{Lu}\d]+$/u.test(word) && word.length <= 5) return true; // abbreviations like "USA", "PDF"
  return false;
}

/** All words in text nodes (skips code). */
export function collectWords(doc: PMNode): WordHit[] {
  const out: WordHit[] = [];
  doc.descendants((node, pos, parent) => {
    if (node.type.name === 'codeBlock') return false;
    if (!node.isText) return true;
    if (node.marks.some((m) => m.type.name === 'code' || m.type.name === 'link')) return false;
    if (parent && parent.type.name === 'codeBlock') return false;
    const text = node.text ?? '';
    for (const m of text.matchAll(WORD_RE)) {
      const word = m[0];
      if (shouldSkip(word)) continue;
      const from = pos + m.index!;
      // skip words glued to digits or URLs/e-mails
      const before = text[m.index! - 1] ?? '';
      const after = text[m.index! + word.length] ?? '';
      if (/[\d@/_]/.test(before)) continue;
      if (/[\d@/_]/.test(after)) continue;
      out.push({ from, to: from + word.length, word });
    }
    return false;
  });
  return out;
}

function build(doc: PMNode, lang: string, cursor: number): DecorationSet {
  const decos: Decoration[] = [];
  for (const h of collectWords(doc)) {
    if (cursor >= h.from && cursor <= h.to) continue; // do not mark the word that is being typed
    if (cachedCorrect(lang, h.word) === false) {
      decos.push(Decoration.inline(h.from, h.to, { class: 'spell-error' }, { word: h.word }));
    }
  }
  return DecorationSet.create(doc, decos);
}

export function wordAt(view: EditorView, pos: number): WordHit | null {
  const set = spellKey.getState(view.state);
  const found = set?.find(pos, pos) ?? [];
  const d = found[0];
  return d ? { from: d.from, to: d.to, word: (d.spec as { word: string }).word } : null;
}

export const SpellCheck = Extension.create<SpellOptions>({
  name: 'slaxxSpell',
  addOptions() {
    return { getLang: () => 'de', isEnabled: () => true };
  },
  addProseMirrorPlugins() {
    const opts = this.options;
    let timer = 0;
    let lastLang = '';
    return [
      new Plugin<DecorationSet>({
        key: spellKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, old, _oldState, newState) {
            const meta = tr.getMeta(spellKey) as 'refresh' | undefined;
            if (!opts.isEnabled()) return DecorationSet.empty;
            if (meta === 'refresh') return build(newState.doc, opts.getLang(), newState.selection.head);
            return tr.docChanged ? old.map(tr.mapping, tr.doc) : old;
          },
        },
        props: {
          decorations(state) { return spellKey.getState(state); },
        },
        view(view) {
          const run = async () => {
            if (!opts.isEnabled()) { view.dispatch(view.state.tr.setMeta(spellKey, 'refresh')); return; }
            const lang = opts.getLang();
            try {
              await checkWords(lang, collectWords(view.state.doc).map((h) => h.word));
            } catch (e) { opts.onError?.(e); }
            if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(spellKey, 'refresh').setMeta('addToHistory', false));
          };
          const schedule = (ms: number) => { clearTimeout(timer); timer = window.setTimeout(run, ms); };
          schedule(50);
          return {
            update(v, prev) {
              const lang = opts.getLang();
              if (lang !== lastLang) { lastLang = lang; schedule(10); return; }
              if (!v.state.doc.eq(prev.doc)) schedule(450);
              else if (!v.state.selection.eq(prev.selection)) {
                // cursor left a word: re-evaluate quickly (no new words to check)
                schedule(250);
              }
            },
            destroy() { clearTimeout(timer); },
          };
        },
      }),
    ];
  },
});

/** Ask all spell plugins to rebuild (after language change, add to dictionary, …) */
export function refreshSpell(view: EditorView) {
  view.dispatch(view.state.tr.setMeta(spellKey, 'refresh').setMeta('addToHistory', false));
}
