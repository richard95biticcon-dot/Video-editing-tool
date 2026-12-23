/** What the sounds that come with the app are for. */

/** What each of them is for. The first ones can go on every cut in one go. */
const FOR = {
  'On cuts': ['whoosh', 'click', 'impact', 'riser', 'drop', 'glitch', 'scratch', 'shutter'],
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
