/** What lies in the panels: their pages, the captions, the settings of a clip and of the timeline, and how the picture is shown. */
import { canShare, hasSubtitles, type Clip } from '@cutroom/core';
import { Blend, Captions, Eye, Gauge, MonitorCog, PanelLeft, SlidersHorizontal, SquareActivity } from 'lucide-react';
import { meantNow, selectedIds, targets } from '../editor/actions';
import { hasSpeed, isMedia } from '../editor/inspector/clips';
import { openSection } from '../editor/inspector/section';
import { musicOf } from '../editor/musicFit';
import { hasSound } from '../editor/pairs';
import { PANELS } from '../editor/panels';
import { setAudio } from '../editor/panels/audio/store';
import { openDub } from '../editor/dub/work';
import { addCaption } from '../editor/panels/captions/add';
import { openGoOver } from '../editor/panels/captions/GoOver';
import { captionTrack } from '../editor/panels/captions/lines';
import { save as saveCaptions } from '../editor/panels/CaptionsPanel';
import { setEffects } from '../editor/panels/effects/store';
import { setElements } from '../editor/panels/elements/store';
import { setMedia } from '../editor/panels/media/store';
import { setText } from '../editor/panels/text/store';
import { useCleanUp } from '../editor/panels/transcript/CleanUp';
import { reword } from '../editor/panels/transcript/Differently';
import { SCOPES, SCOPE_KINDS } from '../editor/preview/plots';
import { fullScreen } from '../editor/preview/Preview';
import { toggleScope } from '../editor/preview/Scopes';
import { splitWith } from '../editor/splitScreen';
import { matchable, matchToStill, whyNoMatch } from '../editor/stills/match';
import { stillIn, useStills } from '../editor/stills/store';
import { showError } from '../state/app';
import { getProject, getSequence, run, select, useProjectStore } from '../state/project';
import { currentFrame } from '../state/transport';
import { askCopilot, openLeft, setView, useView, type LeftTab } from '../state/view';
import { on, under, type Entry, type Row } from './entries';
import { filmRows } from './films';

const PANEL_WORDS: Record<LeftTab, string> = {
  media: 'library files footage import bin project browser stock', generate: 'ai make create video image voice music', transcript: 'transcript text based editing words script find search transcribe srt vtt', captions: 'subtitles import srt vtt font style', text: 'titles headline type font',
  elements: 'shapes graphics stickers logo overlay adjustment', audio: 'music sound effects sfx voiceover record', effects: 'filters looks colour color motion animation presets', transitions: 'transitions dissolve wipe beat cut on',
};

/** What nobody would look for under the name of its panel. */
const PAGES: [id: string, label: string, words: string, tab: LeftTab, turn?: () => void][] = [
  ['stock', 'Free stock videos and pictures', 'pexels pixabay unsplash b-roll broll footage photos download', 'media', () => setMedia({ tab: 'stock' })],
  ['mixer', 'Mixer', 'volume levels tracks solo mute duck loudness master', 'audio', () => setAudio({ tab: 'mixer', channel: null })],
  ['groups', 'Sound groups', 'bus buses submix stem voice music effects route routing group tracks set together equaliser eq compressor even out repair noise', 'audio', () => setAudio({ tab: 'mixer', channel: 'voice' })],
  ['music', 'Music to put under the video', 'song background free beds royalty web openverse jamendo creative commons licence find', 'audio', () => setAudio({ tab: 'music' })],
  ['sounds', 'Sound effects to choose from', 'sfx free built in web freesound openverse creative commons recordings find', 'audio', () => setAudio({ tab: 'sounds' })],
  ['voice', 'Record your voice', 'voiceover narration recording microphone', 'audio', () => setAudio({ tab: 'record' })],
  ['ideas', 'Ideas for titles', 'hooks offers call to action words lines suggestions', 'text', () => setText({ tab: 'ideas' })],
  ['title-styles', 'Title styles of this project', 'linked master style follow same look change all titles at once consistent', 'text', () => setText({ tab: 'styles', styling: null })],
  ['luts', 'Looks from .cube files', 'lut luts import own colour table', 'effects', () => setEffects({ tab: 'looks', query: '' })],
  ['stickers', 'Stickers to choose from', 'emoji badge label button sale icon clipart decoration own words', 'elements', () => setElements({ tab: 'stickers', query: '' })],
  ['drawn', 'Marks drawn by hand', 'arrow circle underline highlighter scribble annotate pen draw point red video picture product', 'elements', () => setElements({ tab: 'drawn', query: '' })],
  ['speakers', 'Who speaks: names and colours', 'speakers colors people diarization', 'transcript'],
  ['correct', 'Correct words of the script', 'find and replace search word spelling typo wrong misheard name everywhere every place change fix', 'transcript'],
  ['clean', 'Clean up the script: pauses, um and lines said twice', 'silence gaps filler words uh repeats repeated duplicate takes stutter tighten shorten remove delete dead air keep dramatic pause list', 'transcript', () => useCleanUp.setState({ open: true })],
  ['bleep', 'Bleep words', 'swearing swear curse censor beep mute', 'transcript'],
  ['differently', 'Say it differently', 'change replace fix word words sentence respeak overdub retake rewrite new voice said wrong mistake', 'transcript', () => reword('waiting')],
];

