// SlaxxOFFICE – find & replace for the Word Editor
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';

export interface FindState { query: string; matchCase: boolean; wholeWord: boolean; regex: boolean; results: { from: number; to: number }[]; index: number }

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    findReplace: {
      setFind: (opts: Partial<Omit<FindState, 'results' | 'index'>>) => ReturnType;
      findNext: () => ReturnType;
      findPrev: () => ReturnType;
      replaceCurrent: (text: string) => ReturnType;
      replaceAll: (text: string) => ReturnType;
      clearFind: () => ReturnType;
    };
  }
}

export const findKey = new PluginKey<FindState>('slaxxFind');

function buildRegex(s: FindState): RegExp | null {
  if (!s.query) return null;
  let src = s.regex ? s.query : s.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (s.wholeWord) src = `(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`;
  try { return new RegExp(src, 'gu' + (s.matchCase ? '' : 'i')); } catch { return null; }
}

function search(doc: PMNode, s: FindState) {
  const re = buildRegex(s);
  const out: { from: number; to: number }[] = [];
  if (!re) return out;
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    // text of the block with a position map
    let text = '';
    const map: number[] = [];
    node.forEach((child, offset) => {
      const start = pos + 1 + offset;
      if (child.isText) { for (let i = 0; i < child.text!.length; i++) { map.push(start + i); } text += child.text; }
      else { map.push(start); text += '￼'; }
    });
    map.push(pos + 1 + node.content.size);
    for (const m of text.matchAll(re)) {
      if (!m[0].length) continue;
      out.push({ from: map[m.index!], to: map[m.index! + m[0].length - 1] + 1 });
      if (out.length > 5000) return false;
    }
    return false;
  });
  return out;
}

const empty: FindState = { query: '', matchCase: false, wholeWord: false, regex: false, results: [], index: -1 };

export const FindReplace = Extension.create({
  name: 'findReplace',
  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key: findKey,
        state: {
          init: () => ({ ...empty }),
          apply(tr, prev) {
            const meta = tr.getMeta(findKey) as Partial<FindState> | undefined;
            let s = prev;
            if (meta) s = { ...prev, ...meta };
            if (meta || tr.docChanged) {
              const results = search(tr.doc, s);
              let index = meta?.index ?? s.index;
              if (index >= results.length) index = results.length - 1;
              if (index < 0 && results.length) index = 0;
              s = { ...s, results, index };
            }
            return s;
          },
        },
        props: {
          decorations(state) {
            const s = findKey.getState(state)!;
            if (!s.query || !s.results.length) return DecorationSet.empty;
            return DecorationSet.create(
              state.doc,
              s.results.map((r, i) => Decoration.inline(r.from, r.to, { class: i === s.index ? 'find-hit current' : 'find-hit' })),
            );
          },
        },
      }),
    ];
  },
  addCommands() {
    const go = (dir: 1 | -1) => ({ state, tr, dispatch, view }: any) => {
      const s = findKey.getState(state)!;
      if (!s.results.length) return false;
      // first jump: nearest match after the cursor
      let index = s.index + dir;
      if (index >= s.results.length) index = 0;
      if (index < 0) index = s.results.length - 1;
      const r = s.results[index];
      if (dispatch) {
        tr.setMeta(findKey, { index }).setSelection(TextSelection.create(tr.doc, r.from, r.to)).scrollIntoView();
        dispatch(tr);
        requestAnimationFrame(() => view.dom.querySelector('.find-hit.current')?.scrollIntoView({ block: 'center' }));
      }
      return true;
    };
    return {
      setFind: (opts) => ({ tr, dispatch }) => {
        if (dispatch) dispatch(tr.setMeta(findKey, { ...opts, index: 0 }));
        return true;
      },
      findNext: () => go(1),
      findPrev: () => go(-1),
      replaceCurrent: (text) => ({ state, tr, dispatch }) => {
        const s = findKey.getState(state)!;
        const r = s.results[s.index];
        if (!r) return false;
        if (dispatch) {
          const replacement = s.regex ? state.doc.textBetween(r.from, r.to).replace(buildRegex({ ...s })!, text) : text;
          tr.insertText(replacement, r.from, r.to);
          tr.setMeta(findKey, { index: s.index });
          dispatch(tr);
        }
        return true;
      },
      replaceAll: (text) => ({ state, tr, dispatch }) => {
        const s = findKey.getState(state)!;
        if (!s.results.length) return false;
        if (dispatch) {
          const re = buildRegex(s)!;
          for (const r of [...s.results].reverse()) {
            const replacement = s.regex ? state.doc.textBetween(r.from, r.to).replace(re, text) : text;
            tr.insertText(replacement, r.from, r.to);
          }
          dispatch(tr);
        }
        return true;
      },
      clearFind: () => ({ tr, dispatch }) => {
        if (dispatch) dispatch(tr.setMeta(findKey, { query: '' }));
        return true;
      },
    };
  },
});
