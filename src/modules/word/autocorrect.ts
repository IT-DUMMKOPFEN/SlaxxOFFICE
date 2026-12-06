// SlaxxOFFICE – AutoCorrect for the Word Editor (German / English rules, Backspace undoes a correction)
import { Extension, InputRule } from '@tiptap/core';

export interface AutoCorrectOptions {
  isEnabled: () => boolean;
  /** UI/spell language: decides quote style and typo list */
  getLang: () => string;
}

const TYPOS_DE: Record<string, string> = {
  dei: 'die', dier: 'dir', nciht: 'nicht', nihct: 'nicht', ncht: 'nicht', udn: 'und', unf: 'und', isn: 'ins', ihc: 'ich',
  sien: 'sein', vileicht: 'vielleicht', vieleicht: 'vielleicht', vllt: 'vielleicht', eigendlich: 'eigentlich', wiederrum: 'wiederum',
  standart: 'Standard', seperat: 'separat', agressiv: 'aggressiv', addresse: 'Adresse', tschüß: 'tschüss', bischen: 'bisschen',
  gibts: 'gibt’s', garnicht: 'gar nicht', garkein: 'gar kein', nähmlich: 'nämlich', ziehmlich: 'ziemlich', wiederspruch: 'Widerspruch',
  wiedersprechen: 'widersprechen', entgültig: 'endgültig', rythmus: 'Rhythmus', poblem: 'Problem', porblem: 'Problem',
  weiss: 'weiß', dsa: 'das', dass: 'dass', wenns: 'wenn’s', haben: 'haben', ahben: 'haben', habe: 'habe', hbae: 'habe', mti: 'mit',
  amchen: 'machen', amcht: 'macht', shcon: 'schon', scohn: 'schon', auhc: 'auch', acuh: 'auch', abre: 'aber', aebr: 'aber',
  dsas: 'dass', wnen: 'wenn', wenn: 'wenn', oedr: 'oder', odre: 'oder', vno: 'von', fpr: 'für', fürr: 'für', zuerst: 'zuerst',
};

const TYPOS_EN: Record<string, string> = {
  teh: 'the', hte: 'the', adn: 'and', nad: 'and', taht: 'that', thsi: 'this', tihs: 'this', wiht: 'with', whit: 'with', fo: 'of',
  recieve: 'receive', recieved: 'received', beleive: 'believe', definately: 'definitely', seperate: 'separate', occured: 'occurred',
  untill: 'until', wich: 'which', becuase: 'because', beacuse: 'because', thier: 'their', freind: 'friend', alot: 'a lot',
  dont: 'don’t', doesnt: 'doesn’t', didnt: 'didn’t', isnt: 'isn’t', wasnt: 'wasn’t', cant: 'can’t', wont: 'won’t', couldnt: 'couldn’t',
  shouldnt: 'shouldn’t', wouldnt: 'wouldn’t', im: 'I’m', ive: 'I’ve', youre: 'you’re', theyre: 'they’re', thats: 'that’s',
  i: 'I', goverment: 'government', enviroment: 'environment', tommorow: 'tomorrow', tomorow: 'tomorrow', wierd: 'weird',
  accomodate: 'accommodate', acheive: 'achieve', adress: 'address', begining: 'beginning', calender: 'calendar', comming: 'coming',
  existance: 'existence', foward: 'forward', happend: 'happened', independant: 'independent', neccessary: 'necessary',
  noticable: 'noticeable', occassion: 'occasion', persue: 'pursue', posession: 'possession', prefered: 'preferred', realy: 'really',
  succesful: 'successful', truely: 'truly', yuor: 'your', yoru: 'your', waht: 'what', whta: 'what', jsut: 'just', knwo: 'know',
};

