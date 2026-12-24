/**
 * What the menus of a clip and of a track offer besides what has a key, which is in keys/catalog.ts: other names for it, and what it
 * takes. The menus leave out what does not fit; the search still finds it, and says why it cannot be done.
 */
export type Known = Readonly<Record<string, readonly [words: string, needs: string]>>;

const TIMED = 'Select one video, sound or nested sequence first.';
const SCREEN = 'Select a clip of a recording that shows a screen and a small camera picture first.';
const HEARD = 'Select a shot in which somebody is heard, or its sound, first.';
const SHARED = 'Select two to four shots first, or one with another shot beside it.';
const APART = 'Select a shot that shares the frame with another one first.';
const COPIED = 'Copy a clip first, then select the others that should get its look.';

export const CLIP_MENU: Known = {
  'Speed: 50%': ['half slow motion slower retime', TIMED],
  'Speed: 200%': ['double fast faster retime', TIMED],
  'Speed: Reverse': ['backwards rewind', TIMED],
  'J cut (heard before it is seen)': ['split edit audio sound lead leads overlap overlapping dialogue interview earlier', HEARD],
  'L cut (still heard over the next shot)': ['split edit audio sound lag trail trails overlap overlapping dialogue interview later reaction', HEARD],
  'Bring the sound back into step': ['sync synchronise synchronize out of sync lips align frames offset drift', 'Select a sound that is out of step with its picture first.'],
  'Paste look: Colour': ['attributes grade color correction same copy', COPIED],
  'Paste look: Place and size': ['attributes position scale rotation crop framing transform same copy', COPIED],
  'Paste look: Effects': ['attributes filter blur same copy', COPIED],
  'Paste look: Motion': ['attributes entrance exit animation move same copy', COPIED],
  'Paste look: Keyframes': ['attributes animation curve same copy', COPIED],
  'Paste look: Mask': ['attributes window shape chroma key green screen same copy', COPIED],
  'Paste look: Border, shadow and letters': ['attributes style font corners outline stroke same copy', COPIED],
  'Paste look: Sound': ['attributes volume equalizer eq fade studio voice same copy', COPIED],
  Replace: ['swap change exchange switch other another different file media footage shot take picture sound', 'Select one video, picture, sound or colour card first.'],
  'Another line': ['hook opening swap replace other different take sentence say said spoken recording best instead', HEARD],
  'Swap places': ['exchange switch trade two shots positions order reorder rearrange', 'Select two clips of the same kind first.'],
  'Line up by sound': ['sync synchronise synchronize external microphone recorder second camera multicam', 'Select the clips of two recordings of the same event first.'],
  'Camera and screen: Show both apart': ['facecam webcam stream gaming tutorial split large', SCREEN],
  'Camera and screen: Only the camera': ['facecam webcam stream person', SCREEN],
  'Camera and screen: Only the screen': ['hide facecam webcam', SCREEN],
  'Split screen: Above each other': ['stack stacked top bottom two three videos at once collage duet reaction layout', SHARED],
  'Split screen: Side by side': ['columns left right next to each other beside two three videos at once collage compare comparison versus vs layout', SHARED],
  'Split screen: In a grid': ['collage tiles four videos at once 2x2 quad layout', 'Select three or four shots first.'],
  'Split screen: Small in the corner': ['picture in picture pip inset facecam webcam reaction react two videos at once overlay', SHARED],
  'Split screen: One after the other': ['take apart undo split separate again unstack sequence', APART],
  'Split screen: Over each other': ['take apart undo split full frame again cover', APART],
  'Title style: New style from this title': ['linked master style same look for all titles share', 'Select a title first.'],
  'Title style: Stop following': ['unlink linked master style', 'Select a title that follows a style first.'],
  'Put behind the person': ['text behind subject depth layer 3d in front of product cut out sandwich', 'Select a title that lies over a clip first.'],
  'Bring in front again': ['text behind person undo depth', 'Select a title that stands behind somebody first.'],
  'Put a picture or video in it': ['track matte clipping mask letters text title filled with footage inside knockout', 'Select a title, a shape or a logo first.'],
  'Show only inside the layer above': ['track matte clipping mask alpha luma letters shape window', 'Select a clip that lies right below a title, a shape or a picture first.'],
  'Show nothing through it any more': ['track matte release window off', 'Select a layer that serves as a window first.'],
  'Arrange this card': ['closing end card product logo button tidy order overlap layout align place clean up', 'Select something on a colour card with a product, a logo or a button first.'],
  'Arrange what lies on this shot': ['logo title button place position layout overlap tidy order', 'Select a logo, a title or a button that lies over a clip first.'],
  'Make it readable': ['contrast legible colour color outline label box text title caption hard to read', 'Select a title or a caption first.'],
  'Put captions in the clear': ['subtitles position height place move faces mouth cover buttons safe zone', 'Select a caption first.'],
  'Studio voice': ['enhance speech improve voice clean up background noise hiss fan hum rumble echo reverb room sibilance even loudness podcast phone microphone denoise one click', 'Select a clip in which somebody speaks first.'],
  'Cut shots to it': ['beat beats montage rhythm sync song music video automatic auto cut reel', 'Select a piece of music first.'],
  'Cut it to fit the video': ['music end ending length shorter longer loop repeat fit song outro', 'Select a piece of music first.'],
  Loop: ['sound repeat endless begin again round and round seamless background draw out longer', 'Select a sound first.'],
  'Blend with the clip before': ['crossfade cross fade sound audio transition', 'Select a sound that touches the one before it first.'],
  'Open nested sequence': ['compound clip step inside', 'Select a nested sequence first.'],
  'Take it apart': ['unnest compound clip decompose ungroup expand flatten nested sequence', 'Select one nested sequence first.'],
  'Show in media library': ['reveal file bin find', 'Select one clip that comes from a file first.'],
  'Edit by transcript': ['words text based editing', 'Select one clip with a transcript first.'],
  'Make the bad seconds again': ['regenerate only part of a clip fix repair glitch artifact morph hand face wrong redo inpaint patch', 'Select one video that is not a still picture first.'],
  'Film a shot up to the next clip': ['generate between two clips in between first and last frame morph bridge connect ai transition match generative', 'Select one video or picture with a clip right behind it first.'],
  'Film on from its last picture': ['longer extend lengthen generative extend continue more footage handles too short last frame', 'Select one video or picture first.'],
  'Cut out the background': ['remove background transparent see-through cutout matte rotoscope roto magic mask isolate person subject product pet object select', 'Select one video or picture first.'],
  'Line around a person or thing': ['outline stroke contour border edge sticker cutout silhouette glow neon subject person freeze frame', 'Select one video or picture first.'],
  'Paint beyond the edges': ['outpaint extend expand uncrop widen wider fill the frame black bars reframe vertical landscape generative more of the scene', 'Select one video or picture first.'],
  'Take something out': ['remove object erase eraser inpaint person logo watermark sign cable microphone clean plate content aware fill', 'Select one video or picture first.'],
  'Background sound': ['ambience ambient atmosphere room tone soundscape noise foley nature rain wind street traffic sea crowd cafe loop audio for this picture', 'Select a video, a picture or a nested sequence first.'],
  'Clean up this voice': ['background noise wind traffic echo hum isolate denoise restore speech', 'Select a clip in which somebody speaks first.'],
  'Say it in another voice': ['voice changer conversion convert speech to speech swap speaker narrator anonymous disguise', 'Select a clip in which somebody speaks first.'],
  'Split voice, music and effects': ['separate stems take apart unmix isolate vocals instrumental karaoke remove music dialogue background speakers', 'Select a clip with sound first.'],
  'Say this line differently': ['translation dub correct change words again', 'Select a line on the voice track of a translated timeline first.'],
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
  'Select all of its clips': ['everything on this track lane row every clip', NONE],
  'Move up': ['order layer above front', NONE],
  'Move down': ['order layer below behind', NONE],
};
