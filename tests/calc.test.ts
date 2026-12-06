// run: npm test
import { newWorkbook, newSheet, key, type Workbook, type Scalar, CellError, dateToSerial } from '../src/modules/calc/model';
import { recalc, localizeFormula, canonicalFormula, shiftFormula, adjustFormula } from '../src/modules/calc/formula';
import { formatValue, parseInput } from '../src/modules/calc/format';

let fail = 0;
const eq = (name: string, a: unknown, b: unknown) => {
  const norm = (x: unknown) => (x instanceof CellError ? x.code : typeof x === 'number' ? Math.round(x * 1e9) / 1e9 : x);
  const ok = JSON.stringify(norm(a)) === JSON.stringify(norm(b));
  if (!ok) { fail++; console.log('FAIL', name, '\n  got ', JSON.stringify(norm(a)), '\n  want', JSON.stringify(norm(b))); }
};

const wb: Workbook = newWorkbook('Tabelle1');
wb.sheets.push(newSheet('Daten 2'));
const sh = wb.sheets[0];
const set = (a1: string, v: Scalar | { f: string }, s = sh) => {
  const m = /^([A-Z]+)(\d+)$/.exec(a1)!;
  const c = m[1].charCodeAt(0) - 65, r = +m[2] - 1;
  s.cells.set(key(r, c), typeof v === 'object' && v !== null && 'f' in v ? { f: v.f } : { v: v as Scalar });
};
// data A1:A5 = 1..5, B1:B5 = names
[1, 2, 3, 4, 5].forEach((n, i) => set('A' + (i + 1), n));
['Apfel', 'Birne', 'Kirsche', 'Apfel', 'Pflaume'].forEach((n, i) => set('B' + (i + 1), n));
set('A1', 1, wb.sheets[1]);
const tests: [string, string, Scalar][] = [
  ['SUM(A1:A5)', 'C1', 15],
  ['AVERAGE(A1:A5)', 'C2', 3],
  ['A1+A2*A3^2', 'C3', 1 + 2 * 9],
  ['-2^2', 'C4', 4],
  ['10/4', 'C5', 2.5],
  ['1/0', 'C6', new CellError('#DIV/0!')],
  ['IF(A5>4,"groß","klein")', 'C7', 'groß'],
  ['COUNTIF(B1:B5,"Apfel")', 'C8', 2],
  ['SUMIF(B1:B5,"Apfel",A1:A5)', 'C9', 5],
  ['VLOOKUP("Kirsche",B1:B5,1,FALSE)', 'C10', 'Kirsche'],
  ['INDEX(A1:A5,MATCH("Pflaume",B1:B5,0))', 'C11', 5],
  ['ROUND(2.345,2)', 'C12', 2.35],
  ['CONCATENATE("C",64)', 'C13', 'C64'],
  ['"Summe: "&SUM(A1:A2)', 'C14', 'Summe: 3'],
  ['UPPER(LEFT(B2,3))', 'C15', 'BIR'],
  ["'Daten 2'!A1*10", 'C16', 10],
  ['C1+C2', 'C17', 18],
  ['C18+1', 'C18', new CellError('#CYCLE!')],
  ['FOO(1)', 'C19', new CellError('#NAME?')],
  ['MAX(A1:A5)-MIN(A1:A5)', 'C20', 4],
  ['AND(A1=1,OR(A2=5,A3=3))', 'C21', true],
  ['IFERROR(1/0,"x")', 'C22', 'x'],
  ['YEAR(DATE(2026,12,6))', 'C23', 2026],
  ['SUMPRODUCT(A1:A3,A3:A5)', 'C24', 1 * 3 + 2 * 4 + 3 * 5],
  ['COUNTIF(A1:A5,">2")', 'C25', 3],
  ['MEDIAN(A1:A4)', 'C26', 2.5],
  ['TEXT(0.256,"0.0%")', 'C27', '25.6%'],
  ['SUM(A:A)', 'C28', 15],
  ['5%*200', 'C29', 10],
  ['PMT(0.05/12,12,1000)', 'C30', -85.60748178846737],
];
for (const [f, cell] of tests) set(cell, { f });
const res = recalc(wb).get(sh)!;
for (const [f, cell, want] of tests) {
  const m = /^([A-Z]+)(\d+)$/.exec(cell)!;
  eq('=' + f, res.get(key(+m[2] - 1, m[1].charCodeAt(0) - 65)), want);
}