// abbreviations after which no capital letter is forced
const ABBR = /(?:^|[\s(])(?:z\.\s?B|d\.\s?h|u\.\s?a|bzw|usw|vgl|ca|evtl|ggf|inkl|zzgl|Nr|Str|Tel|Dr|Prof|Hr|Fr|etc|e\.g|i\.e|vs|Mr|Mrs|Ms|St|No|approx|\d+|[\p{L}])\.\s+$/u;

function matchCase(original: string, replacement: string): string {
  if (original[0] === original[0].toLocaleUpperCase() && original[0] !== original[0].toLocaleLowerCase()) {
    return replacement[0].toLocaleUpperCase() + replacement.slice(1);
  }
  return replacement;
}

export const AutoCorrect = Extension.create<AutoCorrectOptions>({
  name: 'slaxxAutoCorrect',
  addOptions() {
    return { isEnabled: () => true, getLang: () => 'de' };
  },
  addInputRules() {
    const o = this.options;
    const de = () => o.getLang().startsWith('de');
    const sym = (find: RegExp, repl: string) =>
      new InputRule({
        find,
        handler: ({ state, range }) => {
          if (!o.isEnabled()) return null;
          state.tr.insertText(repl, range.from, range.to);
        },
      });

    return [
      sym(/\(c\)$/i, '©'),
      sym(/\(r\)$/i, '®'),
      sym(/\(tm\)$/i, '™'),
      sym(/->$/, '→'),
      sym(/<-$/, '←'),
      sym(/=>$/, '⇒'),
      sym(/<=>$/, '⇔'),
      sym(/\.\.\.$/, '…'),
      sym(/\+-$/, '±'),
      sym(/!=$/, '≠'),
      // " - " between words becomes an en dash
      new InputRule({
        find: /(\S) - $/,
        handler: ({ state, range, match }) => {
          if (!o.isEnabled()) return null;
          state.tr.insertText(match[1] + ' – ', range.from, range.to);
        },
      }),
      new InputRule({
        find: /(?:^|\s)(1\/2|1\/4|3\/4)\s$/,
        handler: ({ state, range, match }) => {
          if (!o.isEnabled()) return null;
          const map: Record<string, string> = { '1/2': '½', '1/4': '¼', '3/4': '¾' };
          const start = range.to - match[1].length - 1;
          state.tr.insertText(map[match[1]] + ' ', start, range.to);
        },
      }),
      // smart quotes: German „…“ ‚…‘, English “…” ‘…’
      new InputRule({
        find: /(^|[\s(\[{\-–—/])"$/,
        handler: ({ state, range, match }) => {
          if (!o.isEnabled()) return null;
          state.tr.insertText(match[1] + (de() ? '„' : '“'), range.from, range.to);
        },
      }),
      new InputRule({
        find: /[^\s(\[{\-–—/]"$/,
        handler: ({ state, range }) => {
          if (!o.isEnabled()) return null;
          state.tr.insertText(de() ? '“' : '”', range.to - 1, range.to);
        },
      }),
      new InputRule({
        find: /(^|[\s(\[{\-–—/])'$/,
        handler: ({ state, range, match }) => {
          if (!o.isEnabled()) return null;
          state.tr.insertText(match[1] + (de() ? '‚' : '‘'), range.from, range.to);
        },
      }),
      new InputRule({
        find: /[^\s(\[{\-–—/]'$/,
        handler: ({ state, range }) => {
          if (!o.isEnabled()) return null;
          // apostrophe or closing single quote
          state.tr.insertText(de() ? '‘' : '’', range.to - 1, range.to);
        },
      }),
      // word rules: typo list, TWo INitial CApitals, capital letter at sentence start
      new InputRule({
        find: /(^|[\s(„“"'‚‘[{])([\p{L}][\p{L}’']*)([ .,;:!?])$/u,
        handler: ({ state, range, match }) => {
          if (!o.isEnabled()) return null;
          const word = match[2];
          const term = match[3];
          const wordFrom = range.from + match[1].length;
          let out = word;
          const typos = de() ? TYPOS_DE : TYPOS_EN;
          const lower = word.toLocaleLowerCase();
          if (typos[lower] && typos[lower] !== lower) out = typos[lower] === 'I' ? 'I' : matchCase(word, typos[lower]);
          else if (/^\p{Lu}{2}\p{Ll}{2,}$/u.test(word)) out = word[0] + word.slice(1).toLocaleLowerCase();
          // sentence start
          const $pos = state.doc.resolve(wordFrom);
          const before = $pos.parent.textBetween(0, $pos.parentOffset, undefined, '￼');
          const sentenceStart = /^\s*[„“"'‚‘(]?$/.test(before) || (/[.!?]\s+[„“"'‚‘(]?$/.test(before) && !ABBR.test(before.replace(/[„“"'‚‘(]$/, '')));
          if (sentenceStart && /^\p{Ll}/u.test(out) && !/^(e\.g|i\.e|iPhone|iPad|eBay|macOS|iOS)/.test(out)) {
            out = out[0].toLocaleUpperCase() + out.slice(1);
          }
          if (out === word) return null;
          state.tr.insertText(out + term, wordFrom, range.to);
        },
      }),
    ];
  },
});
