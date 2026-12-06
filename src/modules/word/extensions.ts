// SlaxxOFFICE – Word Editor: editor extensions
import { Extension, Node, mergeAttributes } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TextStyleKit } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import { TableKit } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { Placeholder, CharacterCount } from '@tiptap/extensions';
import { SpellCheck, type SpellOptions } from './spellcheck';
import { AutoCorrect, type AutoCorrectOptions } from './autocorrect';
import { FindReplace } from './find';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    pageBreak: { setPageBreak: () => ReturnType };
    paragraphFormat: {
      setLineHeight: (value: string | null) => ReturnType;
      indent: () => ReturnType;
      outdent: () => ReturnType;
    };
  }
}

/** Hard page break */
export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  parseHTML() {
    return [{ tag: 'div[data-page-break]' }, { tag: 'hr[data-page-break]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-page-break': '', class: 'page-break' })];
  },
  addCommands() {
    return {
      setPageBreak: () => ({ chain }) => chain().insertContent({ type: 'pageBreak' }).createParagraphNear().run(),
    };
  },
  addKeyboardShortcuts() {
    return { 'Mod-Enter': () => this.editor.commands.setPageBreak() };
  },
});

/** Line spacing and indentation for paragraphs and headings */
export const ParagraphFormat = Extension.create({
  name: 'paragraphFormat',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (el) => el.style.lineHeight || null,
            renderHTML: (a) => (a.lineHeight ? { style: `line-height: ${a.lineHeight}` } : {}),
          },
          indent: {
            default: 0,
            parseHTML: (el) => parseInt(el.getAttribute('data-indent') || '0', 10) || 0,
            renderHTML: (a) => (a.indent ? { 'data-indent': a.indent, style: `margin-left: ${a.indent * 1.25}cm` } : {}),
          },
        },
      },
    ];
  },
  addCommands() {
    const change = (d: number) => ({ tr, state, dispatch }: any) => {
      let changed = false;
      state.doc.nodesBetween(state.selection.from, state.selection.to, (node: any, pos: number) => {
        if (node.type.name === 'paragraph' || node.type.name === 'heading') {
          const v = Math.max(0, Math.min(8, (node.attrs.indent || 0) + d));
          if (v !== node.attrs.indent) { tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: v }); changed = true; }
        }
      });
      if (changed && dispatch) dispatch(tr);
      return changed;
    };
    return {
      setLineHeight: (value) => ({ commands }) =>
        commands.updateAttributes('paragraph', { lineHeight: value }) || commands.updateAttributes('heading', { lineHeight: value }),
      indent: () => (p) => change(1)(p),
      outdent: () => (p) => change(-1)(p),
    };
  },
});

export function wordExtensions(o: { spell: SpellOptions; autocorrect: AutoCorrectOptions; placeholder: () => string }) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
      link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
      undoRedo: { depth: 300 },
    }),
    TextStyleKit.configure({ lineHeight: false }),
    TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right', 'justify'] }),
    Highlight.configure({ multicolor: true }),
    TableKit.configure({ table: { resizable: true, allowTableNodeSelection: true } }),
    Image.configure({ inline: true, allowBase64: true, resize: { enabled: true, alwaysPreserveAspectRatio: true, minWidth: 24, minHeight: 24 } }),
    Subscript,
    Superscript,
    PageBreak,
    ParagraphFormat,
    Placeholder.configure({ placeholder: o.placeholder }),
    CharacterCount,
    SpellCheck.configure(o.spell),
    AutoCorrect.configure(o.autocorrect),
    FindReplace,
  ];
}
