// SlaxxOFFICE – PDF export of spreadsheets (all sheets, with charts)
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { type Workbook, type Sheet, type Scalar, key, usedRange, DEFAULT_COL_W, CellError } from '../model';
import { formatValue } from '../format';
import { chartData, chartSvg, svgToPng } from '../chart';
import { loadPdfMake } from '../../word/io/pdf-export';

export async function exportCalcPdf(wb: Workbook, values: Map<Sheet, Map<string, Scalar>>, lang: 'de' | 'en', title: string): Promise<Uint8Array> {
  const pdfMake = await loadPdfMake();
  const content: Content[] = [];
  let anyWide = false;
  for (const [si, sh] of wb.sheets.entries()) {
    const used = usedRange(sh);
    if (!used && !sh.charts.length) continue;
    const value = (r: number, c: number): Scalar => {
      const cell = sh.cells.get(key(r, c));
      if (!cell) return null;
      return cell.f !== undefined ? values.get(sh)?.get(key(r, c)) ?? null : cell.v ?? null;
    };
    if (content.length) content.push({ text: '', pageBreak: 'after' } as Content);
    content.push({ text: sh.name, fontSize: 13, bold: true, color: '#1f3864', margin: [0, 0, 0, 8] } as Content);
    if (used) {
      const widths: number[] = [];
      for (let c = 0; c <= used.c2; c++) widths.push(((sh.colW[c] ?? DEFAULT_COL_W) * 0.75));
      if (widths.reduce((a, b) => a + b, 0) > 540) anyWide = true;
      const body: any[][] = [];
      for (let r = 0; r <= used.r2; r++) {
        if (sh.hidden.has(r)) continue;
        const row: any[] = [];
        for (let c = 0; c <= used.c2; c++) {
          const cell = sh.cells.get(key(r, c));
          const v = value(r, c);
          const s = cell?.s ?? {};
          const text = formatValue(v, s.fmt, lang);
          const o: any = { text, fontSize: Math.max(6, (s.size ?? 11) * 0.82) };
          o.alignment = s.align ?? (typeof v === 'number' ? 'right' : typeof v === 'boolean' || v instanceof CellError ? 'center' : 'left');
          if (s.b) o.bold = true;
          if (s.i) o.italics = true;
          if (s.u) o.decoration = 'underline'; else if (s.s) o.decoration = 'lineThrough';
          if (s.color) o.color = s.color;
          if (v instanceof CellError) o.color = '#d6334a';
          if (s.bg) o.fillColor = s.bg;
          if (!s.wrap) o.noWrap = false;
          row.push(o);
        }
        body.push(row);
      }
      content.push({
        table: { widths, body },
        layout: {
          hLineWidth: () => 0.4, vLineWidth: () => 0.4, hLineColor: () => '#d5dbe5', vLineColor: () => '#d5dbe5',
          paddingLeft: () => 3, paddingRight: () => 3, paddingTop: () => 2, paddingBottom: () => 2,
        },
        margin: [0, 0, 0, 12],
      } as Content);
    }
    for (const ch of sh.charts) {
      const w = Math.min(ch.w, 700), h = Math.round((ch.h * w) / ch.w);
      const svg = chartSvg({ ...ch }, chartData(ch, sh, value, lang), w, h, lang, 'light');
      try {
        const png = await svgToPng(svg, w, h, 2);
        content.push({ image: png, width: Math.min(500, w * 0.75), margin: [0, 4, 0, 12], unbreakable: true } as Content);
      } catch { /* skip chart */ }
    }
    void si;
  }
  if (!content.length) content.push({ text: ' ' });
  const def: TDocumentDefinitions = {
    info: { title, creator: 'SlaxxOFFICE', producer: 'SlaxxOFFICE' },
    pageSize: 'A4',
    pageOrientation: anyWide ? 'landscape' : 'portrait',
    pageMargins: [30, 36, 30, 40],
    defaultStyle: { font: 'Roboto', fontSize: 9 },
    footer: (cur: number, total: number) => ({ text: `${title} – ${cur} / ${total}`, alignment: 'center', fontSize: 8, color: '#888888', margin: [0, 12, 0, 0] }),
    content,
  };
  return new Uint8Array(await pdfMake.createPdf(def).getBuffer());
}