export const panels = (): Entry[] => under('Panels', PanelLeft, [
  ...PANELS.map(({ id, label, icon, ai }): Row => ({ id: `panel.${id}`, label: `${label} panel`, words: `open show ${PANEL_WORDS[id]}`, icon, ...(ai ? { ai } : {}), run: () => on('edit', () => openLeft(id)) })),
  ...PAGES.map(([id, label, words, tab, turn]): Row => ({ id: `page.${id}`, label, words, detail: `In the ${PANELS.find((p) => p.id === tab)!.label} panel`, run: () => on('edit', () => {
    turn?.();
    openLeft(tab);
  }) })),
]);

// ---------------------------------------------------------------------------------------------------------------------
// Captions

export function captions(): Entry[] {
  const track = captionTrack(getSequence());
  const none = !track?.clips.length && 'There are no captions on this timeline yet.';
  const unsaid = !hasSubtitles(getProject(), getSequence(), useProjectStore.getState().transcripts) && 'There are no captions on this timeline, and no words of a recording.';
  const pictured = track?.clips.some((c) => c.caption?.words.some((w) => w.emoji));
  const strong = track?.clips.some((c) => c.caption?.words.some((w) => w.emphasis));
  const colored = track?.captionStyle?.speakerColors === true;
  const dress = (name: 'add_caption_emoji' | 'pick_out_words', clear: boolean) => () => {
    openLeft('captions');
    run(name, { clear });
  };
  return under('Captions', Captions, [
    { id: 'caption.write', label: 'Write a caption by hand', detail: 'One caption at the playhead with your own words, for a line that was missed or where nobody speaks.', words: 'add caption new caption insert subtitle manual own words type missing line', run: () => void addCaption() },
    { id: 'caption.over', label: 'Go over the captions with Claude', detail: 'Suggests what was misheard, strong words, emoji and shorter wording.', words: 'proofread correct spelling typos keywords highlight emphasis shorten condense check subtitles', ai: true, blocked: none, run: openGoOver },
    { id: 'caption.strong', label: 'Pick out strong words in the captions', words: 'keywords highlight emphasis accent colour color important numbers', blocked: none, run: dress('pick_out_words', false) },
    { id: 'caption.no-strong', label: 'Let no word of the captions stand out', words: 'keywords highlight emphasis remove clear', blocked: none || (!strong && 'No word stands out.'), run: dress('pick_out_words', true) },
    { id: 'caption.emoji', label: 'Add emoji to the captions', words: 'emojis smiley icons', blocked: none, run: dress('add_caption_emoji', false) },
    { id: 'caption.no-emoji', label: 'Take the emoji off the captions', words: 'emojis remove smiley icons', blocked: none || (!pictured && 'No caption has an emoji.'), run: dress('add_caption_emoji', true) },
    { id: 'caption.speakers', label: colored ? 'Captions without the colours of the speakers' : 'Captions in the colours of the speakers', detail: 'Each caption in the colour of the person who says it.', words: 'by speaker person people who speaks says conversation interview podcast two different color', blocked: none, run: () => void run('color_captions_by_speaker', { on: !colored }) },
    { id: 'caption.translate', label: 'Translate the captions', words: 'translation language dub subtitles localise localize foreign german spanish french italian portuguese', ai: true, blocked: none, run: () => openDub({ captionsOnly: true }) },
    { id: 'caption.srt', label: 'Save the captions as .srt', detail: 'What is said, in whole lines, for YouTube and other players.', words: 'subtitles closed cc export file youtube download transcript', blocked: unsaid, run: () => saveCaptions('srt') },
    { id: 'caption.vtt', label: 'Save the captions as .vtt', detail: 'What is said, in whole lines, for websites.', words: 'subtitles closed cc export file web download transcript', blocked: unsaid, run: () => saveCaptions('vtt') },
    { id: 'caption.delete', label: 'Delete all captions', words: 'subtitles remove', blocked: none, run: () => void run('delete_clips', { clipIds: track!.clips.map((c) => c.id), ripple: 'none' }) },
  ]);
}

// ---------------------------------------------------------------------------------------------------------------------
// The inspector

/** Opens a part of the inspector, and what it lies in, and brings it into view. */
export function showSetting(...ids: string[]): void {
  setView({ rightTab: 'inspector' });
  ids.forEach((id, i) => openSection(id, i === ids.length - 1));
}

