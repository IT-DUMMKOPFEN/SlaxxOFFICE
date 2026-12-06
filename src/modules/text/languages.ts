// SlaxxOFFICE – syntax highlighting languages for the Text Editor (loaded on demand)
import { StreamLanguage, LanguageSupport, type Language } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { asmLanguage, c64basic, detectDialect, type AsmDialect } from './asm6502';

export interface LangDef {
  id: string;
  name: string;
  group: 'c64' | 'web' | 'code' | 'data' | 'script' | 'other';
  ext: string[];
  load: () => Promise<Extension>;
}

const legacy = async (p: Promise<Record<string, unknown>>, key: string) =>
  StreamLanguage.define((await p)[key] as Parameters<typeof StreamLanguage.define>[0]);

const asm = (d: AsmDialect) => async () => asmLanguage(d);

export const LANGS: LangDef[] = [
  { id: 'plain', name: 'Text', group: 'other', ext: ['txt', 'log', 'text', ''], load: async () => [] },

  // C64 / retro
  { id: 'acme', name: 'ACME Assembler (6502)', group: 'c64', ext: ['a', 'asm', 'a65', 's65'], load: asm('acme') },
  { id: 'kickass', name: 'KickAssembler (6502)', group: 'c64', ext: ['kick', 'ka'], load: asm('kickass') },
  { id: 'ca65', name: 'ca65 / cc65 (6502)', group: 'c64', ext: ['ca65', 's'], load: asm('ca65') },
  { id: '64tass', name: '64tass (6502)', group: 'c64', ext: ['tass'], load: asm('64tass') },
  { id: 'dasm', name: 'DASM (6502)', group: 'c64', ext: ['dasm'], load: asm('dasm') },
  { id: 'c64basic', name: 'C64 BASIC V2', group: 'c64', ext: ['bas', 'bas64'], load: async () => c64basic },
  { id: 'z80', name: 'Z80 Assembler', group: 'c64', ext: ['z80'], load: () => legacy(import('@codemirror/legacy-modes/mode/z80'), 'z80') },
  { id: 'gas', name: 'GNU Assembler (x86)', group: 'code', ext: ['gas'], load: () => legacy(import('@codemirror/legacy-modes/mode/gas'), 'gas') },
  { id: 'gasarm', name: 'GNU Assembler (ARM)', group: 'code', ext: [], load: () => legacy(import('@codemirror/legacy-modes/mode/gas'), 'gasArm') },

  // web
  { id: 'html', name: 'HTML', group: 'web', ext: ['html', 'htm', 'xhtml', 'svelte', 'vue'], load: async () => (await import('@codemirror/lang-html')).html() },
  { id: 'css', name: 'CSS', group: 'web', ext: ['css'], load: async () => (await import('@codemirror/lang-css')).css() },
  { id: 'scss', name: 'SCSS / Less', group: 'web', ext: ['scss', 'less'], load: () => legacy(import('@codemirror/legacy-modes/mode/css'), 'sCSS') },
  { id: 'sass', name: 'Sass', group: 'web', ext: ['sass'], load: () => legacy(import('@codemirror/legacy-modes/mode/sass'), 'sass') },
  { id: 'javascript', name: 'JavaScript', group: 'web', ext: ['js', 'mjs', 'cjs', 'jsx'], load: async () => (await import('@codemirror/lang-javascript')).javascript({ jsx: true }) },
  { id: 'typescript', name: 'TypeScript', group: 'web', ext: ['ts', 'tsx', 'mts', 'cts'], load: async () => (await import('@codemirror/lang-javascript')).javascript({ typescript: true, jsx: true }) },
  { id: 'php', name: 'PHP', group: 'web', ext: ['php', 'phtml'], load: async () => (await import('@codemirror/lang-php')).php() },

  // programming
  { id: 'python', name: 'Python', group: 'code', ext: ['py', 'pyw', 'pyi'], load: async () => (await import('@codemirror/lang-python')).python() },
  { id: 'c', name: 'C', group: 'code', ext: ['c', 'h'], load: async () => (await import('@codemirror/lang-cpp')).cpp() },
  { id: 'cpp', name: 'C++', group: 'code', ext: ['cpp', 'cc', 'cxx', 'hpp', 'hh', 'hxx', 'ino'], load: async () => (await import('@codemirror/lang-cpp')).cpp() },
  { id: 'csharp', name: 'C#', group: 'code', ext: ['cs'], load: () => legacy(import('@codemirror/legacy-modes/mode/clike'), 'csharp') },
  { id: 'java', name: 'Java', group: 'code', ext: ['java'], load: async () => (await import('@codemirror/lang-java')).java() },
  { id: 'kotlin', name: 'Kotlin', group: 'code', ext: ['kt', 'kts'], load: () => legacy(import('@codemirror/legacy-modes/mode/clike'), 'kotlin') },
  { id: 'scala', name: 'Scala', group: 'code', ext: ['scala', 'sc'], load: () => legacy(import('@codemirror/legacy-modes/mode/clike'), 'scala') },
  { id: 'dart', name: 'Dart', group: 'code', ext: ['dart'], load: () => legacy(import('@codemirror/legacy-modes/mode/clike'), 'dart') },
  { id: 'objc', name: 'Objective-C', group: 'code', ext: ['m', 'mm'], load: () => legacy(import('@codemirror/legacy-modes/mode/clike'), 'objectiveC') },
  { id: 'swift', name: 'Swift', group: 'code', ext: ['swift'], load: () => legacy(import('@codemirror/legacy-modes/mode/swift'), 'swift') },
  { id: 'rust', name: 'Rust', group: 'code', ext: ['rs'], load: async () => (await import('@codemirror/lang-rust')).rust() },
  { id: 'go', name: 'Go', group: 'code', ext: ['go'], load: async () => (await import('@codemirror/lang-go')).go() },
  { id: 'pascal', name: 'Pascal / Delphi', group: 'code', ext: ['pas', 'pp', 'dpr', 'lpr'], load: () => legacy(import('@codemirror/legacy-modes/mode/pascal'), 'pascal') },
  { id: 'vb', name: 'Visual Basic', group: 'code', ext: ['vb', 'bas6', 'frm', 'cls'], load: () => legacy(import('@codemirror/legacy-modes/mode/vb'), 'vb') },
  { id: 'vbscript', name: 'VBScript / VBA', group: 'code', ext: ['vbs', 'vba'], load: () => legacy(import('@codemirror/legacy-modes/mode/vbscript'), 'vbScript') },
  { id: 'haskell', name: 'Haskell', group: 'code', ext: ['hs'], load: () => legacy(import('@codemirror/legacy-modes/mode/haskell'), 'haskell') },
  { id: 'erlang', name: 'Erlang', group: 'code', ext: ['erl', 'hrl'], load: () => legacy(import('@codemirror/legacy-modes/mode/erlang'), 'erlang') },
  { id: 'clojure', name: 'Clojure', group: 'code', ext: ['clj', 'cljs', 'edn'], load: () => legacy(import('@codemirror/legacy-modes/mode/clojure'), 'clojure') },
  { id: 'lisp', name: 'Common Lisp', group: 'code', ext: ['lisp', 'lsp', 'cl'], load: () => legacy(import('@codemirror/legacy-modes/mode/commonlisp'), 'commonLisp') },
  { id: 'scheme', name: 'Scheme', group: 'code', ext: ['scm', 'ss'], load: () => legacy(import('@codemirror/legacy-modes/mode/scheme'), 'scheme') },
  { id: 'fortran', name: 'Fortran', group: 'code', ext: ['f', 'f90', 'f95', 'for'], load: () => legacy(import('@codemirror/legacy-modes/mode/fortran'), 'fortran') },
  { id: 'cobol', name: 'COBOL', group: 'code', ext: ['cob', 'cbl'], load: () => legacy(import('@codemirror/legacy-modes/mode/cobol'), 'cobol') },
  { id: 'd', name: 'D', group: 'code', ext: ['d'], load: () => legacy(import('@codemirror/legacy-modes/mode/d'), 'd') },
  { id: 'julia', name: 'Julia', group: 'code', ext: ['jl'], load: () => legacy(import('@codemirror/legacy-modes/mode/julia'), 'julia') },
  { id: 'r', name: 'R', group: 'code', ext: ['r', 'rmd'], load: () => legacy(import('@codemirror/legacy-modes/mode/r'), 'r') },
  { id: 'octave', name: 'Octave / MATLAB', group: 'code', ext: ['matlab', 'oct'], load: () => legacy(import('@codemirror/legacy-modes/mode/octave'), 'octave') },
  { id: 'forth', name: 'Forth', group: 'code', ext: ['fth', '4th', 'forth'], load: () => legacy(import('@codemirror/legacy-modes/mode/forth'), 'forth') },
  { id: 'verilog', name: 'Verilog', group: 'code', ext: ['v', 'sv'], load: () => legacy(import('@codemirror/legacy-modes/mode/verilog'), 'verilog') },
  { id: 'vhdl', name: 'VHDL', group: 'code', ext: ['vhd', 'vhdl'], load: () => legacy(import('@codemirror/legacy-modes/mode/vhdl'), 'vhdl') },
  { id: 'sql', name: 'SQL', group: 'code', ext: ['sql'], load: async () => (await import('@codemirror/lang-sql')).sql() },

  // scripting
  { id: 'shell', name: 'Shell (Bash, zsh)', group: 'script', ext: ['sh', 'bash', 'zsh', 'command'], load: () => legacy(import('@codemirror/legacy-modes/mode/shell'), 'shell') },
  { id: 'powershell', name: 'PowerShell', group: 'script', ext: ['ps1', 'psm1', 'psd1'], load: () => legacy(import('@codemirror/legacy-modes/mode/powershell'), 'powerShell') },
  { id: 'batch', name: 'Batch (cmd)', group: 'script', ext: ['bat', 'cmd'], load: async () => batch },
  { id: 'lua', name: 'Lua', group: 'script', ext: ['lua'], load: () => legacy(import('@codemirror/legacy-modes/mode/lua'), 'lua') },
  { id: 'perl', name: 'Perl', group: 'script', ext: ['pl', 'pm'], load: () => legacy(import('@codemirror/legacy-modes/mode/perl'), 'perl') },
  { id: 'ruby', name: 'Ruby', group: 'script', ext: ['rb', 'rake', 'gemspec'], load: () => legacy(import('@codemirror/legacy-modes/mode/ruby'), 'ruby') },
  { id: 'groovy', name: 'Groovy / Gradle', group: 'script', ext: ['groovy', 'gradle'], load: () => legacy(import('@codemirror/legacy-modes/mode/groovy'), 'groovy') },
  { id: 'tcl', name: 'Tcl', group: 'script', ext: ['tcl'], load: () => legacy(import('@codemirror/legacy-modes/mode/tcl'), 'tcl') },

  // data / config / markup
  { id: 'markdown', name: 'Markdown', group: 'data', ext: ['md', 'markdown', 'mdown'], load: async () => (await import('@codemirror/lang-markdown')).markdown() },
  { id: 'json', name: 'JSON', group: 'data', ext: ['json', 'jsonc', 'json5', 'geojson'], load: async () => (await import('@codemirror/lang-json')).json() },
  { id: 'xml', name: 'XML', group: 'data', ext: ['xml', 'xsl', 'xsd', 'svg', 'plist', 'csproj', 'xaml'], load: async () => (await import('@codemirror/lang-xml')).xml() },
  { id: 'yaml', name: 'YAML', group: 'data', ext: ['yaml', 'yml'], load: async () => (await import('@codemirror/lang-yaml')).yaml() },
  { id: 'toml', name: 'TOML', group: 'data', ext: ['toml'], load: () => legacy(import('@codemirror/legacy-modes/mode/toml'), 'toml') },
  { id: 'ini', name: 'INI / Properties', group: 'data', ext: ['ini', 'cfg', 'conf', 'properties', 'reg', 'desktop'], load: () => legacy(import('@codemirror/legacy-modes/mode/properties'), 'properties') },
  { id: 'csv', name: 'CSV / TSV', group: 'data', ext: ['csv', 'tsv'], load: async () => csv },
  { id: 'dockerfile', name: 'Dockerfile', group: 'data', ext: ['dockerfile'], load: () => legacy(import('@codemirror/legacy-modes/mode/dockerfile'), 'dockerFile') },
  { id: 'nginx', name: 'nginx', group: 'data', ext: ['nginx'], load: () => legacy(import('@codemirror/legacy-modes/mode/nginx'), 'nginx') },
  { id: 'cmake', name: 'CMake', group: 'data', ext: ['cmake'], load: () => legacy(import('@codemirror/legacy-modes/mode/cmake'), 'cmake') },
  { id: 'diff', name: 'Diff / Patch', group: 'data', ext: ['diff', 'patch'], load: () => legacy(import('@codemirror/legacy-modes/mode/diff'), 'diff') },
  { id: 'protobuf', name: 'Protocol Buffers', group: 'data', ext: ['proto'], load: () => legacy(import('@codemirror/legacy-modes/mode/protobuf'), 'protobuf') },
  { id: 'latex', name: 'LaTeX', group: 'data', ext: ['tex', 'sty', 'cls', 'bib'], load: () => legacy(import('@codemirror/legacy-modes/mode/stex'), 'stex') },
];

