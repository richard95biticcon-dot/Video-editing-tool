/** Words nobody should hear or read: finding them in a transcript, and writing them with stars. */
import type { Transcripts } from './commands/define';
import type { Bleep, BleepedWord, TranscriptWord } from './types';

export const NO_BLEEP: Bleep = { on: false, sound: 'tone', mask: 'letters', words: [] };

/**
 * What ad platforms turn down as swearing, by the language of the recording. Whole words only, with their usual endings, so that nothing is
 * found inside "Scunthorpe" or "assess". Mild words such as "damn" are left to whoever wants them gone: they can be typed in.
 */
const SWEARING: Record<string, string> = {
  en: [
    '(?:mother|cluster|mind)?f+u+c+k+(?:s|ed|er|ers|in|ing|ings|face|head|wit|boy|up|a|as|az)?', '(?:bull|horse|dog|bat|chicken|dip|holy)?s+h+i+t+(?:s|ty|tier|tiest|ting|ted|ter|ters|heads?|shows?|holes?|storm|bag|load|less)?', 'bitch(?:es|y|ing|in|ass)?',
    '(?:dumb|jack|bad|smart|fat|lame|kick|hard)?(?:ass|arse)(?:es)?', '(?:ass|arse)holes?', 'cunt(?:s|y)?', 'dick(?:s|heads?)?', 'cocksuck(?:ers?|ing)', 'pricks', 'twats?', 'puss(?:y|ies)', 'bastards?', 'whor(?:es?|ing)', 'slut(?:s|ty)?', 'wank(?:ers?|ing)?',
    'bollock(?:s|ed)', 'piss(?:ed|ing|er|es|y)?', 'goddam(?:n|nit|ned)?', 'nigg(?:as?|az|ers?)', 'faggots?', 'retarded', 'jizz', 'titties', 'wtf|stfu|gtfo|lmfao',
  ].join('|'),
  de: 'schei(?:ss|ß)(?:e|er|en|egal|kerl|dreck)?|(?:be|ver)?schissen(?:er?|es)?|arsch(?:l(?:och|öcher))?|fick(?:en|t|er|te)?|(?:ge|ver)fickt(?:er?|es)?|fotzen?|wichs(?:er|en|e)|hurensohn|huren?|schlampen?|miststück',
  es: 'mierdas?|put(?:[ao]s?|ada)|joder|jodid[oa]s?|jodas?|coño|gilipollas|cabr[oó]n(?:es)?|pendej[oa]s?|ching(?:ar|ad[ao]|a|ón)|verga|carajo',
  pt: 'merdas?|caralho|porra|fod(?:a|er|ase|ido)|bosta|putas?',
  fr: 'merdes?|putains?|conn(?:e|es|ards?|asses?)|salop(?:es?|ards?)|encul[ée](?:s|r|es?)?|(?:em)?merd(?:er|ant|eux)|foutre|foutu(?:e|s)?|bordel',
  it: 'merda|cazz(?:[oi]|at[ae])|stronz(?:[oaie]|ata)|(?:vaf)?fanculo|coglion[ei]|puttan(?:[ae]|ata)|minchia',
  nl: 'kut(?:ten|wijf|zooi)?|klootzak(?:ken)?|(?:god)?verdomme|(?:kanker)?hoer(?:en)?',
};
const matchers = new Map<string, RegExp>();

/** English counts everywhere, because people swear in it whatever they speak. Without a known language all of them do. */
function matcher(language: string | undefined): RegExp {
  const own = language?.slice(0, 2).toLowerCase() ?? '';
  const key = SWEARING[own] ? own : own && own !== 'un' ? 'en' : '';
  let found = matchers.get(key);
  if (!found) matchers.set(key, (found = new RegExp(`^(?:${(key ? [SWEARING.en, ...(key === 'en' ? [] : [SWEARING[key]])] : Object.values(SWEARING)).join('|')})$`, 'u')));
  return found;
}

/** Letters only, in lower case, so that quotes, commas and capitals do not hide a word. */
const letters = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}*]+/gu, ' ').trim();

/** Transcribers sometimes write the stars themselves: "f***", "sh*t". The sound still has the word in it. */
const STARRED = /^(?:\p{L}+\*+\p{L}+|\p{L}{1,2}\*{2,})$/u;

