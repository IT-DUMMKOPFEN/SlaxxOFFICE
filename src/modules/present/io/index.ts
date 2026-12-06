// SlaxxOFFICE – Presenter file formats
import type { Presentation } from '../model';

export async function importPresentation(bytes: Uint8Array, ext: string): Promise<Presentation> {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!isZip) throw new Error(ext === 'ppt' ? 'Altes PowerPoint-Format (.ppt) wird nicht unterstützt' : 'Keine gültige Präsentation / not a valid presentation');
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 120));
  if (head.includes('opendocument.presentation') || ext === 'odp') return (await import('./odp')).importOdp(bytes);
  return (await import('./pptx-import')).importPptx(bytes);
}

export async function exportPresentation(p: Presentation, ext: string, title: string): Promise<Uint8Array> {
  if (ext === 'odp') return (await import('./odp')).exportOdp(p);
  if (ext === 'pdf') return (await import('./pdf')).exportPresentationPdf(p, title);
  return (await import('./pptx-export')).exportPptx(p, title);
}
