/** What is filled in before anybody has said who is who. File names of recordings usually tell. */
import type { Project } from '@cutroom/core';

/** Words that say what made a recording, not whom it is about. */
const DEVICE = /^((cam|camera|kamera|mic|mike|mikro|mikrofon|microphone|lav|lavalier|audio|sound|ton|track|spur|rec|recording|aufnahme|video|clip|take|angle|iso|zoom|dji|img|mvi|mov|gopro|close|closeup|single|left|right|links|rechts|final|copy|the|and|of|on|[a-z])\d*|[a-z]{0,2}\d+[a-z]?)$/;
const EVERYBODY = /^(wide|total|totale|all|alle|both|beide|everybody|everyone|master|group|stage|overview|twoshot|room)$/;

export const bareName = (file: string): string => file.replace(/\.\w{2,4}$/, '');
const wordsIn = (file: string): string[] => bareName(file).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const names = (file: string): string[] => wordsIn(file).filter((w) => !DEVICE.test(w.toLowerCase()) && !EVERYBODY.test(w.toLowerCase()));

const asName = (words: string[]): string => words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ');

/** Whose microphone a file probably is: what is left of its name without the words for the device. */
export const personIn = (file: string): string => asName(names(file)) || bareName(file);

/** The names of people that these files carry, for whoever has to say who a voice is. Numbers of a camera are no names. */
export const peopleIn = (files: readonly string[]): string[] => [...new Set(files.flatMap((file) => (names(file).length && names(file).every((w) => /^\p{L}{2,}$/u.test(w)) ? asName(names(file)) : [])))];

export const EVERYONE = 'everyone';

export interface Person {
  id: string;
  name: string;
}

/** Seconds from which on a file is taken for a recording of a talk, and by which share of the longest one such recordings may differ. */
const [TALK, AS_LONG] = [60, 0.15];

/**
 * What the window begins with when nobody chose anything: recordings that are known to have run together, those of the open timeline first, or else the
 * files that are about equally long. `used` are the files of the open timeline.
 */
export function recordingsFor({ assets, together = [] }: Pick<Project, 'assets' | 'together'>, used: ReadonlySet<string>): string[] {
  const several = (ids: string[]) => ids.filter((id) => assets[id]?.kind === 'video').length > 1;
  const groups = together.map((t) => t.recordings.flatMap(({ assetId }) => (assets[assetId] ? [assetId] : []))).filter(several);
  const known = groups.find((ids) => ids.some((id) => used.has(id))) ?? (groups.length === 1 ? groups[0] : undefined);
  if (known) return known;
  const talks = Object.values(assets).filter((a) => (a.kind === 'video' || a.kind === 'audio') && a.hasAudio && a.duration >= TALK && a.role !== 'music' && !a.ai);
  const longest = Math.max(0, ...talks.map((a) => a.duration));
  const alike = talks.filter((a) => a.duration >= longest * (1 - AS_LONG)).map((a) => a.id);
  return several(alike) ? alike : [];
}

/** Whom a camera probably shows: everybody, the person whose name is in its file name, or null when nothing tells. */
export function shownIn(file: string, people: readonly Person[]): string | null {
  if (wordsIn(file).some((w) => EVERYBODY.test(w.toLowerCase()))) return EVERYONE;
  const own = names(file).map((w) => w.toLowerCase());
  const found = people.filter((p) => names(p.name).some((w) => own.includes(w.toLowerCase())));
  return found.length === 1 ? found[0]!.id : null;
}