/** Batch files: simple stream mode */
const batch: Language = StreamLanguage.define({
  name: 'batch',
  token(stream) {
    if (stream.sol() && stream.match(/^\s*(rem\b|::).*/i)) return 'comment';
    if (stream.match(/^"[^"]*"?/)) return 'string';
    if (stream.match(/^%[~\w]*%?|^!\w+!/)) return 'variableName.special';
    if (stream.sol() && stream.match(/^\s*:\w+/)) return 'labelName';
    if (stream.match(/^(echo|set|if|else|for|in|do|goto|call|exit|setlocal|endlocal|not|exist|defined|errorlevel|pause|cd|copy|del|move|mkdir|rmdir|start|shift|choice|title|cls)\b/i)) return 'keyword';
    if (stream.match(/^@/)) return 'meta';
    if (stream.match(/^\d+/)) return 'number';
    stream.next();
    return null;
  },
});

/** CSV: colour every column differently ("rainbow CSV") */
const csv: Language = StreamLanguage.define<{ col: number }>({
  name: 'csv',
  startState: () => ({ col: 0 }),
  token(stream, state) {
    if (stream.sol()) state.col = 0;
    const kinds = ['keyword', 'string', 'number', 'variableName.special', 'typeName', 'atom', 'labelName', 'propertyName'];
    if (stream.eat(',') || stream.eat(';') || stream.eat('\t')) { state.col++; return 'punctuation'; }
    if (stream.peek() === '"') {
      stream.next();
      while (!stream.eol()) {
        if (stream.next() === '"') { if (stream.peek() === '"') stream.next(); else break; }
      }
    } else stream.match(/^[^,;\t"]+/) || stream.next();
    return kinds[state.col % kinds.length];
  },
});

export function langById(id: string): LangDef {
  return LANGS.find((l) => l.id === id) ?? LANGS[0];
}

/** Choose a language for a file name (and its content for assembler dialects). */
export function detectLang(fileName: string, text: string): string {
  const lower = fileName.toLowerCase();
  if (lower === 'dockerfile' || lower.endsWith('.dockerfile')) return 'dockerfile';
  if (lower === 'makefile') return 'shell';
  if (lower === 'cmakelists.txt') return 'cmake';
  const ext = /\.([^.]+)$/.exec(lower)?.[1] ?? '';
  if (['asm', 'a', 's', 'a65', 's65', 'inc', 'src'].includes(ext)) {
    // generic assembler extensions: look at the content
    if (ext === 's' && /^\s*\.(globl|section|intel_syntax|att_syntax)|%[re]?[abcd]x\b/m.test(text)) return 'gas';
    if (ext === 'inc' && !/^\s*[!.*]|\b(lda|sta|jsr|rts)\b/im.test(text)) return 'plain';
    return detectDialect(text);
  }
  if (ext === 'bas') return /^\s*\d+\s+[A-Za-z?]/m.test(text) ? 'c64basic' : 'vb';
  const hit = LANGS.find((l) => l.id !== 'plain' && l.ext.includes(ext));
  if (hit) return hit.id;
  // shebang
  const first = text.slice(0, 120);
  if (/^#!.*\b(bash|sh|zsh)\b/.test(first)) return 'shell';
  if (/^#!.*\bpython/.test(first)) return 'python';
  if (/^#!.*\bnode/.test(first)) return 'javascript';
  if (/^<\?xml/.test(first)) return 'xml';
  return 'plain';
}

export { LanguageSupport };