export function isSwearing(text: string, language?: string): boolean {
  const swear = matcher(language);
  return letters(text).split(' ').some((part) => swear.test(part) || STARRED.test(part));
}

/** Positions of words that are swearing, or that are one of `also`: other words and names, which may be several words long. */
export function findBleeps(words: readonly Pick<TranscriptWord, 'text'>[], opts: { swearing: boolean; language?: string; also?: readonly string[] }): number[] {
  const spoken = words.map((w) => letters(w.text));
  const found = new Set<number>();
  if (opts.swearing) words.forEach((word, i) => { if (isSwearing(word.text, opts.language)) found.add(i); });
  for (const phrase of opts.also ?? []) {
    const parts = letters(phrase).split(' ').filter(Boolean);
    if (!parts.length) continue;
    spoken.forEach((_, i) => { if (parts.every((part, k) => spoken[i + k] === part)) parts.forEach((_part, k) => found.add(i + k)); });
  }
  return [...found].sort((a, b) => a - b);
}

/** "shit" becomes "sh*t" or "****". Punctuation and the length stay, so a caption keeps its shape. Of a number nothing is left to read. */
export function maskWord(text: string, mask: Bleep['mask']): string {
  if (mask === 'stars') return text.replace(/[\p{L}\p{N}]/gu, '*');
  if (text.includes('*')) return text;
  return text.replace(/\p{N}/gu, '*').replace(/\p{L}+/gu, (word) => {
    if (word.length < 2) return '*';
    const hidden = word[0] + word.slice(1).replace(/[aeiouyàâäáãåæéèêëíìîïóòôöõøœúùûüýÿ]/gi, '*');
    if (hidden.includes('*')) return hidden;
    return word.length < 3 ? `${word[0]}*` : `${word[0]}${'*'.repeat(word.length - 2)}${word.at(-1)}`;
  });
}

/** Seconds of room around a word, as far as nobody else is speaking there: transcribers often hear a word begin a little late. */
const AROUND = 0.04;

/** The stretch of the file that has to go for one word. It never takes a piece of the word before or after. */
export function bleepSpan(words: readonly TranscriptWord[], index: number): { start: number; end: number } {
  const { start, end } = words[index]!;
  const before = words[index - 1];
  const after = words[index + 1];
  const round = (value: number) => Math.round(value * 1000) / 1000;
  return { start: round(Math.max(0, start - Math.min(AROUND, Math.max(0, start - (before?.end ?? 0))))), end: round(end + Math.min(AROUND, after ? Math.max(0, after.start - end) : AROUND)) };
}

/** Whether a word of a recording is on the list, whatever its number is in the transcript of today. */
export const isBleeped = (list: readonly BleepedWord[], assetId: string, word: Pick<TranscriptWord, 'start' | 'end'>): boolean => {
  const middle = (word.start + word.end) / 2;
  return list.some((b) => b.assetId === assetId && middle >= b.start && middle < b.end);
};

/** A word of a script. The list counts in the seconds of the file, whatever the times of the word itself are. */
interface ScriptWord {
  text: string;
  assetId: string;
  index: number;
}

/** Which words of a script nobody hears, by position. */
export function coveredWords(words: readonly ScriptWord[], transcripts: Transcripts, bleep: Bleep | undefined): number[] {
  if (!bleep?.on || !bleep.words.length) return [];
  return words.flatMap(({ assetId, index }, i) => { const heard = transcripts[assetId]?.words[index]; return heard && isBleeped(bleep.words, assetId, heard) ? [i] : []; });
}

/** Swear words of a script that can still be heard, by position. */
export function swearingHeard(words: readonly ScriptWord[], transcripts: Transcripts, bleep: Bleep | undefined): number[] {
  const covered = new Set(coveredWords(words, transcripts, bleep));
  return words.flatMap((word, i) => (!covered.has(i) && isSwearing(word.text, transcripts[word.assetId]?.language) ? [i] : []));
}

/** The words of a caption the way they are shown. The very same list when there is nothing to hide. */
export function shownWords<W extends { text: string; bleep?: boolean }>(words: readonly W[], bleep: Bleep | undefined): readonly W[] {
  if (!bleep?.on || !words.some((w) => w.bleep)) return words;
  return words.map((w) => (w.bleep ? { ...w, text: maskWord(w.text, bleep.mask) } : w));
}
