/**
 * Transcribers hear words well and their edges badly: the last word of a line ends too early for them, or it lasts through the pause behind it. The
 * pauses that were measured in the sound know better, so a word beside one gets its edge from there. Whatever cuts by words then cuts in the pause and
 * not in the voice.
 */
import type { Range } from './transcripts';

/** Seconds of voice beside a word that still belong to it. More than this is something that nobody wrote down. */
const REACH = 0.7;
/** Nobody stops for so long in the middle of a word. */
const STOP = 0.3;

/** `silences`: the quiet stretches of the recording, in order, see `Asset.silences`. */
export function onVoice<W extends Range>(words: readonly W[], silences: readonly (readonly [number, number])[]): W[] {
  // Where a file begins or ends without a pause, nobody knows where the voice does.
  const sounds = [-Infinity, ...silences.map(([, to]) => to)].map((from, i) => ({ from, to: silences[i]?.[0] ?? Infinity }));
  let at = 0;
  /** The first and the last sound that a word is heard in. Null for one that is too quiet to stand out from the pause it lies in. */
  const places = words.map(({ start, end }) => {
    while (at > 0 && sounds[at]!.from > start) at--;
    while (sounds[at]!.to <= start) at++;
    const heard = (i: number): number => { const s = sounds[i]; return s ? Math.min(end, s.to) - Math.max(start, s.from) : 0; };
    let most = at;
    for (let i = at; heard(i + 1) > 0; i++) if (heard(i + 1) > heard(most)) most = i + 1;
    if (heard(most) <= 0) return null;
    let [first, last] = [most, most];
    while (heard(first - 1) > 0 && sounds[first]!.from - sounds[first - 1]!.to < STOP) first--;
    while (heard(last + 1) > 0 && sounds[last + 1]!.from - sounds[last]!.to < STOP) last++;
    return { first, last };
  });
  return words.map((word, i) => {
    const place = places[i];
    if (!place) return word;
    const { from } = sounds[place.first]!;
    const { to } = sounds[place.last]!;
    const [before, after] = [places[i - 1], places[i + 1]];
    const opens = !before || before.last < place.first;
    const closes = !after || after.first > place.last;
    const start = opens && word.start - from <= REACH ? from : Math.max(word.start, from);
    const end = closes && to - word.end <= REACH ? to : Math.min(word.end, to);
    return start === word.start && end === word.end ? word : { ...word, start, end };
  });
}
