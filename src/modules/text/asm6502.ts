// SlaxxOFFICE – 6502/6510 assembler highlighting for the common C64 assemblers
// ACME, KickAssembler, ca65 (cc65), 64tass, DASM – plus C64 BASIC V2.
import { StreamLanguage, type StreamParser, type StringStream } from '@codemirror/language';

export type AsmDialect = 'acme' | 'kickass' | 'ca65' | '64tass' | 'dasm';

const OPCODES = new Set(
  (
    // official 6502
    'adc and asl bcc bcs beq bit bmi bne bpl brk bvc bvs clc cld cli clv cmp cpx cpy dec dex dey eor inc inx iny jmp jsr ' +
    'lda ldx ldy lsr nop ora pha php pla plp rol ror rti rts sbc sec sed sei sta stx sty tax tay tsx txa txs tya ' +
    // undocumented 6510 ("illegal") opcodes, several common spellings
    'slo rla sre rra sax lax dcp dcm isc isb ins anc anc2 alr asr arr xaa ane axs sbx ahx sha shy shx tas shs las lae lxa jam kil hlt sbc2 usbc ' +
    // 65C02 / 65816 extras that some sources use
    'bra phx phy plx ply stz trb tsb wai stp'
  ).split(' '),
);

const ACME_PSEUDO = new Set(
  ('to by byte 08 wo word 16 be16 le16 24 be24 le24 32 be32 le32 hex h fi fill skip align pet raw scr scrxor text tx ' +
    'ct convtab bin binary src source zn zone sl symbollist pseudopc realpc cpu al as rl rs addr address set if ifdef ifndef ' +
    'else for do while until macro endoffile eof warn error serious initmem xor wdc02 h').split(' '),
);

const KICK_DIRECTIVES = new Set(
  ('pc byte by word wo dword text fill fillword align import encoding var const label macro function pseudocommand return ' +
    'if else for while eval print printnow error errorif assert asserterror namespace filenamespace segment segmentdef ' +
    'segmentout file disk plugin define undef importonce cpu modify break watch zp pseudopc lohifill struct enum ' +
    'te') .split(' '),
);

const DASM_DIRECTIVES = new Set(
  ('processor org rorg rend seg seg.u include incbin incdir equ eqm set setstr mac macro endm mexit if ifconst ifnconst ' +
    'else endif eif repeat repend subroutine echo err dc dc.b dc.w dc.l ds ds.b ds.w byte word long hex dv align list trace end').split(' '),
);

const C64_REGS = new Set(['a', 'x', 'y']);

interface AsmState { afterOp: boolean; inBlockComment: boolean; lineStart: boolean }

