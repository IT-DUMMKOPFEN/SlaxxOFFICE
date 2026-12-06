// SlaxxOFFICE – Kalkulator file formats
import type { Workbook, Sheet, Scalar } from '../model';

export async function importCalc(bytes: Uint8Array, ext: string, lang: 'de' | 'en'): Promise<Workbook> {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (ext === 'csv' || ext === 'tsv' || ext === 'txt' || !isZip) {
    if (ext === 'xls') throw new Error(lang === 'de' ? 'Altes Excel-Format (.xls) wird nicht unterstützt' : 'Old Excel format (.xls) is not supported');
    return (await import('./csv')).importCsv(bytes, ext, lang);
  }
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 120));
  if (head.includes('opendocument.spreadsheet') || ext === 'ods') return (await import('./ods')).importOds(bytes, lang);
  return (await import('./xlsx')).importXlsx(bytes, lang);
}

export async function exportCalc(wb: Workbook, values: Map<Sheet, Map<string, Scalar>>, ext: string, lang: 'de' | 'en', title: string): Promise<Uint8Array> {
  switch (ext) {
    case 'csv': case 'tsv': return (await import('./csv')).exportCsv(wb, values, lang, ext === 'tsv' ? '\t' : undefined);
    case 'ods': return (await import('./ods')).exportOds(wb, values, lang);
    case 'pdf': return (await import('./pdf')).exportCalcPdf(wb, values, lang, title);
    default: return (await import('./xlsx')).exportXlsx(wb, values, lang);
  }
}
