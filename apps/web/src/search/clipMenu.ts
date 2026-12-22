/**
 * What the menu of a clip offers besides what has a key: other names for it, and what it takes. The menu leaves out what
 * does not fit the clip; the search still finds it, and says why it cannot be done.
 */
const TIMED = 'Select one video, sound or nested sequence first.';

export const CLIP_MENU: Record<string, [words: string, needs: string]> = {
  'Speed: 50%': ['half slow motion slower retime', TIMED],
  'Speed: 200%': ['double fast faster retime', TIMED],
  'Speed: Reverse': ['backwards rewind', TIMED],
  Group: ['together join', 'Select two clips or more first.'],
  Link: ['join sync picture and sound', 'Select two clips or more first.'],
  Unlink: ['separate picture from sound', 'Select a clip that is linked to another one first.'],
  Ungroup: ['separate', 'Select a clip of a group first.'],
  Nest: ['compound clip precompose nested sequence', 'Select clips with a picture first.'],
  'Open nested sequence': ['compound clip step inside', 'Select a nested sequence first.'],
  'Show in media library': ['reveal file bin find', 'Select one clip that comes from a file first.'],
  'Edit by transcript': ['words text based editing', 'Select one clip with a transcript first.'],
  'Ask the AI about this clip': ['copilot chat', 'Select a clip first.'],
  'Select everything after': ['forward later right', 'Select a clip first.'],
};