function asmParser(dialect: AsmDialect): StreamParser<AsmState> {
  const cStyle = dialect === 'kickass' || dialect === '64tass' || dialect === 'ca65';
  return {
    name: 'asm6502-' + dialect,
    startState: () => ({ afterOp: false, inBlockComment: false, lineStart: true }),
    token(stream: StringStream, state: AsmState) {
      if (stream.sol()) { state.afterOp = false; state.lineStart = true; }
      if (state.inBlockComment) {
        if (stream.skipTo('*/')) { stream.match('*/'); state.inBlockComment = false; } else stream.skipToEnd();
        return 'comment';
      }
      if (stream.eatSpace()) { return null; }
      const atLineStart = state.lineStart;
      state.lineStart = false;

      // comments
      if (stream.peek() === ';') { stream.skipToEnd(); return 'comment'; }
      if (cStyle && stream.match('//')) { stream.skipToEnd(); return 'comment'; }
      if (cStyle && stream.match('/*')) { state.inBlockComment = true; return 'comment'; }
      if (dialect === 'dasm' && atLineStart && stream.peek() === '*' && stream.column() === 0) { stream.skipToEnd(); return 'comment'; }

      // strings / chars
      const q = stream.peek();
      if (q === '"' || q === "'") {
        stream.next();
        let esc = false;
        let ch: string | void;
        while ((ch = stream.next()) != null) {
          if (ch === q && !esc) break;
          esc = !esc && ch === '\\';
        }
        return 'string';
      }

      // numbers: $ff, 0xff, %1010, &17 (ACME octal), 123
      if (stream.match(/^\$[0-9a-f]+/i) || stream.match(/^0x[0-9a-f]+/i) || stream.match(/^%[01.#]+/) ||
          (dialect === 'acme' && stream.match(/^&[0-7]+/)) || stream.match(/^\d+(\.\d+)?/)) {
        return 'number';
      }

      // program counter
      if (stream.match(/^\*\s*=/)) return 'meta';

      // directives / pseudo ops
      if (stream.peek() === '!' && dialect === 'acme') {
        if (stream.match(/^![a-z0-9]+/i)) {
          const w = stream.current().slice(1).toLowerCase();
          return ACME_PSEUDO.has(w) ? 'keyword' : 'meta';
        }
      }
      if (stream.peek() === '.') {
        if (stream.match(/^\.[a-z_][\w]*/i)) {
          const w = stream.current().slice(1).toLowerCase();
          if (dialect === 'acme' || dialect === 'dasm') {
            // ACME/DASM: ".label" is a local label; DASM also allows ".byte" style directives
            if (dialect === 'dasm' && DASM_DIRECTIVES.has(w)) return 'keyword';
            return atLineStart ? 'labelName' : 'variableName.special';
          }
          if (dialect === 'kickass' && !KICK_DIRECTIVES.has(w)) return 'meta';
          return 'keyword';
        }
      }
      if (dialect === 'kickass' && stream.peek() === '#') {
        if (stream.match(/^#(import|importif|define|undef|if|elif|else|endif|importonce)\b/)) return 'meta';
      }
      // ACME macro call "+name"
      if (dialect === 'acme' && atLineStart && stream.match(/^\+[a-z_][\w.]*/i)) return 'macroName';
      // ACME anonymous labels "-" / "+" at line start
      if (atLineStart && stream.match(/^[-+]+(?=\s|$)/)) return 'labelName';
      // local/cheap labels with @ or _ (ca65 / 64tass) and ! (KickAss multi labels)
      if (stream.match(/^[@_!][\w]+:?/)) return atLineStart ? 'labelName' : 'variableName.special';
      // immediate
      if (stream.eat('#')) return 'operator';

      if (stream.match(/^[a-z_][\w.]*/i)) {
        const w = stream.current();
        const lw = w.toLowerCase();
        if (stream.peek() === ':') { stream.next(); return 'labelName'; }
        if (!state.afterOp && (OPCODES.has(lw) || OPCODES.has(lw.replace(/\.[bwz]$/, '')))) { state.afterOp = true; return 'keyword'; }
        if (dialect === 'dasm' && DASM_DIRECTIVES.has(lw)) return 'keyword';
        if (dialect === 'kickass' && /^(BasicUpstart2?|LoadSid|LoadBinary|LoadPicture|createFile)$/.test(w)) return 'variableName.function';
        if (state.afterOp && C64_REGS.has(lw) && stream.string.slice(0, stream.start).trimEnd().endsWith(',')) return 'atom';
        if (state.afterOp && lw === 'a' && /^\s*($|;)/.test(stream.string.slice(stream.pos))) return 'atom';
        if (atLineStart) return 'labelName';
        if (/^(lo|hi|lohi|bank|sizeof|defined|addr|int|float|abs|min|max)$/i.test(w) && stream.peek() === '(') return 'variableName.function';
        return 'variableName';
      }
      if (stream.match(/^[<>^]/)) return 'operator';
      if (stream.match(/^[-+*/=&|~!%]+/)) return 'operator';
      if (stream.match(/^[(),[\]{}]/)) return 'punctuation';
      stream.next();
      return null;
    },
    languageData: { commentTokens: { line: dialect === 'kickass' ? '//' : ';', ...(cStyle ? { block: { open: '/*', close: '*/' } } : {}) } },
  };
}

export function asmLanguage(dialect: AsmDialect) {
  return StreamLanguage.define(asmParser(dialect));
}

/** Guess the assembler from the source text. */
export function detectDialect(text: string): AsmDialect {
  const s = text.slice(0, 20000);
  if (/^\s*!(to|byte|by|word|wo|src|source|zone|zn|bin|binary|macro|cpu|pet|scr|fill|align)\b/im.test(s)) return 'acme';
  if (/BasicUpstart2?\s*\(|^\s*\.(pc|encoding|import|var|const|macro|function)\b|^\s*#import\b/im.test(s)) return 'kickass';
  if (/^\s*processor\s+6502|^\s*seg(\.u)?\s|^\s*dc\.b\b/im.test(s)) return 'dasm';
  if (/^\s*\.(segment|proc|endproc|scope|import|export|include|res|asciiz|setcpu)\b/im.test(s)) return 'ca65';
  if (/^\s*\.(cpu|text|enc|logical|here|block|bend|section|send)\b/im.test(s)) return '64tass';
  return 'acme';
}

// ---------------------------------------------------------------------------- C64 BASIC V2
const BASIC_KW = (
  'END FOR NEXT DATA INPUT# INPUT DIM READ LET GOTO RUN IF RESTORE GOSUB RETURN REM STOP ON WAIT LOAD SAVE VERIFY DEF POKE ' +
  'PRINT# PRINT CONT LIST CLR CMD SYS OPEN CLOSE GET# GET NEW TAB( TO FN SPC( THEN NOT STEP AND OR GO'
).split(' ');
const BASIC_FN = 'SGN INT ABS USR FRE POS SQR RND LOG EXP COS SIN TAN ATN PEEK LEN STR$ VAL ASC CHR$ LEFT$ RIGHT$ MID$'.split(' ');
const BASIC_ALL = [...BASIC_KW, ...BASIC_FN].sort((a, b) => b.length - a.length);

const basicParser: StreamParser<{ rem: boolean }> = {
  name: 'c64basic',
  startState: () => ({ rem: false }),
  token(stream, state) {
    if (stream.sol()) {
      state.rem = false;
      stream.eatSpace();
      if (stream.match(/^\d+/)) return 'labelName';
    }
    if (state.rem) { stream.skipToEnd(); return 'comment'; }
    if (stream.eatSpace()) return null;
    if (stream.peek() === '"') {
      stream.next();
      while (!stream.eol()) {
        if (stream.peek() === '{') { if (stream.pos > stream.start) return 'string'; stream.skipTo('}'); stream.next(); return 'string.special'; }
        if (stream.next() === '"') break;
      }
      return 'string';
    }
    if (stream.peek() === '{') { stream.skipTo('}') ? stream.next() : stream.skipToEnd(); return 'string.special'; }
    const rest = stream.string.slice(stream.pos).toUpperCase();
    if (rest.startsWith('REM')) { stream.pos += 3; state.rem = true; return 'keyword'; }
    if (rest[0] === '?') { stream.next(); return 'keyword'; }
    for (const kw of BASIC_ALL) {
      if (rest.startsWith(kw)) {
        stream.pos += kw.length;
        return BASIC_FN.includes(kw) ? 'variableName.function' : 'keyword';
      }
    }
    if (stream.match(/^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i)) return 'number';
    if (stream.match(/^[a-z][a-z0-9]*[$%]?/i)) return 'variableName';
    if (stream.match(/^[-+*/^=<>]/)) return 'operator';
    if (stream.match(/^[(),:;]/)) return 'punctuation';
    stream.next();
    return null;
  },
  languageData: { commentTokens: { line: 'REM ' } },
};

export const c64basic = StreamLanguage.define(basicParser);
