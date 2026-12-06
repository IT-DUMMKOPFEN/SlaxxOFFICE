// SlaxxOFFICE – Kalkulator: charts as SVG (also used for PDF/PNG export)
import { type Chart, type Sheet, type Scalar, parseA1Range, key } from './model';
import { formatValue } from './format';

export const CHART_COLORS = ['#3b8cff', '#3ad29f', '#ffb547', '#ff5d6c', '#b46bff', '#4fd1c5', '#f78fb3', '#8aa3c8', '#1f63c9', '#c98100'];

export interface ChartData { categories: string[]; series: { name: string; values: number[] }[] }

export function chartData(ch: Chart, sheet: Sheet, value: (r: number, c: number) => Scalar, lang: 'de' | 'en'): ChartData {
  const rect = parseA1Range(ch.range);
  if (!rect) return { categories: [], series: [] };
  const cell = (r: number, c: number) => value(r, c);
  const disp = (r: number, c: number) => formatValue(cell(r, c), sheet.cells.get(key(r, c))?.s?.fmt, lang);
  const rows = rect.r2 - rect.r1 + 1, cols = rect.c2 - rect.c1 + 1;
  // matrix oriented so that series are columns
  const get = (i: number, j: number) => (ch.byRow ? { r: rect.r1 + j, c: rect.c1 + i } : { r: rect.r1 + i, c: rect.c1 + j });
  const ni = ch.byRow ? cols : rows, nj = ch.byRow ? rows : cols;
  const isText = (i: number, j: number) => { const p = get(i, j); const v = cell(p.r, p.c); return typeof v === 'string' || v === null; };
  // first row = series names if it contains text, first column = categories if it contains text
  const headerRow = ni > 1 && Array.from({ length: nj }, (_, j) => j).some((j) => { const p = get(0, j); return typeof cell(p.r, p.c) === 'string'; });
  const labelCol = nj > 1 && Array.from({ length: ni - (headerRow ? 1 : 0) }, (_, i) => i + (headerRow ? 1 : 0)).every((i) => isText(i, 0) || typeof cell(get(i, 0).r, get(i, 0).c) === 'number' && false);
  const i0 = headerRow ? 1 : 0, j0 = labelCol ? 1 : 0;
  const categories: string[] = [];
  for (let i = i0; i < ni; i++) categories.push(labelCol ? (() => { const p = get(i, 0); return disp(p.r, p.c); })() : String(i - i0 + 1));
  const series: ChartData['series'] = [];
  for (let j = j0; j < nj; j++) {
    const hp = get(0, j);
    const name = headerRow ? disp(hp.r, hp.c) : `${lang === 'de' ? 'Reihe' : 'Series'} ${j - j0 + 1}`;
    const values: number[] = [];
    for (let i = i0; i < ni; i++) { const p = get(i, j); const v = cell(p.r, p.c); values.push(typeof v === 'number' ? v : 0); }
    series.push({ name, values });
  }
  return { categories, series };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function niceScale(min: number, max: number, ticks = 5) {
  if (min === max) { max = min + 1; }
  const range = max - min;
  const step0 = range / ticks;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  return { lo: Math.floor(min / step) * step, hi: Math.ceil(max / step) * step, step };
}

function shortNum(v: number, lang: 'de' | 'en'): string {
  const a = Math.abs(v);
  const f = (x: number, s: string) => (Math.round(x * 10) / 10).toString().replace('.', lang === 'de' ? ',' : '.') + s;
  if (a >= 1e9) return f(v / 1e9, lang === 'de' ? ' Mrd' : 'B');
  if (a >= 1e6) return f(v / 1e6, lang === 'de' ? ' Mio' : 'M');
  if (a >= 1e4) return f(v / 1e3, lang === 'de' ? ' Tsd' : 'k');
  return formatValue(Math.round(v * 1000) / 1000, undefined, lang);
}

/** Complete SVG document for a chart */
export function chartSvg(ch: Chart, data: ChartData, w: number, h: number, lang: 'de' | 'en', theme: 'light' | 'dark' = 'light'): string {
  const fg = theme === 'dark' ? '#e8f0fc' : '#1a2233';
  const muted = theme === 'dark' ? '#9db2d6' : '#6b7a90';
  const grid = theme === 'dark' ? '#29497d' : '#e3e8f0';
  const bg = theme === 'dark' ? '#0d1b34' : '#ffffff';
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Inter, Segoe UI, Helvetica, Arial, sans-serif"><rect width="${w}" height="${h}" rx="6" fill="${bg}"/>`;
  const titleH = ch.title ? 30 : 10;
  if (ch.title) out += `<text x="${w / 2}" y="21" text-anchor="middle" font-size="14" font-weight="700" fill="${fg}">${esc(ch.title)}</text>`;
  const { categories, series } = data;
  if (!series.length) return out + `<text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="${muted}" font-size="12">–</text></svg>`;

  const legendH = series.length > 1 || ch.type === 'pie' ? 24 : 0;
  // legend
  if (legendH) {
    const items = ch.type === 'pie' ? categories.map((c, i) => ({ name: c, color: CHART_COLORS[i % CHART_COLORS.length] })) : series.map((s, i) => ({ name: s.name, color: CHART_COLORS[i % CHART_COLORS.length] }));
    let x = 10;
    const y = h - 9;
    for (const it of items.slice(0, 12)) {
      const label = it.name.length > 18 ? it.name.slice(0, 17) + '…' : it.name;
      out += `<rect x="${x}" y="${y - 9}" width="10" height="10" rx="2" fill="${it.color}"/><text x="${x + 14}" y="${y}" font-size="11" fill="${muted}">${esc(label)}</text>`;
      x += 24 + label.length * 6.2;
      if (x > w - 40) break;
    }
  }

  if (ch.type === 'pie') {
    const vals = series[0].values.map((v) => Math.max(0, v));
    const total = vals.reduce((a, b) => a + b, 0) || 1;
    const cx = w / 2, cy = titleH + (h - titleH - legendH) / 2;
    const r = Math.max(10, Math.min(w, h - titleH - legendH) / 2 - 12);
    let a0 = -Math.PI / 2;
    vals.forEach((v, i) => {
      const a1 = a0 + (v / total) * Math.PI * 2;
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const p = (a: number) => `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
      const color = CHART_COLORS[i % CHART_COLORS.length];
      if (v / total > 0.9999) out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`;
      else if (v > 0) out += `<path d="M${cx},${cy} L${p(a0)} A${r},${r} 0 ${large} 1 ${p(a1)} Z" fill="${color}" stroke="${bg}" stroke-width="1.5"/>`;
      const mid = (a0 + a1) / 2;
      if (v / total > 0.05) out += `<text x="${cx + r * 0.62 * Math.cos(mid)}" y="${cy + r * 0.62 * Math.sin(mid) + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${Math.round((v / total) * 100)}%</text>`;
      a0 = a1;
    });
    return out + '</svg>';
  }

  const all = series.flatMap((s) => s.values);
  const sc = niceScale(Math.min(0, ...all), Math.max(0, ...all));
  const horizontal = ch.type === 'bar';
  const left = horizontal ? Math.min(120, 12 + Math.max(...categories.map((c) => c.length)) * 6.5) : 14 + Math.max(...[sc.lo, sc.hi].map((v) => shortNum(v, lang).length)) * 6.5;
  const right = 14, top = titleH + 6, bottom = legendH + (horizontal ? 22 : 26);
  const pw = Math.max(10, w - left - right), ph = Math.max(10, h - top - bottom);
  const n = categories.length;
  const valPos = (v: number) => (horizontal ? left + ((v - sc.lo) / (sc.hi - sc.lo)) * pw : top + ph - ((v - sc.lo) / (sc.hi - sc.lo)) * ph);
  // grid + value axis labels
  for (let v = sc.lo; v <= sc.hi + sc.step / 2; v += sc.step) {
    const p = valPos(v);
    if (horizontal) out += `<line x1="${p}" y1="${top}" x2="${p}" y2="${top + ph}" stroke="${grid}"/><text x="${p}" y="${top + ph + 15}" text-anchor="middle" font-size="10" fill="${muted}">${shortNum(v, lang)}</text>`;
    else out += `<line x1="${left}" y1="${p}" x2="${left + pw}" y2="${p}" stroke="${grid}"/><text x="${left - 6}" y="${p + 3.5}" text-anchor="end" font-size="10" fill="${muted}">${shortNum(v, lang)}</text>`;
  }
  const band = (horizontal ? ph : pw) / Math.max(1, n);
  const catPos = (i: number) => (horizontal ? top + band * i : left + band * i);
  // category labels
  const every = Math.max(1, Math.ceil(n / Math.max(1, (horizontal ? ph : pw) / 46)));
  categories.forEach((c, i) => {
    if (i % every) return;
    const label = c.length > 14 ? c.slice(0, 13) + '…' : c;
    if (horizontal) out += `<text x="${left - 6}" y="${catPos(i) + band / 2 + 4}" text-anchor="end" font-size="10" fill="${muted}">${esc(label)}</text>`;
    else out += `<text x="${catPos(i) + band / 2}" y="${top + ph + 15}" text-anchor="middle" font-size="10" fill="${muted}">${esc(label)}</text>`;
  });
  const zero = valPos(0);
  if (ch.type === 'column' || ch.type === 'bar') {
    const gw = band * 0.72 / series.length;
    series.forEach((s, si) => {
      const color = CHART_COLORS[si % CHART_COLORS.length];
      s.values.forEach((v, i) => {
        const p = valPos(v);
        const off = catPos(i) + band * 0.14 + si * gw;
        if (horizontal) out += `<rect x="${Math.min(p, zero)}" y="${off}" width="${Math.abs(p - zero)}" height="${Math.max(1, gw - 2)}" rx="2" fill="${color}"/>`;
        else out += `<rect x="${off}" y="${Math.min(p, zero)}" width="${Math.max(1, gw - 2)}" height="${Math.abs(p - zero)}" rx="2" fill="${color}"/>`;
      });
    });
  } else {
    series.forEach((s, si) => {
      const color = CHART_COLORS[si % CHART_COLORS.length];
      const pts = s.values.map((v, i) => `${catPos(i) + band / 2},${valPos(v)}`);
      if (ch.type === 'area') out += `<polygon points="${catPos(0) + band / 2},${zero} ${pts.join(' ')} ${catPos(n - 1) + band / 2},${zero}" fill="${color}" fill-opacity="0.25"/>`;
      out += `<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round"/>`;
      if (n <= 40) for (const p of pts) { const [x, y] = p.split(','); out += `<circle cx="${x}" cy="${y}" r="3" fill="${bg}" stroke="${color}" stroke-width="2"/>`; }
    });
  }
  // axis line
  out += horizontal ? `<line x1="${zero}" y1="${top}" x2="${zero}" y2="${top + ph}" stroke="${muted}"/>` : `<line x1="${left}" y1="${zero}" x2="${left + pw}" y2="${zero}" stroke="${muted}"/>`;
  return out + '</svg>';
}

/** Render an SVG string to a PNG data URL */
export async function svgToPng(svg: string, w: number, h: number, scale = 2): Promise<string> {
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const c = document.createElement('canvas');
  c.width = w * scale; c.height = h * scale;
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  g.drawImage(img, 0, 0, w, h);
  return c.toDataURL('image/png');
}