const graded = (clip: Clip): boolean => isMedia(clip) || clip.kind === 'adjustment';
const filmed = (clip: Clip): boolean => clip.kind === 'video' || clip.kind === 'image';
const film = (clip: Clip): boolean => clip.kind === 'video';
const written = (clip: Clip): boolean => clip.kind === 'text';
const seen = (clip: Clip): boolean => clip.kind !== 'audio';
const heard = (clip: Clip): boolean => hasSound(getProject(), clip);
const shares = (clip: Clip): boolean => !!splitWith([clip.id]) || (canShare(clip) && useProjectStore.getState().selection.length > 1);
/** "color.curves" lies in "color". */
const CLIP_PARTS: [id: string, label: string, words: string, fits: (clip: Clip) => boolean][] = [
  ['frame', 'Position and size', 'transform place scale bigger smaller larger resize move up down left right higher lower logo sticker text title person zoom rotate flip mirror opacity transparency blend mode multiply center centre fit fill frame pip picture in picture', seen], ['frame.crop', 'Crop', 'trim edges cut off', isMedia],
  ['split-screen', 'Split screen', 'share the frame several two three four videos at once side by side next to each other beside stacked above grid collage duet versus reaction picture in picture pip corner size border line between', shares],
  ['frame.stretch', 'Stretch and anchor', 'anchor point pivot squeeze width height', seen], ['text', 'Text settings', 'font size bigger smaller larger text letters weight bold capitals uppercase align center centre colour color gradient fill tracking spacing line height import own font', written],
  ['frame.edges', 'Corners, border, shadow', 'round rounded radius outline stroke frame drop', seen], ['text.edges', 'Outline and shadow of a title', 'stroke border drop text', written], ['text.behind', 'Words behind the person', 'text depth layer 3d in front of subject product cut out sandwich', written], ['speed', 'Speed', 'faster slower up down slow motion slowmo smooth optical flow frame interpolation in between judder stutter fast forward time ramp curve remapping velocity hero bullet impact time-lapse timelapse reverse backwards duration', hasSpeed],
  ['color', 'Colour', 'color grade lumetri correct exposure brightness contrast white balance temperature saturation dark darker bright brighter lighten overexposed underexposed washed out pale flat yellow blue orange warm warmer cold cooler skin', graded], ['color.match', 'Match the colours to another shot', 'color match grade same look balance automatic auto white balance reference still consistent camera', graded], ['color.wheels', 'Colour wheels', 'color lift gamma gain shadows midtones highlights 3 way three primary', graded], ['color.curves', 'Curves', 'color rgb luma contrast', graded], ['color.hues', 'Hues', 'color hsl secondary single range', graded], ['color.kept', 'Colours that stay', 'color product packaging brand keep protect guard true splash all grey but one selective', graded],
  ['repair', 'Repair the picture', 'video reduce noise reduction denoise grain grainy dark night low light flicker flickering banding bands lamp pulsing restore clean up', film],
  ['sound', 'Sound', 'volume audio music voice gain loud louder quiet quieter silent low mute fade fade in fade out pan channels stereo mono left right compressor compress even out passages sentences dynamics', heard], ['sound.repair', 'Repair a voice', 'background reduce noise reduction hiss fan hum buzz echo reverb room muffled de-esser sibilance clean denoise', heard], ['sound.tone', 'Equaliser', 'eq equalizer bass treble tone', heard],
  ['sound.fit', 'Music that ends with the video', 'length shorter longer loop repeat fit ending outro marker', (clip) => !!musicOf(getProject().assets, getSequence(), [clip.id])],
  ['motion', 'Motion', 'animate entrance exit camera ken burns', seen], ['seeing.steady', 'Steady the shot', 'stabilise stabilize shake shaky warp handheld smooth', film],
  ['seeing.follow', 'Follow something', 'track tracking object blur hide licence license number plate logo mask correct brighten darken power window', filmed], ['seeing.pin', 'Stick it to something', 'track tracking pin attach follow object', seen], ['seeing.screen', 'Put something on a screen in it', 'screen replacement phone laptop tv mockup app insert corner pin poster sign', filmed],
  ['seeing.surface', 'Lay it on a screen or wall', 'corner pin perspective tilt 3d phone laptop mockup poster sign screen replacement', seen], ['seeing.faces', 'Hide faces', 'blur anonymise anonymize privacy censor pixelate', filmed],
  ['effects', 'Effects on this clip', 'filter settings', seen], ['cutout.key', 'Green screen', 'chroma key remove background colour color', filmed], ['cutout.mask', 'Mask', 'shape cut out window circle pen draw freehand path bezier outline roto rotoscope lasso', (clip) => seen(clip) && clip.kind !== 'caption'],
  ['cutout.inside', 'Inside the layer above', 'track matte clipping mask luma alpha letters video in text knockout punch out window', (clip) => seen(clip) && clip.kind !== 'caption'], ['cutout.backdrop', 'Blur or colour behind the picture', 'background backdrop fill black bars', isMedia],
  ['caption', 'Words of a caption and their times', 'subtitle word timing karaoke tap in beat lyrics sync highlight emphasis edit text', (clip) => clip.kind === 'caption'],
  ['animation', 'Keyframes', 'animation graph curve easing', () => true],
];
const LINE_PARTS: [id: string, label: string, words: string][] = [
  ['seq.frame', 'Frame, size and frame rate', 'resolution aspect ratio fps 24 25 30 50 60 60fps 30fps 4k 1080p background colour safe zone'], ['seq.sound', 'Loudness of the whole timeline', 'master volume lufs normalise'],
  ['seq.like', 'Like another video', 'reference example inspiration competitor style copy match pace shots per minute rhythm captions colours look loudness measure'],
  ['seq.notes', 'Notes', 'feedback comments client review approval'], ['seq.markers', 'All markers', 'notes chapters to do list'], ['seq.versions', 'Versions of this timeline', 'variants formats shapes hooks update'],
];

