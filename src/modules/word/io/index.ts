// SlaxxOFFICE – Word Editor file formats
import { type WordDoc, nodeText, type JSONContent, defaultMeta } from './model';

export const WORD_SAVE_EXT = ['docx', 'odt', 'html', 'txt'];

export async function importWord(bytes: Uint8Array, ext: string): Promise<WordDoc> {
  // detect by content (zip) when the extension lies
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (isZip) {
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, 120));
    if (head.includes('mimetypeapplication/vnd.oasis.opendocument')) return (await import('./odt-import')).importOdt(bytes);
    if (ext === 'odt') return (await import('./odt-import')).importOdt(bytes);
    return (await import('./docx-import')).importDocx(bytes);
  }
  throw new Error(ext === 'doc' ? 'Altes Word-Format (.doc) wird nicht unterstützt' : 'Keine gültige Office-Datei / not a valid office file');
}

export async function exportWord(doc: WordDoc, ext: string, html: () => string, title: string): Promise<Uint8Array> {
  switch (ext) {
    case 'odt': return (await import('./odt-export')).exportOdt(doc);
    case 'pdf': return (await import('./pdf-export')).exportPdf(doc, title);
    case 'html': {
      const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      const page = `<!doctype html>\n<html><head><meta charset="utf-8"><title>${esc(title)}</title>\n<style>body{font-family:Calibri,Carlito,Arial,sans-serif;max-width:46em;margin:2em auto;line-height:1.5;padding:0 1em}table{border-collapse:collapse}td,th{border:1px solid #999;padding:4px 8px}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:1em;color:#555}div.page-break{page-break-after:always}img{max-width:100%}</style>\n</head><body>\n${html()}\n</body></html>\n`;
      return new TextEncoder().encode(page);
    }
    case 'txt': return new TextEncoder().encode(toPlainText(doc.content));
    default: return (await import('./docx-export')).exportDocx(doc);
  }
}

export function toPlainText(doc: JSONContent): string {
  const lines: string[] = [];
  const walk = (n: JSONContent, prefix = '') => {
    switch (n.type) {
      case 'paragraph': case 'heading': lines.push(prefix + nodeText(n)); break;
      case 'codeBlock': lines.push(...nodeText(n).split('\n')); break;
      case 'bulletList': case 'orderedList':
        (n.content ?? []).forEach((it, i) => {
          const mark = n.type === 'bulletList' ? '• ' : `${((n.attrs?.start as number) ?? 1) + i}. `;
          (it.content ?? []).forEach((c, j) => walk(c, prefix + (j === 0 ? mark : '   ')));
        });
        break;
      case 'table': for (const r of n.content ?? []) lines.push((r.content ?? []).map((c) => nodeText(c).replace(/\n/g, ' ')).join('\t')); break;
      case 'horizontalRule': lines.push('—'.repeat(20)); break;
      case 'pageBreak': lines.push('\f'); break;
      default: for (const c of n.content ?? []) walk(c, prefix);
    }
  };
  walk(doc);
  return lines.join('\n') + '\n';
}

export { defaultMeta };
