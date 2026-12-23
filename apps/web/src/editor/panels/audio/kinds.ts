/** What the sounds that come with the app are for. */

/** What can go with a cut, by the name it has on the server. */
export const CUT_SOUNDS = { whoosh: 'Whoosh', click: 'Click', impact: 'Impact', riser: 'Riser', drop: 'Bass drop', glitch: 'Glitch', scratch: 'Scratch', shutter: 'Shutter' } as const;
export type CutSound = keyof typeof CUT_SOUNDS;
export const cutSounds = Object.keys(CUT_SOUNDS) as CutSound[];

/** What each of them is for. The first ones can go on every cut in one go. */
const FOR: Record<string, readonly string[]> = {
  'On cuts': cutSounds,
  'For things': ['pop', 'ding', 'cash', 'typing', 'beep', 'clock', 'match', 'pour'],
  'For a mood': ['success', 'error', 'sparkle', 'drumroll', 'applause', 'heartbeat', 'bells'],
};
/** Sounds by what they are for. One that nobody has sorted yet stands with the things. */
export function sorted<S extends { value: string }>(sounds: readonly S[]): { title: string; cuts: boolean; sounds: S[] }[] {
  const known = new Set(Object.values(FOR).flat());
  return Object.entries(FOR).map(([title, names]) => ({
    title, cuts: title === 'On cuts',
    sounds: [...names.flatMap((name) => sounds.find((s) => s.value === name) ?? []), ...(title === 'For things' ? sounds.filter((s) => !known.has(s.value)) : [])],
  })).filter((group) => group.sounds.length);
}