export function inspector(): Entry[] {
  const { clips } = meantNow();
  return under('Inspector', SlidersHorizontal, [
    ...CLIP_PARTS.map(([id, label, words, fits]): Row => ({
      id: `part.${id}`, label, words: `settings ${words}`, detail: 'Opens its settings', blocked: !clips.length ? 'Select a clip first.' : !clips.every(fits) && 'What is selected does not have this.',
      run: () => {
        if (!selectedIds().length) select(targets());
        showSetting(...new Set([id.split('.')[0]!, id]));
      },
    })),
    ...LINE_PARTS.map(([id, label, words]): Row => ({ id: `part.${id}`, label, words: `sequence settings ${words}`, detail: 'Opens its settings', run: () => {
      select([]);
      showSetting(id);
    } })),
  ]);
}

// ---------------------------------------------------------------------------------------------------------------------
// The picture

const SHAPES: [aspect: string, label: string, words: string][] = [['9:16', 'Vertical 9:16', 'portrait reels shorts tiktok stories'], ['4:5', 'Feed 4:5', 'tall instagram facebook linkedin'], ['1:1', 'Square 1:1', 'instagram linkedin'], ['16:9', 'Wide 16:9', 'landscape youtube horizontal'], ['2:3', 'Pin 2:3', 'pinterest tall']];
const DETAIL = [[1, 'full'], [0.5, 'half'], [0.25, 'quarter']] as const;

export function picture(): Entry[] {
  const { width, height } = getSequence();
  const { quality, scopes, bypass } = useView.getState();
  const still = stillIn(getProject(), useStills.getState().assetId);
  return [
    ...under('Frame', MonitorCog, SHAPES.map(([aspect, label, words]): Row => {
      const [w, h] = aspect.split(':').map(Number) as [number, number];
      return { id: `shape.${aspect}`, label: `Make the frame ${label.toLowerCase()}`, words: `make it ${label} aspect ratio shape resize ${words}`, detail: w * height === h * width ? 'It is now' : undefined, run: () => void run('set_sequence', { aspect }) };
    })),
    ...under('Preview', Eye, [
      { id: 'preview.match-still', label: 'Match the clip to the still', detail: 'Gives it the brightness, contrast and colours of the kept frame.', words: 'reference still colour color match shot grade gallery apply same look', icon: Blend, blocked: whyNoMatch(still !== undefined, matchable(getSequence(), currentFrame(), selectedIds()).length), run: () => void matchToStill().catch(showError) },
      { id: 'preview.full', label: 'Full screen', words: 'fullscreen watch cinema large presentation', run: fullScreen },
      { id: 'preview.bypass', label: 'Without colour and effects', words: 'bypass before after compare original disable grade look', detail: bypass ? 'On now' : 'Off now', run: () => setView({ bypass: !bypass }) },
      ...SCOPE_KINDS.map((kind): Row => ({ id: `scope.${kind}`, label: `Scope: ${SCOPES[kind].name}`, words: 'scopes monitor measure levels colour color', icon: SquareActivity, detail: scopes.includes(kind) ? 'On now' : 'Off now', run: () => toggleScope(kind) })),
      ...DETAIL.map(([value, name]): Row => ({ id: `detail.${name}`, label: `Preview in ${name} detail`, words: 'playback resolution quality proxy faster smooth', icon: Gauge, detail: quality === value ? 'In use' : undefined, run: () => setView({ quality: value }) })),
      ...filmRows(),
    ]),
  ];
}
