/** What is filled in before anybody has said who is who. File names of recordings usually tell. */

/** Words that say what made a recording, not whom it is about. */
const DEVICE = /^((cam|camera|kamera|mic|mike|mikro|mikrofon|microphone|lav|lavalier|audio|sound|ton|track|spur|rec|recording|aufnahme|video|clip|take|angle|iso|zoom|dji|img|mvi|mov|gopro|close|closeup|single|left|right|links|rechts|final|copy|the|and|of|on|[a-z])\d*|[a-z]{0,2}\d+[a-z]?)$/;
const EVERYBODY = /^(wide|total|totale|all|alle|both|beide|everybody|everyone|master|group|stage|overview|twoshot|room)$/;

export const bareName = (file: string): string => file.replace(/\.\w{2,4}$/, '');
const wordsIn = (file: string): string[] => bareName(file).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const names = (file: string): string[] => wordsIn(file).filter((w) => !DEVICE.test(w.toLowerCase()) && !EVERYBODY.test(w.toLowerCase()));

/** Whose microphone a file probably is: what is left of its name without the words for the device. */
export const personIn = (file: string): string => names(file).map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ') || bareName(file);

export const EVERYONE = 'everyone';

export interface Person {
  id: string;
  name: string;
}

/** Whom a camera probably shows: everybody, the person whose name is in its file name, or null when nothing tells. */
export function shownIn(file: string, people: readonly Person[]): string | null {
  if (wordsIn(file).some((w) => EVERYBODY.test(w.toLowerCase()))) return EVERYONE;
  const own = names(file).map((w) => w.toLowerCase());
  const found = people.filter((p) => names(p.name).some((w) => own.includes(w.toLowerCase())));
  return found.length === 1 ? found[0]!.id : null;
}
