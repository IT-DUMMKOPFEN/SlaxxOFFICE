// SlaxxOFFICE – spell checking service (Rust/spellbook in the app, dictionaries from wooorm/dictionaries)
import { invoke } from '@tauri-apps/api/core';
import { isTauri } from './platform';

export interface SpellLang { code: string; de: string; en: string; native: string }

/** European languages. de/de-AT/de-CH/en/en-GB are bundled, the others are downloaded on first use. */
export const SPELL_LANGS: SpellLang[] = [
  { code: 'de', de: 'Deutsch (Deutschland)', en: 'German (Germany)', native: 'Deutsch' },
  { code: 'de-AT', de: 'Deutsch (Österreich)', en: 'German (Austria)', native: 'Deutsch (AT)' },
  { code: 'de-CH', de: 'Deutsch (Schweiz)', en: 'German (Switzerland)', native: 'Deutsch (CH)' },
  { code: 'en', de: 'Englisch (USA)', en: 'English (US)', native: 'English (US)' },
  { code: 'en-GB', de: 'Englisch (Großbritannien)', en: 'English (UK)', native: 'English (UK)' },
  { code: 'bg', de: 'Bulgarisch', en: 'Bulgarian', native: 'Български' },
  { code: 'br', de: 'Bretonisch', en: 'Breton', native: 'Brezhoneg' },
  { code: 'ca', de: 'Katalanisch', en: 'Catalan', native: 'Català' },
  { code: 'cs', de: 'Tschechisch', en: 'Czech', native: 'Čeština' },
  { code: 'cy', de: 'Walisisch', en: 'Welsh', native: 'Cymraeg' },
  { code: 'da', de: 'Dänisch', en: 'Danish', native: 'Dansk' },
  { code: 'el', de: 'Griechisch', en: 'Greek', native: 'Ελληνικά' },
  { code: 'es', de: 'Spanisch', en: 'Spanish', native: 'Español' },
  { code: 'et', de: 'Estnisch', en: 'Estonian', native: 'Eesti' },
  { code: 'eu', de: 'Baskisch', en: 'Basque', native: 'Euskara' },
  { code: 'fo', de: 'Färöisch', en: 'Faroese', native: 'Føroyskt' },
  { code: 'fr', de: 'Französisch', en: 'French', native: 'Français' },
  { code: 'fy', de: 'Westfriesisch', en: 'Frisian', native: 'Frysk' },
  { code: 'ga', de: 'Irisch', en: 'Irish', native: 'Gaeilge' },
  { code: 'gd', de: 'Schottisch-Gälisch', en: 'Scottish Gaelic', native: 'Gàidhlig' },
  { code: 'gl', de: 'Galicisch', en: 'Galician', native: 'Galego' },
  { code: 'hr', de: 'Kroatisch', en: 'Croatian', native: 'Hrvatski' },
  { code: 'hu', de: 'Ungarisch', en: 'Hungarian', native: 'Magyar' },
  { code: 'is', de: 'Isländisch', en: 'Icelandic', native: 'Íslenska' },
  { code: 'it', de: 'Italienisch', en: 'Italian', native: 'Italiano' },
  { code: 'lb', de: 'Luxemburgisch', en: 'Luxembourgish', native: 'Lëtzebuergesch' },
  { code: 'lt', de: 'Litauisch', en: 'Lithuanian', native: 'Lietuvių' },
  { code: 'lv', de: 'Lettisch', en: 'Latvian', native: 'Latviešu' },
  { code: 'mk', de: 'Mazedonisch', en: 'Macedonian', native: 'Македонски' },
  { code: 'nb', de: 'Norwegisch (Bokmål)', en: 'Norwegian (Bokmål)', native: 'Norsk bokmål' },
  { code: 'nn', de: 'Norwegisch (Nynorsk)', en: 'Norwegian (Nynorsk)', native: 'Norsk nynorsk' },
  { code: 'nl', de: 'Niederländisch', en: 'Dutch', native: 'Nederlands' },
  { code: 'pl', de: 'Polnisch', en: 'Polish', native: 'Polski' },
  { code: 'pt-PT', de: 'Portugiesisch (Portugal)', en: 'Portuguese (Portugal)', native: 'Português (PT)' },
  { code: 'pt', de: 'Portugiesisch (Brasilien)', en: 'Portuguese (Brazil)', native: 'Português (BR)' },
  { code: 'ro', de: 'Rumänisch', en: 'Romanian', native: 'Română' },
  { code: 'ru', de: 'Russisch', en: 'Russian', native: 'Русский' },
  { code: 'sk', de: 'Slowakisch', en: 'Slovak', native: 'Slovenčina' },
  { code: 'sl', de: 'Slowenisch', en: 'Slovenian', native: 'Slovenščina' },
  { code: 'sr', de: 'Serbisch (kyrillisch)', en: 'Serbian (Cyrillic)', native: 'Српски' },
  { code: 'sr-Latn', de: 'Serbisch (lateinisch)', en: 'Serbian (Latin)', native: 'Srpski' },
  { code: 'sv', de: 'Schwedisch', en: 'Swedish', native: 'Svenska' },
  { code: 'tr', de: 'Türkisch', en: 'Turkish', native: 'Türkçe' },
  { code: 'uk', de: 'Ukrainisch', en: 'Ukrainian', native: 'Українська' },
];

