/** How loud finished files are, by where they are heard. */
export const LEVELS = [
  { lufs: -14, name: 'Social', where: 'TikTok, Instagram and YouTube' },
  { lufs: -16, name: 'Podcast', where: 'podcast apps' },
  { lufs: -23, name: 'TV', where: 'European television' },
] as const;

/** For a row of buttons. */
export const levelOptions = LEVELS.map(({ lufs, name, where }) => ({ value: String(lufs), label: name, title: `${lufs} LUFS, for ${where}` }));
