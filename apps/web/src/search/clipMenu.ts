/**
 * What the menus of a clip and of a track offer besides what has a key: other names for it, and what it takes. The menus
 * leave out what does not fit; the search still finds it, and says why it cannot be done.
 */
export type Known = Readonly<Record<string, readonly [words: string, needs: string]>>;

const TIMED ='Select one video, sound or nested sequence first.';
const SCREEN = 'Select a clip of a recording that shows a screen and a small camera picture first.';

export const CLIP_MENU: Known = {
  'Speed: 50%': ['half slow motion slower retime', TIMED],
  'Speed: 200%': ['double fast faster retime', TIMED],
  'Speed: Reverse': ['backwards rewind', TIMED],
  Group: ['together join', 'Select two clips or more first.'],
  Link: ['join sync picture and sound', 'Select two clips or more first.'],
  Unlink: ['separate picture from sound', 'Select a clip that is linked to another one first.'],
  Ungroup: ['separate', 'Select a clip of a group first.'],
  'Line up by sound': ['sync synchronise synchronize external microphone recorder second camera multicam', 'Select the clips of two recordings of the same event first.'],
  'Camera and screen: Show both apart': ['facecam webcam stream gaming tutorial split large', SCREEN],
  'Camera and screen: Only the camera': ['facecam webcam stream person', SCREEN],
  'Camera and screen: Only the screen': ['hide facecam webcam', SCREEN],
  'Title style: New style from this title': ['linked master style same look for all titles share', 'Select a title first.'],
  'Title style: Stop following': ['unlink linked master style', 'Select a title that follows a style first.'],
  'Put behind the person': ['text behind subject depth layer 3d in front of product cut out sandwich', 'Select a title that lies over a clip first.'],
  'Bring in front again': ['text behind person undo depth', 'Select a title that stands behind somebody first.'],
  Nest: ['compound clip precompose nested sequence', 'Select clips with a picture first.'],
  'Open nested sequence': ['compound clip step inside', 'Select a nested sequence first.'],
  'Show in media library': ['reveal file bin find', 'Select one clip that comes from a file first.'],
  'Edit by transcript': ['words text based editing', 'Select one clip with a transcript first.'],
  'Ask the AI about this clip': ['copilot chat', 'Select a clip first.'],
  'Select everything after': ['forward later right', 'Select a clip first.'],
};

const NONE = 'Add a track first.';
const SOUND = 'Select a clip on a sound track first.';

export const TRACK_MENU: Known = {
  Rename: ['name', NONE],
  'Receives new clips': ['target targeting patch source destination', 'Select a clip on another track first. This one is for captions only.'],
  'Protect from AI': ['lock copilot', NONE],
  Lock: ['unlock protect', NONE],
  Solo: ['only hear alone', SOUND],
  'Lower under speech': ['duck ducking sidechain music voice', SOUND],
  'Move up': ['order layer above front', NONE],
  'Move down': ['order layer below behind', NONE],
};