const COMMIT = '8cfea406b505e4d7df52d5a19bce525df98c54ab';
const MIRRORS = [
  (code: string, f: string) => `https://raw.githubusercontent.com/wooorm/dictionaries/${COMMIT}/dictionaries/${code}/${f}`,
  (code: string, f: string) => `https://cdn.jsdelivr.net/gh/wooorm/dictionaries@${COMMIT}/dictionaries/${code}/${f}`,
];

export const spellAvailable = isTauri;

let installed: Map<string, boolean> | null = null;

export async function installedLangs(): Promise<Map<string, boolean>> {
  if (!isTauri) return new Map();
  if (!installed) {
    const list = await invoke<[string, boolean][]>('spell_installed');
    installed = new Map(list);
  }
  return installed;
}

async function download(code: string, file: string): Promise<Uint8Array> {
  let lastErr: unknown = null;
  for (const m of MIRRORS) {
    try {
      const r = await fetch(m(code, file));
      if (r.ok) return new Uint8Array(await r.arrayBuffer());
      lastErr = new Error(`HTTP ${r.status}`);
    } catch (e) { lastErr = e; }
  }
  throw lastErr ?? new Error('download failed');
}

const installing = new Map<string, Promise<void>>();

/** Make sure the dictionary is available (downloads it once if needed). */
export function ensureLang(code: string): Promise<void> {
  if (!isTauri) return Promise.reject(new Error('Spell checking needs the desktop app'));
  const running = installing.get(code);
  if (running) return running;
  const p = (async () => {
    const inst = await installedLangs();
    if (inst.has(code)) return;
    for (const f of ['index.aff', 'index.dic', 'license']) {
      const bytes = await download(code, f);
      await invoke('spell_install_file', bytes, { headers: { 'x-lang': code, 'x-name': f } });
    }
    inst.set(code, false);
  })();
  installing.set(code, p);
  p.catch(() => installing.delete(code));
  return p;
}

// ------------------------------------------------------------------ checking with cache
const cache = new Map<string, Map<string, boolean>>(); // lang -> word -> correct
export const ignored = new Set<string>();

function langCache(lang: string) {
  let c = cache.get(lang);
  if (!c) cache.set(lang, (c = new Map()));
  return c;
}

/** null = unknown yet */
export function cachedCorrect(lang: string, word: string): boolean | null {
  if (ignored.has(word)) return true;
  const v = langCache(lang).get(word);
  return v === undefined ? null : v;
}

/** Check words that are not cached yet; resolves when the cache is filled. */
export async function checkWords(lang: string, words: string[]): Promise<void> {
  if (!isTauri) return;
  const c = langCache(lang);
  const todo = [...new Set(words)].filter((w) => !c.has(w));
  if (!todo.length) return;
  await ensureLang(lang);
  for (let i = 0; i < todo.length; i += 2000) {
    const chunk = todo.slice(i, i + 2000);
    const wrong = new Set(await invoke<string[]>('spell_check', { lang, words: chunk }));
    for (const w of chunk) c.set(w, !wrong.has(w));
  }
}

