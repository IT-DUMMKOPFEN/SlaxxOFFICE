// run: node --experimental-strip-types tests/text.test.ts
import * as tf from '../src/modules/text/transform.ts';
import { decode, encode } from '../src/modules/text/encoding.ts';
let fail = 0;
const eq = (name: string, a: unknown, b: unknown) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) { fail++; console.log('FAIL', name, '\n  got ', JSON.stringify(a), '\n  want', JSON.stringify(b)); }
};
eq('upper', tf.upper('straße äöü'), 'STRASSE ÄÖÜ');
eq('lower', tf.lower('ÄÖÜ ABC'), 'äöü abc');
eq('sentence', tf.sentence('hallo WELT. wie geht es? gut!\nneue zeile'), 'Hallo welt. Wie geht es? Gut!\nNeue zeile');
eq('title', tf.title("das ist ein TEST über öl"), 'Das Ist Ein Test Über Öl');
eq('toggle', tf.toggle('Hallo Welt'), 'hALLO wELT');
eq('camel', tf.camel('hello big world'), 'helloBigWorld');
eq('snake', tf.snake('helloBigWorld'), 'hello_big_world');
eq('kebab', tf.kebab('Hello Big World'), 'hello-big-world');
eq('sortAsc', tf.lineOp('sortAsc', 'b\nÄ\na\nc10\nc9'), 'a\nÄ\nb\nc9\nc10');
eq('sortDesc', tf.lineOp('sortDesc', 'a\nc\nb'), 'c\nb\na');
eq('sortNum', tf.lineOp('sortNum', 'x 10\ny 2\nz -1\nnone'), 'z -1\ny 2\nx 10\nnone');
eq('uniq', tf.lineOp('uniq', 'a\nb\na\nc\nb'), 'a\nb\nc');
eq('removeEmpty', tf.lineOp('removeEmpty', 'a\n\n  \nb'), 'a\nb');
eq('trimTrailing', tf.lineOp('trimTrailing', 'a  \n b\t'), 'a\n b');
eq('reverse', tf.lineOp('reverse', '1\n2\n3'), '3\n2\n1');
eq('join', tf.lineOp('join', 'a\n  b\n\nc'), 'a b c');
eq('shuffle keeps lines', tf.lineOp('shuffle', '1\n2\n3\n4').split('\n').sort(), ['1', '2', '3', '4']);
eq('tabs2spaces', tf.tabsToSpaces('\tx\ta', 4), '    x   a');
eq('spaces2tabs', tf.spacesToTabs('        x  y\n   z', 4), '\t\tx  y\n   z');
eq('words', tf.countWords("Hallo Welt, it's 2026 – lda #$7f"), 6);

const enc = (s: string, e: any, eol: any = 'LF') => encode(s, e, eol).bytes;
for (const e of ['utf-8', 'utf-8-bom', 'utf-16le', 'utf-16be', 'windows-1252', 'iso-8859-15', 'macintosh', 'ibm850'] as const) {
  const s = 'Grüße € – ÄÖÜß\nZeile 2';
  const sx = e === 'ibm850' ? 'Grüße ÄÖÜß\nZeile 2' : e === 'iso-8859-15' ? 'Grüße € ÄÖÜß\nZeile 2' : s;
  const d = decode(enc(sx, e, 'CRLF'), e.startsWith('utf') ? undefined : e);
  eq('roundtrip ' + e, [d.text, d.eol], [sx, 'CRLF']);
  if (e.startsWith('utf')) eq('detect ' + e, d.encoding, e);
}
eq('detect 1252', decode(new Uint8Array([0x47, 0x72, 0xfc, 0xdf, 0x65])).encoding, 'windows-1252');
eq('detect 1252 text', decode(new Uint8Array([0x47, 0x72, 0xfc, 0xdf, 0x65])).text, 'Grüße');
eq('lost chars', encode('a☺b', 'windows-1252', 'LF').lost, 1);
eq('CR eol', decode(new TextEncoder().encode('a\rb\rc')).eol, 'CR');
console.log(fail ? `${fail} FAILED` : 'all text tests passed');
process.exit(fail ? 1 : 0);