// localisation
eq('loc de', localizeFormula('IF(SUM(A1:A3)>1.5,"a,b",VLOOKUP(B1,Sheet2!A1:B9,2,FALSE))', 'de'), 'WENN(SUMME(A1:A3)>1,5;"a,b";SVERWEIS(B1;Sheet2!A1:B9;2;FALSCH))');
eq('canon de', canonicalFormula('wenn(summe(A1:A3)>1,5;"a;b";1)', 'de'), 'IF(SUM(A1:A3)>1.5,"a;b",1)');
eq('canon en', canonicalFormula('sum(a1:b2, 3.5)', 'en'), 'SUM(A1:B2, 3.5)');
eq('shift', shiftFormula('A1+$B$2+C$3+$D4+SUM(A1:B2)', 2, 1), 'B3+$B$2+D$3+$D6+SUM(B3:C4)');
eq('shift ref err', shiftFormula('A1', -1, 0), '#REF!');
eq('insert row', adjustFormula('SUM(A1:A5)+A10', 'T', 'T', 'row', 2, 2), 'SUM(A1:A7)+A12');
eq('delete row', adjustFormula('A1+A3+A6', 'T', 'T', 'row', 2, -1), 'A1+#REF!+A5');
eq('quoted sheet', localizeFormula("'Daten 2'!A1", 'de'), "'Daten 2'!A1");

// formats
eq('fmt de', formatValue(1234.5, '#,##0.00', 'de'), '1.234,50');
eq('fmt en', formatValue(1234.5, '#,##0.00', 'en'), '1,234.50');
eq('fmt eur', formatValue(-9.5, '#,##0.00 "€"', 'de'), '-9,50 €');
eq('fmt usd', formatValue(1e6, '"$"#,##0.00', 'en'), '$1,000,000.00');
eq('fmt pct', formatValue(0.1234, '0.00%', 'de'), '12,34%');
eq('fmt date', formatValue(dateToSerial(2026, 12, 6), 'DATE', 'de'), '06.12.2026');
eq('fmt date long', formatValue(dateToSerial(2026, 12, 6), 'DATELONG', 'de'), '6. Dezember 2026');
eq('fmt time', formatValue(0.6041666666, 'hh:mm', 'de'), '14:30');
eq('fmt general', formatValue(1 / 3, undefined, 'de'), '0,3333333333');
eq('fmt sci', formatValue(12345, '0.00E+00', 'en'), '1.23E+04');
eq('fmt bool', formatValue(true, undefined, 'de'), 'WAHR');
eq('fmt neg section', formatValue(-5, '0;(0)', 'en'), '(5)');
// input parsing
eq('in de num', parseInput('1.234,5', 'de'), { v: 1234.5, fmt: '#,##0.0' });
eq('in de dec', parseInput('3,75', 'de'), { v: 3.75 });
eq('in de dot', parseInput('3.75', 'de'), { v: 3.75 });
eq('in en num', parseInput('1,234.5', 'en'), { v: 1234.5, fmt: '#,##0.0' });
eq('in pct', parseInput('15%', 'de'), { v: 0.15, fmt: '0%' });
eq('in eur', parseInput('12,50 €', 'de'), { v: 12.5, fmt: '#,##0.00 "€"' });
eq('in date', parseInput('06.12.2026', 'de'), { v: dateToSerial(2026, 12, 6), fmt: 'DATE' });
eq('in iso', parseInput('2026-12-06', 'en'), { v: dateToSerial(2026, 12, 6), fmt: 'yyyy-mm-dd' });
eq('in time', parseInput('14:30', 'de'), { v: 14.5 / 24, fmt: 'hh:mm' });
eq('in text', parseInput('Hallo 64', 'de'), { v: 'Hallo 64' });
eq('in formula', parseInput('=SUMME(A1;A2)', 'de'), { f: 'SUMME(A1;A2)' });
eq('in apostrophe', parseInput("'0815", 'de'), { v: '0815' });
eq('in bool', parseInput('wahr', 'de'), { v: true });

console.log(fail ? `${fail} FAILED` : 'all calc tests passed');
process.exit(fail ? 1 : 0);