export async function suggest(lang: string, word: string): Promise<string[]> {
  if (!isTauri) return [];
  try { return await invoke<string[]>('spell_suggest', { lang, word }); } catch { return []; }
}

export async function addToDictionary(word: string) {
  if (!isTauri) return;
  await invoke('spell_personal', { add: word });
  for (const c of cache.values()) c.set(word, true);
}

export async function personalWords(): Promise<string[]> {
  if (!isTauri) return [];
  return invoke<string[]>('spell_personal', {});
}

export async function removeFromDictionary(word: string) {
  if (!isTauri) return;
  await invoke('spell_personal', { remove: word });
  for (const c of cache.values()) c.delete(word);
}

export function langName(code: string, ui: 'de' | 'en'): string {
  const l = SPELL_LANGS.find((x) => x.code === code);
  return l ? l[ui] : code;
}

/** Pick a dictionary for the UI language */
export function defaultSpellLang(ui: 'de' | 'en'): string {
  const nav = (navigator.language || '').toLowerCase();
  if (ui === 'de') return nav === 'de-at' ? 'de-AT' : nav === 'de-ch' ? 'de-CH' : 'de';
  return nav === 'en-gb' ? 'en-GB' : 'en';
}

// ------------------------------------------------------------------ language detection (common words)
const STOPWORDS: Record<string, string> = {
  de: 'der die das und ist nicht ein eine einen mit von zu den auf für im dem des sich auch als wird oder bei sind war wie aber noch nach wenn nur werden kann dass über ich wir sie es zum zur einer diese durch',
  en: 'the and is of to in that it for with as was on are be this by at from or have an not they which but his her you we can will all there their has been would more',
  fr: 'le la les et est des une un du que qui dans pour pas sur avec ce il elle sont au aux par plus ne se mais ou nous vous leur été cette',
  es: 'el la los las y es de que en un una por con para no se del al lo como más pero sus le ha este esta son está fue muy',
  it: 'il lo la gli le e è di che un una per con non si del della dei nel al alla sono come più ma anche questo questa ha',
  nl: 'de het een en is van dat in op te voor met zijn niet aan er maar ook als bij om dan wordt dit zich naar uit nog worden',
  pt: 'o a os as e é de que em um uma para com não se do da dos das no na por mais como mas foi ao ele ela são',
  pl: 'i w z na się nie do jest to że o jak ale co po tak za od przez dla jego jej są był była może także oraz',
  sv: 'och är att det en ett som på av för med inte till den har de om var men från eller också vid så',
  da: 'og er at det en et som på af for med ikke til den har de om var men fra eller også ved så jeg',
  nb: 'og er at det en et som på av for med ikke til den har de om var men fra eller også ved så jeg ble',
  cs: 'a je se na v že to s z do o jako ale jsou by byl tak pro který které jen podle',
  ru: 'и в не на что с по это как он она из у к за от то же все так его но были',
  tr: 've bir bu da de için ile çok daha ne gibi olarak ama değil var olan sonra kadar',
  hu: 'a az és hogy nem is egy van meg de már csak mint volt el ki ez azt még',
  fi: '',
};

/** Guess the language of a text. Returns null if unsure. */
export function detectLanguage(text: string): string | null {
  const words = (text.toLowerCase().match(/[\p{L}]+/gu) ?? []).slice(0, 4000);
  if (words.length < 8) return null;
  let best: string | null = null;
  let bestScore = 0;
  let second = 0;
  for (const [lang, list] of Object.entries(STOPWORDS)) {
    if (!list) continue;
    const set = new Set(list.split(' '));
    let score = 0;
    for (const w of words) if (set.has(w)) score++;
    if (score > bestScore) { second = bestScore; bestScore = score; best = lang; }
    else if (score > second) second = score;
  }
  if (!best || bestScore < 3 || bestScore < second * 1.4) return null;
  return best;
}

/** Map a detected language to a dictionary code, preferring the user's regional variant */
export function dictForLanguage(lang: string, current: string): string {
  if (current.split('-')[0] === lang) return current;
  if (lang === 'pt') return 'pt-PT';
  return lang;
}
