/**
 * The document model. The editor UI, the AI agent, the preview renderer and the exporter all read and
 * write exactly these shapes, which is what keeps "what I see", "what the AI sees" and "what exports" the same.
 *
 * Units, everywhere:
 *  - timeline positions and lengths: integer FRAMES at the sequence frame rate
 *  - positions inside source media: SECONDS (float)
 *  - picture position: fraction of the canvas, measured from its centre (0,0 = centre, y grows downward)
 *  - picture sizes that must look the same in 9:16, 1:1 and 16:9 (type, strokes, blur): pixels at a 1080px short side
 *  - levels: decibels, 0 = unchanged, SILENCE_DB or lower = silent
 */
import type { AdStructure, Awareness, BeatRole } from './marketing/types';
import type { SavedTitle } from './shelf';
import type { TimelineFormat } from './timelines/foreign';

export const SCHEMA_VERSION = 1;
export const SILENCE_DB = -60;

// ---------------------------------------------------------------------------------------------------------------------
// Assets

/** A document is something to read: a brief, a script, a brand guide, a table. */
export type AssetKind = 'video' | 'audio' | 'image' | 'lut' | 'font' | 'document';
export type AssetStatus = 'uploading' | 'processing' | 'ready' | 'error' | 'offline';

/** What a piece of media is for. Set by the user or by AI tagging; the ad assembler uses it to pick footage. */
export type AssetRole =
  | 'product'
  | 'cutout'
  | 'logo'
  | 'talking-head'
  | 'broll'
  | 'testimonial'
  | 'screen-recording'
  | 'voiceover'
  | 'music'
  | 'sfx'
  | 'reference'
  | 'export';

/** Colours a person gives to files to find them again. What they stand for is up to them. No violet, which means made by AI. */
export const LABEL_COLORS = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'pink'] as const;
export type LabelColor = (typeof LABEL_COLORS)[number];

export interface AssetFiles {
  /** URL paths served by the media server. Absent until that derivative exists. */
  original?: string;
  /** Small, short-GOP H.264 used for scrubbing. */
  proxy?: string;
  /** Full-size, browser-decodable copy. Only made when the original is not decodable in a browser. */
  mezzanine?: string;
  /** 48 kHz stereo 16-bit WAV, like Premiere's conformed audio. */
  audio?: string;
  /** Waveform peaks, see peaks.ts. */
  peaks?: string;
  /** Sprite sheet of thumbnails. */
  thumbs?: string;
  poster?: string;
  /** Grayscale H.264 carrying the alpha channel of transparent video. */
  matte?: string;
}

export interface ThumbSheet {
  cols: number;
  rows: number;
  count: number;
  /** Seconds between tiles. */
  interval: number;
  width: number;
  height: number;
}

export interface GenerationInfo {
  provider: string;
  model: string;
  capability: string;
  prompt?: string;
  params?: Record<string, unknown>;
  costUsd?: number;
  jobId?: string;
  /** Assets this one was made from. */
  sourceAssetIds?: string[];
  /** Seconds by which everything in it comes later than in the recording it was made from, as measured. Services add a little silence, or lose some. */
  late?: number;
}

export interface Asset {
  id: string;
  kind: AssetKind;
  name: string;
  binId: string | null;
  status: AssetStatus;
  error?: string;
  createdAt: number;
  sizeBytes: number;
  mime: string;
  /** Seconds. 0 for stills. */
  duration: number;
  /** Display size, after rotation metadata is applied. */
  width: number;
  height: number;
  fps: number;
  /** What the timecode of the camera or the recorder says at its beginning, in seconds. Left out when the file has none. */
  startsAt?: number;
  /** What the clock said where it was filmed or photographed: 2026-12-12T10:15:00, or only the day. Left out when neither the file nor its name tells. */
  filmedAt?: string;
  hasVideo: boolean;
  hasAudio: boolean;
  /** How many channels its sound has. Left out when that is not known, as for files added before it was kept; those count as stereo. */
  channels?: number;
  hasAlpha: boolean;
  /** Goes round and round, as a moving GIF does. `duration` is one round, and a clip of it can be as long as one likes. */
  loops?: boolean;
  videoCodec?: string;
  audioCodec?: string;
  files: AssetFiles;
  thumbs?: ThumbSheet;
  /** Absolute path on disk when the file is linked rather than copied into the project. */
  linkedPath?: string;
  role?: AssetRole;
  tags: string[];
  /** One or two sentences describing the content, written by AI vision or the user. */
  description?: string;
  favorite?: boolean;
  label?: LabelColor;
  /** Integrated loudness in LUFS, measured at import. */
  loudness?: number;
  /** Whether somebody speaks in it. Known once it was listened to for its words, and false when there were none. */
  hasTranscript?: boolean;
  /** Scene cut times in seconds. */
  scenes?: number[];
  /** Quiet stretches measured from the audio, [start, end] in seconds. */
  silences?: [number, number][];
  /** The share of its seconds in which something has the pitch of a voice, 0 to 1. Wind, rain and traffic have none of it, speech has it nearly all the time, and music now and then. */
  voiced?: number;
  /** The same for the half minute that has most of it, in which one sentence of a long recording is found. */
  voicedMost?: number;
  /** Musical beat times in seconds. */
  beats?: number[];
  bpm?: number;
  /** How much goes on in the music at each of these beats, 0 to 100. */
  drive?: number[];
  /** How much its seconds are worth seeing, 0 to 100 for every `step` seconds: sharp, held calmly, and something moves. */
  worth?: {
    step: number;
    scores: number[];
    /** Where along its longer side something moves by itself, in percent. Null where that is nowhere, or in several places at once. */
    along?: (number | null)[];
  };
  /** What sounds alike in a piece of music, and where it really ends. */
  repeats?: Repeats;
  /** How a voice was recorded, for Studio voice. */
  voice?: VoiceSound;
  /** Everything that is said in it, divided by how loud it is. Empty when it is equally loud throughout. */
  levels?: SpokenLevel[];
  /** Subject position over time for auto-reframe, normalised 0..1 in the frame. */
  faces?: FaceTrack;
  ai?: GenerationInfo;
  rights?: MediaRights;
  /** Shows a person who does not exist or did not do this. Several platforms and laws want that disclosed. */
  syntheticPerson?: boolean;
  /** What a font file says about itself. */
  font?: FontFile;
  /** Stretches of the file that were given a name. */
  subclips?: Subclip[];
  /** Id of the hook or beat this is a take of. */
  filmedFor?: string;
  /** Where the small camera picture lies in a recording of a screen, a stream or a call. */
  inset?: Area;
  /** The place of a picture that was taken out of a layered file. */
  layer?: LayerPlace;
  /** Kept to compare shots with, see stills.ts. */
  still?: Still;
  /** What a picture looks like, so that words and other things can be placed on it. Left out for films, and until somebody has looked. */
  tones?: Tones;
}

/** What a picture looks like, see tones.ts. */
export interface Tones {
  /** The average colours of 8 by 8 equal parts, row by row, six digits each. Dashes where there is nothing to see. */
  colors: string;
  /** How much light and dark there is in each of them, one digit each: 0 is one plain tone. */
  busy: string;
  /** The one colour that is all around the edge. */
  ground?: string;
  /** What stands on that ground, or what there is to see in a see-through picture. */
  subject?: Area;
  /** Where one looks first in any other picture. */
  main?: Area;
  /** The colours in which a see-through picture ends, most used first, and which share of its outline each has. */
  rim?: { color: string; share: number }[];
}

/** A rectangle as fractions of what it lies in, from the top left. */
export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What a layer was in its file. With this the pictures of several layers can be put together again. */
export interface LayerPlace {
  /** The layered file. */
  fileId: string;
  /** Its number in the file. A higher one lies further up. */
  order: number;
  /** The numbers of the groups it is in. A picture of one of those shows it as well. */
  groups?: number[];
  /** The artboard it is on, when the file has several designs side by side. */
  board?: number;
  /** The part of the design, or of the artboard, that it takes up. */
  area: Area;
  /** Width of the design for one unit of its height. */
  aspect: number;
  opacity: number;
  blend: BlendMode;
  /** Switched off in the file. */
  off?: true;
}

/** What a shaky picture did, frame by frame. Whole numbers keep the project file small. */
export interface ShakeTrack {
  /** Width divided by height of the picture. */
  aspect: number;
  /** When each measured frame begins, in seconds of the file. */
  times: number[];
  /** How far the picture moved since the frame before, in hundred-thousandths of its width and of its height. */
  x: number[];
  y: number[];
  /** How far it turned since the frame before, in thousandths of a degree clockwise. */
  turn: number[];
  /** Positions in these lists where another shot begins. */
  cuts: number[];
}

/** Holds a shaky shot still. Nothing is rendered: every frame is only placed a little differently. */
export interface Steady {
  enabled: boolean;
  /** 0..1: how much of the movement is taken out. */
  strength: number;
  /** How much closer the picture is shown, so that its moving edges stay outside the frame. */
  zoom: number;
  /** The file it was measured on. With another file in the clip it does nothing. */
  assetId: string;
  shake: ShakeTrack;
}

/** A part of a file worth finding again. Seconds in the file. */
export interface Subclip {
  id: string;
  name: string;
  in: number;
  out: number;
}

/** What makes a picture a reference still. */
export interface Still {
  /** The frame of this project that it shows. Missing for a picture from elsewhere. */
  sequenceId?: string;
  frame?: number;
  /** What the footage in it measured without the titles over it: brightness, casts of blue and red in the dark, middle and bright parts, colourfulness. */
  colors?: { tones: number[]; casts: [blue: number, red: number][]; colour: number };
}

export interface FontFile {
  /** Files with the same family name are the weights and slants of one font. */
  family: string;
  weight: number;
  /** Set for a variable font, which covers every weight from `weight` up to this one. */
  maxWeight?: number;
  italic: boolean;
}

/** Where media came from and what it may be used for. */
export interface MediaRights {
  /** "Pexels", "Our own shoot", a creator's name. */
  source: string;
  author?: string;
  url?: string;
  license?: string;
  /** Anything that limits use, e.g. "not on TV", "TikTok only". */
  limits?: string;
  /** ISO date after which it may not be used. */
  expires?: string;
}

export interface FaceBox {
  x: number;
  y: number;
  w: number;
  h: number;
  /** How much the mouth is moving, 0..1. Tells who is speaking when there are several people. */
  talk?: number;
}

export interface FaceTrack {
  /** Seconds between samples. */
  interval: number;
  /** One entry per sample: largest-first boxes, centre x/y and size as fractions of the frame. Empty where nobody looked. */
  samples: FaceBox[][];
  /** The parts that were looked at, in seconds of the file. Left out: all of it. */
  ranges?: { start: number; end: number }[];
  /** The parts in which the mouth of somebody who is alone in the picture was watched as well. Older looks left that out. */
  mouths?: { start: number; end: number }[];
}

/** Two beats of a piece of music around which it sounds alike: what follows one can follow the other. Seconds in the file. */
export interface Repeat {
  a: number;
  /** Later than `a`, and exact enough that the beat goes on without a stumble. */
  b: number;
  /** How alike they sound: 1 is the same to every ear, below 0.7 the change can be heard. */
  likeness: number;
  /** How much of it is the very same sound, wave for wave, 0 to 1. A blend between two such places must not get louder in the middle. */
  same: number;
}

export interface Repeats {
  /** When the last sound has died away, and from when on it is so quiet that nobody misses the rest. Seconds in the file. */
  end: number;
  fades: number;
  /** Beats in a bar, 3 or 4, and the beat where a bar begins for the first time, seconds in the file. */
  bar: number;
  one: number;
  places: Repeat[];
}

/** How a voice was recorded. Levels are decibels next to the loudness of the recording, and -99 is nothing at all. */
export interface VoiceSound {
  /** The steady noise between the words: for every band of `NOISE_BANDS` how loud white noise as strong as this would be, dB of full scale. Empty when there was no moment without words. */
  noise: number[];
  /** Steps, wind and traffic, below any voice. */
  rumble: number;
  /** The tone of mains current, its pitch and how loud it is to an ear, when there is one. */
  hum?: { hz: number; level: number };
  /** How loud the S sounds get. */
  sharp: number;
  /** What the room still makes of a word a seventh of a second after it ended. */
  room: number;
  /** Quiet and loud words. */
  quiet: number;
  loud: number;
}

/** A passage of a recording that is spoken at one loudness, in seconds of the file. */
export interface SpokenLevel {
  from: number;
  to: number;
  /** Decibels that bring it to the usual loudness of the recording. */
  by: number;
}

export interface Bin {
  id: string;
  name: string;
  parentId: string | null;
}

/** What a search in the library asks for besides words. */
export interface MediaFilter {
  kind?: AssetKind;
  role?: AssetRole;
  label?: LabelColor;
  use?: 'used' | 'unused';
  ai?: boolean;
  favorite?: boolean;
  /** Failed, missing, or no longer allowed to be used. */
  trouble?: boolean;
}

/** A search worth keeping. It always shows what fits at the moment, like a folder that fills itself. */
export interface SavedSearch {
  id: string;
  name: string;
  /** Words from names, tags and descriptions. */
  query: string;
  filter: MediaFilter;
  /** Only in this folder and below it. */
  binId?: string;
}

export interface TranscriptWord {
  text: string;
  /** Seconds in the source media. */
  start: number;
  end: number;
  speaker?: string;
  confidence?: number;
}

export interface Transcript {
  assetId: string;
  language: string;
  provider: string;
  words: TranscriptWord[];
  /** What is heard between the words, such as a laugh, see reactions.ts. Measured whenever a project is opened and not stored. Missing until then. */
  reactions?: { start: number; end: number }[];
}

// ---------------------------------------------------------------------------------------------------------------------
// Animation

export type EaseName = 'linear' | 'in' | 'out' | 'inOut' | 'hold' | 'back' | 'bounce' | 'elastic' | 'expo';
export type Ease = EaseName | [x1: number, y1: number, x2: number, y2: number];

export interface Keyframe {
  /** Frames from the clip's first frame. */
  t: number;
  v: number;
  /** Shape of the move from this keyframe to the next. */
  ease: Ease;
  /** Found by looking at the film instead of set by hand. A path of such points is moved as a whole. */
  seen?: true;
}

/** Keyed by property path, e.g. "transform.scale", "opacity", "audio.volume", "effects.<effectId>.<param>". */
export type KeyframeMap = Record<string, Keyframe[]>;

export interface MotionRef {
  /** Motion preset id, see motion.ts. */
  id: string;
  /** Frames. For loops this is the period. */
  duration: number;
  /** 0..2, 1 = as designed. */
  strength: number;
  /** Only on camera moves of a clip that was cut: how far the move has come at the first and the last frame of this piece (0..1), and the seconds that all of it takes. */
  part?: { from: number; to: number; seconds: number };
}

// ---------------------------------------------------------------------------------------------------------------------
// Picture

export type Fit = 'cover' | 'contain' | 'stretch' | 'none';

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'add'
  | 'subtract'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export interface Transform {
  /** Canvas fraction from centre: 0 = centred, 0.5 = centre of the clip sits on the right edge. */
  x: number;
  y: number;
  /** 1 = the size given by `fit`. */
  scale: number;
  /** Extra per-axis stretch, normally 1. */
  scaleX: number;
  scaleY: number;
  /** Degrees clockwise. */
  rotation: number;
  /** Pivot inside the clip, 0..1. */
  anchorX: number;
  anchorY: number;
  flipX: boolean;
  flipY: boolean;
}

/** Fractions of the source trimmed from each side. */
export interface Crop {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A point of a mask that was drawn by hand, as fractions of the mask's own box from its middle. The outline bends through a round one. */
export interface MaskPoint {
  x: number;
  y: number;
  round?: boolean;
}

export interface Mask {
  shape: 'none' | 'rect' | 'ellipse' | 'linear' | 'path';
  /** The outline of a "path", in order around it. */
  path?: MaskPoint[];
  /** Centre and size as fractions of the clip's own box. */
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  /** 0..1 */
  feather: number;
  /** Corner rounding for rect, 0..1 */
  radius: number;
  invert: boolean;
}

/**
 * A clip that is only seen through the layer on the track right above it, which is not shown by itself then. "shape": where that layer is; "around":
 * everywhere but there; "bright" and "dark": by how light it is. Where nothing lies above, all of the clip shows.
 */
export type Inside = 'shape' | 'around' | 'bright' | 'dark';

/** A place in the frame, as fractions from its centre, y down. */
export interface FramePoint {
  x: number;
  y: number;
}

/** Something flat in the picture that a clip lies on, such as the screen of a phone. It takes the place of the frame: the clip is fitted into it and moves in it. */
export interface Surface {
  /** From the top left, clockwise, as somebody would see it who holds it upright. */
  corners: FramePoint[];
  /** Width for one unit of height, seen straight from the front. */
  aspect: number;
}

export interface ChromaKey {
  enabled: boolean;
  color: string;
  /** 0..1, how far from the key colour still counts as background. */
  similarity: number;
  /** 0..1, softness of the edge. */
  smoothness: number;
  /** 0..1, removes the key colour bouncing onto the subject. */
  spill: number;
}

export interface Wheel {
  /** Colour push per channel, -1..1. */
  r: number;
  g: number;
  b: number;
  /** Overall level, -1..1. */
  y: number;
}

export type CurvePoint = [x: number, y: number];

export interface Curves {
  master: CurvePoint[];
  r: CurvePoint[];
  g: CurvePoint[];
  b: CurvePoint[];
}

/** Adjusts one hue range only, like an HSL secondary. */
export interface HueBand {
  id: string;
  /** Centre hue in degrees and half-width of the selected range. */
  hue: number;
  range: number;
  hueShift: number;
  /** -1..1 */
  saturation: number;
  luminance: number;
}

/** A colour that the look, saturation, wheels, curves and hues leave alone, such as that of a product. Light and white balance still count for it. */
export interface KeptColor {
  /** As it is in the file, before any grading. */
  color: string;
  /** 0..1, how much that is like it stays as well. */
  range: number;
  /** 0..1, how softly that ends. */
  softness: number;
  /** What it is in truth. Its tone is moved there; how light it is still comes from the scene. Left out: as it was filmed. */
  as?: string;
}

export interface ColorGrade {
  enabled: boolean;
  /** Stops, -3..3 */
  exposure: number;
  /** All of the following -1..1, 0 = neutral. */
  contrast: number;
  highlights: number;
  shadows: number;
  whites: number;
  blacks: number;
  temperature: number;
  tint: number;
  vibrance: number;
  saturation: number;
  /** Degrees. */
  hue: number;
  lift: Wheel;
  gamma: Wheel;
  gain: Wheel;
  curves: Curves;
  bands: HueBand[];
  keep?: KeptColor[];
  /** Built-in look id (see looks.ts) or the id of an imported .cube asset. */
  lut: string | null;
  lutMix: number;
}

export interface Effect {
  id: string;
  /** Effect type id, see effects.ts. */
  type: string;
  enabled: boolean;
  params: Record<string, number | string | boolean>;
}

export interface Transition {
  /** Transition type id, see transitions.ts. */
  type: string;
  /** Frames. */
  duration: number;
  /** Where the transition sits relative to the cut. */
  align: 'center' | 'start' | 'end';
  ease: Ease;
  params: Record<string, number | string | boolean>;
  /** Between two sounds: how much they are the same wave there, 0 to 1. Two equal waves at equal power would be too loud in the middle. */
  same?: number;
}

/** What fills the canvas behind a clip that does not cover it. */
export interface Backdrop {
  /** `edges`: the border of the picture goes on to the border of the canvas. On a photo with a plain ground nobody sees where it ends. */
  type: 'none' | 'blur' | 'color' | 'edges';
  color: string;
  /** Blur radius in reference pixels. */
  blur: number;
  dim: number;
}

export interface Shadow {
  enabled: boolean;
  color: string;
  blur: number;
  x: number;
  y: number;
}

export interface Stroke {
  color: string;
  width: number;
}

// ---------------------------------------------------------------------------------------------------------------------
// Text, captions, shapes

export interface TextStyle {
  font: string;
  weight: number;
  italic: boolean;
  /** Pixels at a 1080px short side. */
  size: number;
  lineHeight: number;
  /** Thousandths of an em, as in design tools. */
  tracking: number;
  align: 'left' | 'center' | 'right';
  uppercase: boolean;
  fill: string;
  /** Second colour for a vertical gradient fill. */
  fillTo?: string;
  stroke: Stroke;
  shadow: Shadow;
  box: {
    mode: 'none' | 'block' | 'line';
    color: string;
    padX: number;
    padY: number;
    radius: number;
  };
  /** Style of words wrapped in *asterisks* in titles, and of emphasised caption words. */
  accent: string;
}

export interface TextContent {
  /** Newlines allowed. *Asterisks* mark accent words. */
  text: string;
  /** Wrap width as a fraction of canvas width. */
  width: number;
  style: TextStyle;
  /** Id of the style of the project (Project.textStyles) this title goes along with. */
  follows?: string;
  /** The point of its box that stays at x and y however long the words are, as fractions from the top left corner. Left out, the middle. */
  pin?: [x: number, y: number];
  /** The room it was given: how large its letters get at most, and the part of the frame's height it may take. Longer words are set smaller. */
  room?: { size: number; height: number };
  /** What a table writes here in every copy, such as "Only {Price}". The title itself keeps its own words. See fill.ts. */
  pattern?: string;
}

/**
 * How titles look, under a name such as "Big hook". Those that follow it change with its letters and its movement, in every timeline. Its
 * words, place and size are only what a new title begins with: every title keeps its own.
 */
export interface TitleStyle extends SavedTitle {
  id: string;
  name: string;
}

export type CaptionAnimation =
  | 'none' // whole phrase appears
  | 'highlight' // whole phrase, spoken word changes colour
  | 'box' // whole phrase, box slides to the spoken word
  | 'pop' // spoken word scales up
  | 'karaoke' // whole phrase, dimmed; words light up as they are spoken and stay lit
  | 'reveal' // words appear as they are spoken
  | 'single'; // one word at a time

export interface CaptionStyle extends TextStyle {
  preset: string;
  animation: CaptionAnimation;
  activeColor: string;
  activeBox: string;
  /** Words per caption when generated. */
  maxWords: number;
  maxLines: number;
  /** Vertical centre as a canvas fraction from centre. */
  y: number;
  width: number;
  /** Every caption takes the colour of the person who says it. */
  speakerColors?: boolean;
}

export interface CaptionWord {
  text: string;
  /** Seconds from the start of the caption clip. */
  start: number;
  end: number;
  emphasis?: boolean;
  /** "assetId:word number" in the transcript it came from, so a correction can be kept for next time. */
  ref?: string;
  /** The transcriber was not sure of this word. */
  unsure?: boolean;
  /** Written with stars while the project's bleep is on. */
  bleep?: boolean;
  /** Drawn above the caption from the moment this word is said. */
  emoji?: string;
  /** Seconds by which somebody moved its beginning away from where the transcript has it, for when the captions are made again. */
  moved?: number;
}

export interface CaptionContent {
  words: CaptionWord[];
  /** Overrides on top of the track's caption style. */
  style: Partial<CaptionStyle>;
  /** Person id of who says it. */
  speaker?: string;
  /** Somebody wrote it where the transcript has nothing. New captions leave it there, as long as nobody is known to speak at that moment. */
  byHand?: true;
}

/** Marks drawn by hand, see drawn.ts. */
export type DrawnShape =
  | 'drawn-arrow' | 'curved-arrow' | 'looped-arrow' | 'circled' | 'boxed' | 'brackets' | 'underline' | 'double-underline' | 'squiggle'
  | 'cross' | 'tick' | 'highlighter' | 'scribble' | 'sparks' | 'burst';

export interface ShapeContent {
  shape: 'rect' | 'ellipse' | 'triangle' | 'line' | 'arrow' | 'star' | 'progress' | 'route' | DrawnShape;
  /** Size as a fraction of canvas width / height. */
  width: number;
  height: number;
  fill: string;
  fillTo?: string;
  stroke: Stroke;
  /** Corner radius in reference pixels. */
  radius: number;
  /** The rest is only for marks drawn by hand and for routes. Thickness of the line in reference pixels. */
  thickness?: number;
  /** How much of the drawing is done, 0 to 1. */
  drawn?: number;
  /** Another number is another try by the same hand: a slightly different line. */
  hand?: number;
  /** The line trembles, as in a film drawn picture by picture. */
  alive?: boolean;
  /** Only for a "route". */
  route?: RouteContent;
}

/** A way over a map or a photo, and what travels along it. */
export interface RouteContent {
  /** In the order they are reached, as fractions of the shape's box from its top left corner. */
  places: { x: number; y: number }[];
  /** Between two places the line is bent softly, straight, or an arch as flights are drawn. */
  way: 'curved' | 'straight' | 'arch';
  line: 'solid' | 'dashed' | 'dotted';
  /** A dot at every place the line has reached. */
  stops: boolean;
  /** What is still ahead can be seen faintly from the start. */
  ahead: boolean;
  /** Travels at the head of the line. */
  traveller: 'none' | 'dot' | 'plane' | 'car' | 'train' | 'boat' | 'pin';
}

export type CardValue = string | number | boolean | null;

/** A ready-made graphic: a comment, a review, a countdown. */
export interface CardContent {
  /** Id in the table of templates (cards/), which also says what the fields mean and what a missing one stands for. */
  template: string;
  fields: Record<string, CardValue>;
  /** Fraction of the canvas width. The height follows from what is written on it. */
  width: number;
}

// ---------------------------------------------------------------------------------------------------------------------
// Audio

export interface ClipAudio {
  /** dB */
  volume: number;
  /** -1..1 */
  pan: number;
  /** left/right plays that one side in both ears, for a voice recorded on a single channel. mono mixes both. */
  channels: 'stereo' | 'left' | 'right' | 'mono';
  muted: boolean;
  /** Frames. */
  fadeIn: number;
  fadeOut: number;
  /** dB gains of a fixed three-band EQ: 120 Hz shelf, 1.8 kHz bell, 7 kHz shelf. */
  eqLow: number;
  eqMid: number;
  eqHigh: number;
  /** Hz, 0 = off. */
  highpass: number;
  /** 0..1 voice compressor amount. */
  compress: number;
  /** Repair of a voice, 0..1 each: sharp S sounds, the hum of mains current, the echo of a room. `highpass` takes care of rumble. */
  deEss?: number;
  deHum?: number;
  /** Pitch of the hum in Hz: 50 in most of the world, 60 in the Americas. */
  humHz?: number;
  deReverb?: number;
  /** Less of the steady noise that was measured in the recording (`Asset.voice`), 0..1: 24 dB at 1. */
  deNoise?: number;
  /** Every passage of the recording is brought to its usual loudness (`Asset.levels`), before anything else is done to the sound. */
  even?: boolean;
  /** The volume that "Balance everything" has set, and the recording it did that for. As long as both are the same, nothing else that sets volumes by itself changes it. */
  balanced?: { assetId: string; volume: number };
  /** Studio voice is on: what it set, what was there before, and the recording it listened to. */
  studio?: { assetId: string; set: StudioSettings; before: StudioSettings };
  /** The volume at which it only lies under a voice that speaks for it, as with an interpreter. What is said here counts again once it is turned up past that. */
  under?: number;
}

/** Everything Studio voice sets. */
export type StudioSettings = Required<Pick<ClipAudio, 'highpass' | 'deHum' | 'humHz' | 'deNoise' | 'deReverb' | 'deEss' | 'compress' | 'volume'>> & Pick<ClipAudio, 'even'>;

export interface Ducking {
  enabled: boolean;
  /** dB of reduction while voices are speaking. */
  amount: number;
  /** Seconds. */
  attack: number;
  release: number;
}

// ---------------------------------------------------------------------------------------------------------------------
// Timeline

export type ClipKind = 'video' | 'image' | 'audio' | 'text' | 'shape' | 'solid' | 'adjustment' | 'caption' | 'sequence' | 'card';

export interface SpeedPoint {
  /** 0..1 through the clip. */
  t: number;
  speed: number;
}

/** One of the versions a clip can be switched between. */
export interface ClipTake {
  assetId: string;
  /** The second of its file in which all takes of the clip show the same moment. Can lie before the beginning. */
  at: number;
  /** Only while a clip shows it that it is too short for: how long the clip was before, and how long with it, in frames. */
  short?: { was: number; is: number };
}

export interface Clip {
  id: string;
  kind: ClipKind;
  name: string;
  /** First frame on the timeline. */
  start: number;
  /** Length in frames. */
  duration: number;
  enabled: boolean;

  assetId?: string;
  /** For nested sequences. */
  sequenceId?: string;
  /** Seconds into the source where the used range begins (its earliest point, also when reversed). */
  sourceIn: number;
  /** Playback rate. 0 = freeze frame. */
  speed: number;
  reversed: boolean;
  /** When present, replaces `speed` with a curve. */
  ramp?: SpeedPoint[];
  preservePitch: boolean;
  /** Only on a sound: it begins again when its file is over, and for so many seconds the end of one round lies over the beginning of the next. */
  loop?: number;

  fit: Fit;
  transform: Transform;
  crop: Crop;
  opacity: number;
  blend: BlendMode;
  /** Corner radius in reference pixels. */
  radius: number;
  stroke: Stroke;
  shadow: Shadow;
  mask: Mask;
  inside?: Inside;
  surface?: Surface;
  key: ChromaKey;
  backdrop: Backdrop;
  color: ColorGrade;
  effects: Effect[];
  keyframes: KeyframeMap;
  /** Only on video clips. */
  steady?: Steady;
  motionIn?: MotionRef;
  motionOut?: MotionRef;
  motionLoop?: MotionRef;
  /** Blend from the previous touching clip, or from nothing when there is none. */
  transitionIn?: Transition;
  /** Only used when no clip touches this one's end. */
  transitionOut?: Transition;

  audio: ClipAudio;

  text?: TextContent;
  shape?: ShapeContent;
  /** Solid colour, or the colour a fresh placeholder shows. */
  fill?: string;
  caption?: CaptionContent;
  card?: CardContent;

  /**
   * Where a product, a logo, a button or a line was put when its shot was arranged. While all of them still stand there the shot is arranged again by
   * itself, when its words, its frame or the captions change. `full` is the size that letters had before they made room for something, so that they can
   * grow again. See commands/stage.ts.
   */
  seat?: { x: number; y: number; scale: number; width?: number; size?: number; full?: number };
  /**
   * Only on the headline of a clip cut from a recording: the height the app found for it where one picture fills the frame. One that stands
   * anywhere else was moved by somebody and stays there. See commands/seam.ts.
   */
  headlineAt?: number;

  /** Clips sharing a linkId move, trim and split together (picture and its detached sound). */
  linkId?: string;
  groupId?: string;
  /** Job for the generation that will fill this clip. */
  pendingJobId?: string;
  /**
   * Only while that is being made: `sourceIn` and `speed` are already meant for it. `seconds` is the length it was ordered in, when all of it has to
   * play in the time of this clip, however long it turns out.
   */
  timed?: { seconds?: number };
  /** Other versions of its shot or its line that stay with a clip, the one it shows among them. An export only knows that one. See alternates.ts. */
  takes?: ClipTake[];
  /** Only on a voice that speaks for somebody else, as in a translated video. */
  line?: SpokenLine;
  /** Story beat, used by variants and Creative QA. */
  beat?: BeatRole;
  /** It belongs to the film, although it is seen or heard at the same time as the end card that was put there. See commands/endCard.ts. */
  ofFilm?: true;
  /** The column of a table whose picture takes this one's place, or whose colour a card or a shape gets, see fill_table. */
  column?: string;
  /** Only on a title: what was cut out of the picture below it, to stand in front of these words. See behind.ts. */
  behind?: CutOut[];
  /** Only on a clip that stands in front of a title. It shows part of the clip below, so it moves by the clock of that one. */
  front?: FrontOf;
  /** Who made it. The timeline marks AI work so a person can always see what was touched. */
  origin: 'human' | 'ai';
  note?: string;
}

/** A line that is said in place of the one somebody really said. See dub.ts. */
export interface SpokenLine {
  original: string;
  /** What is said now. */
  text: string;
  speaker?: string;
  /** How long the original took. */
  seconds: number;
}

/** A see-through file, and what of another file is cut out in it. All times are seconds of that other file. */
export interface CutOut {
  assetId: string;
  /** The file it was cut out of. */
  of: string;
  /** Where the see-through file begins. */
  at: number;
  /** The part that was cut out. The see-through file can be longer than that, and is empty there. */
  start: number;
  end: number;
}

export interface FrontOf {
  /** Frames of the clip below that have passed when this one begins. */
  into: number;
  /** Length of the clip below in frames. */
  length: number;
}

export type TrackRole ='main' | 'broll' | 'overlay' | 'captions' | 'voice' | 'music' | 'sfx';

export interface Track {
  id: string;
  kind: 'video' | 'audio';
  name: string;
  role?: TrackRole;
  /** Sorted by start, never overlapping. */
  clips: Clip[];
  muted: boolean;
  solo: boolean;
  hidden: boolean;
  /** Nobody can edit it. */
  locked: boolean;
  /** The AI cannot edit it; a person can. */
  aiLocked: boolean;
  /** Receives what is added without naming a track. At most one for picture and one for sound. */
  target?: boolean;
  height: number;
  volume: number;
  pan: number;
  duck: Ducking;
  /** The sound group it plays into, when somebody chose one. Left out, that is the one for what lies on it. */
  bus?: string;
  captionStyle?: CaptionStyle;
  /**
   * Where the look of the captions has them, and where they were put instead to be clear of faces. While they still stand there, nobody has chosen
   * another place. `kept`: somebody chose the place in the look itself, so they stay there, also in front of a face.
   */
  captionSeat?: { wish: number; y: number; kept?: true };
}

/**
 * A sound group: tracks that are heard as one, such as all voices. They play into it, and it plays into the whole, with the settings a clip has too.
 * Noise and room are taken out of every recording in it on its own, all the rest is done to the sum. See buses.ts.
 */
export interface Bus extends Required<Pick<ClipAudio, 'volume' | 'pan' | 'muted' | 'highpass' | 'deHum' | 'humHz' | 'deNoise' | 'deReverb' | 'deEss' | 'eqLow' | 'eqMid' | 'eqHigh' | 'compress'>> {
  /** "voice", "music" and "effects" are always there. */
  id: string;
  name: string;
  solo: boolean;
}

export interface Marker {
  id: string;
  /** Frame. */
  at: number;
  duration: number;
  name: string;
  color: string;
  kind: 'note' | 'chapter' | 'beat' | 'todo' | 'feedback';
  /** Only with the kind "feedback", whose words stand here and never in `name`: see notes.ts. */
  feedback?: Feedback;
}

/** A remark about a moment of the video, made here or on a page that was sent to somebody. */
export interface Feedback {
  text: string;
  /** Who wrote it. Empty: the person at this computer, or with `ai` the copilot. */
  by: string;
  ai?: boolean;
  /** Milliseconds. */
  at: number;
  /** The spot in the picture it is about, as fractions of the frame from its centre, y down. */
  x?: number;
  y?: number;
  done?: boolean;
  answers?: Pick<Feedback, 'text' | 'by' | 'ai' | 'at'>[];
  /** The page and the note on it. Only then the words are those of somebody else. */
  from?: string;
  /** Seconds in the file they watched. */
  seen?: number;
  /** What it was about has been cut out since. The marker stands where that was. */
  gone?: boolean;
}

/** What somebody said about a whole video on a page that was sent to them. */
export interface Verdict {
  ok: boolean;
  by: string;
  at: number;
  pageId: string;
  /** Tells two people with the same name apart. */
  reader: string;
}

export interface VariantTag {
  angleId?: string;
  hookId?: string;
  scriptId?: string;
  ctaId?: string;
  aspect: string;
  version: number;
  /** Sequence this was made from. */
  parentId?: string;
}

/** Short signs of what went into one part of an ad. The same sign, the same thing. */
export type BuiltPart = Record<'words' | 'voices' | 'pictures' | 'brand', string>;

/** What an ad was made from. Music and captions are null when it was made without them. */
export interface BuiltFrom {
  opening: BuiltPart;
  body: BuiltPart;
  music: string | null;
  captions: string | null;
}

/** What has to do with the shape of the frame: where something stands, how large it is, which part of a picture is seen, and whether it is seen at all. */
export type Layout = 'place' | 'size' | 'view' | 'shown';
/** When somebody has last put a thing somewhere else, made it larger, and so on. */
export interface Put extends Partial<Record<Layout, number>> {
  /** It came along with what was copied from another timeline of the same shape, so it is no work that was done here. */
  taken?: true;
}

/** When the opening of a timeline and what comes after it were changed last. What another one of this shape has taken over has the same number there. */
export interface Edition {
  opening?: number;
  body?: number;
  /** Of the last change that was about nothing but the end card. One card that went into many videos has the same number in all of them. */
  card?: number;
}

/** On a timeline that the app put together by itself, see built.ts. */
export interface Built {
  /** Where somebody has changed it since. `card`: nothing but the end card. */
  worked?: { opening?: true; body?: true; card?: true };
  /** It holds work that was done in another timeline, perhaps only its end card. Taking that over again loses nothing, making it from the plan does. */
  handed?: true | 'card';
  /** The edition of what it was made from that is in it. */
  took?: Edition;
  from?: BuiltFrom;
  /** Only on a clip that was cut from a recording: the part of it that it shows, and what somebody has changed since. See clipWork.ts. */
  clip?: { moment: string; work: ClipWork[]; /** The finished cut it was taken from. */ cut?: string };
}

/** What can be somebody's work on a clip that the app has made. What they have added is seen on the timeline. */
export type ClipWork = 'cuts' | 'framing' | 'colour' | 'sound' | 'music' | 'headline' | 'captions' | 'words';

export interface PostText {
  title: string;
  text: string;
}

/** What a small moving graphic was laid out from, so that it can be laid out again with other words. */
export interface SceneOrigin {
  /** The ready one (readyScenes.ts), or "own" for one that was described. */
  id: string;
  /** Its colours and fonts. */
  look?: { light: string; dark: string; accent: string; heading: string; headingWeight?: number; body: string };
  /** Where words could stand, clear of the captions and of the buttons of the apps: pixels from the middle of a frame whose short side is 1080. */
  clear?: { left: number; right: number; top: number; bottom: number };
  /** The video begins with it: what covers the picture is there from the first frame, and does not come in over it. */
  first?: boolean;
}

export interface Sequence {
  id: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  background: string;
  /** Video tracks are stacked in array order, first = bottom. Audio tracks follow in display order. */
  tracks: Track[];
  /** Nobody has chosen its shape and rate yet, so it takes those of its first shot. See commands/firstShot.ts. */
  asShot?: true;
  /** The main track never has a hole: it closes up after every edit. See closed.ts. */
  closedUp?: boolean;
  markers: Marker[];
  /** Export/loop range in frames. */
  inPoint: number | null;
  outPoint: number | null;
  createdAt: number;
  /** Target loudness for the master bus, LUFS. */
  loudness: number;
  masterVolume: number;
  /** Sound groups that somebody set or made. */
  buses?: Bus[];
  variant?: VariantTag;
  /** Placement id (platforms.ts) whose safe zone is shown and checked. */
  placement?: string;
  /** Platforms whose buttons are kept clear of besides those the video is for, because it goes there as well. */
  clearOf?: string[];
  /** Set when somebody said so. Left out, it goes by what the project is for: see runsAsAd in safe.ts. */
  runsAs?: 'ad' | 'post';
  /** What to write beside the video when it is posted, by platform: "tiktok", "instagram", "youtube", "podcast"… */
  posts?: Record<string, PostText>;
  /** Which episode of a podcast it is. */
  episode?: { number?: number; season?: number };
  /** The sequence this one was copied from. */
  madeFrom?: string;
  /** Left out when somebody made it by hand, and on what was built before this was noted. */
  built?: Built;
  /** Noted from when there are other versions of it, so that the app can say which of them do not have the last changes. */
  edition?: Edition;
  /** What somebody has put where, by the ids of clips and of the track of the captions. When it is made anew they are put there again, see putByHand.ts. */
  put?: Record<string, Put>;
  /** The file that the app has laid under all of a clip as its music, see bed.ts. */
  bed?: string;
  /** The kind of file it was opened from, when it was made in another program. */
  cameFrom?: TimelineFormat;
  /** Only on a small moving graphic. Its last picture stays while its clip goes on. */
  scene?: SceneOrigin;
  /** What it was translated into, as a code such as "de". Left out, it is in the language it was made in. */
  language?: string;
  /** What a row of a table put into this copy, by the name of the field in the original. */
  row?: Record<string, string>;
  /** What the people it was shown to said last, one entry for each of them. */
  verdicts?: Verdict[];
  cover?: Cover;
}

/** The picture that stands for a video before somebody plays it. The export writes it beside the video. */
export interface Cover {
  /** Frame of the timeline. After an edit it is where that moment is then. */
  at: number;
  /** The moment is not in the video any more. `at` is where it was. */
  gone?: true;
  title?: CoverTitle;
  /** With the texts and graphics that the video shows at that moment. */
  words?: true;
}

/** Words that are only on the cover. The middle of the text as fractions from the middle of the frame, y down. */
export interface CoverTitle {
  text: TextContent;
  x: number;
  y: number;
}

/** Just enough of a clip to find a moment of it again. What is left out has its starting value. */
export interface Trace extends Pick<Clip, 'id' | 'start' | 'duration'>, Partial<Pick<Clip, 'sourceIn' | 'speed' | 'reversed' | 'ramp'>> {
  /** The file or the timeline it shows. */
  of?: string;
  /** 0 for the story itself, more for what lies over it or runs under it. */
  rank?: number;
}

/** The cut as it was when a file was made from it. */
export interface Footprint {
  fps: number;
  /** The first frame of the timeline that is in the file, and the first that is not any more. */
  from: number;
  to: number;
  clips: Trace[];
}

export interface SharedVideo {
  /** All that the page says about where it comes from. */
  id: string;
  name: string;
  sequenceId: string;
  footprint?: Footprint;
}

/** A page that was made for somebody to watch and to write on, kept so that what comes back finds its place. */
export interface SharedPage {
  id: string;
  title: string;
  at: number;
  videos: SharedVideo[];
  /** Who sent something back, and what they said about all of it. */
  answers?: { reader: string; by: string; at: number; words: string }[];
}

// ---------------------------------------------------------------------------------------------------------------------
// Brand and the two studios

export interface Spelling {
  heard: string;
  write: string;
}

/** The look of captions that are still to be made. */
export interface CaptionChoice {
  /** One of the ready-made styles. */
  captionPreset: string;
  /** A look of its own. It goes before the preset, which then only says what it began as. */
  captionStyle?: CaptionStyle;
}

/** How the headline of a clip looks, where it stands and how long it stays. What is left out goes by the brand kit and by the picture. See headlines.ts. */
export interface HeadlineLook {
  /** One of the ready-made looks. Left out: the one that suits the brand kit. */
  look?: string;
  /** Letters and movement of its own, such as those of a saved title. They go before the ready-made look. */
  own?: Pick<SavedTitle, 'width' | 'style' | 'in' | 'out' | 'loop'>;
  /** Pixels of a frame whose short side is 1080. Long headlines are set smaller than that. */
  size?: number;
  /** Its middle, as a fraction of the frame from the centre. Left out: near the top, clear of faces. */
  y?: number;
  /** Seconds it is shown. Null: to the end. Left out: the first four. */
  seconds?: number | null;
}

export interface BrandKit extends CaptionChoice {
  name: string;
  logoAssetId: string | null;
  colors: string[];
  headingFont: string;
  /** How heavy headings are, 100 to 900. Left out, every style is as heavy as it is meant. */
  headingWeight?: number;
  bodyFont: string;
  /** How the brand talks, in the owner's words. */
  tone: string;
  /** Words and claims never to use. */
  avoid: string[];
  /** Names the transcriber gets wrong, and how to write them. */
  spellings: Spelling[];
  website: string;
  voiceId: string | null;
  /** The podcast of this brand, when it has one. */
  show?: Show;
  /** What somebody corrected or decided. In a project for a client most of it is kept with the client. See lessons.ts. */
  learned?: Lesson[];
}

/** What a podcast is called, for the sound files of its episodes. */
export interface Show {
  name: string;
  /** Who makes it. */
  by: string;
  /** The square picture that apps show for it. */
  artAssetId: string | null;
}

export interface Lesson {
  id: string;
  /** One sentence, such as "Never say cheap". */
  text: string;
  at: number;
  /** It came with a file, and nobody here has agreed to it yet. */
  unasked?: true;
}

export interface Audience {
  id: string;
  name: string;
  pains: string[];
  desires: string[];
  /** Phrases these people actually use. */
  language: string[];
  awareness: Awareness;
}

export interface ProofPoint {
  id: string;
  kind: 'testimonial' | 'stat' | 'award' | 'study' | 'press' | 'guarantee';
  text: string;
  source: string;
}

export interface Product {
  name: string;
  /** What people call it in the middle of a sentence: "the Halden pan", not the full shop title. */
  callIt: string;
  url: string;
  category: string;
  description: string;
  price: string;
  offer: string;
  /** What people buy it for on a date, and until when they can order: "Christmas, last orders 18 December". */
  occasion?: string;
  benefits: string[];
  features: string[];
  objections: string[];
  proof: ProofPoint[];
  audiences: Audience[];
  competitors: string[];
  imageAssetIds: string[];
}

export interface AdAngle {
  id: string;
  /** Angle id in the marketing library. */
  patternId: string;
  title: string;
  /** The argument for this product, one or two sentences. */
  premise: string;
  audienceId: string | null;
  awareness: Awareness;
  proof: string;
  picked: boolean;
  origin: 'human' | 'ai';
}

export interface VoicePart {
  assetId: string;
  /** Seconds in the file. */
  start: number;
  end: number;
}

export interface AdHook {
  id: string;
  /** AdAngle id. */
  angleId: string | null;
  /** Hook pattern id in the marketing library. */
  patternId: string | null;
  verbal: string;
  onScreen: string;
  visual: string;
  shotId: string | null;
  /** 0..100 */
  score: number | null;
  scoreNote: string;
  picked: boolean;
  /** The hook's own opening shot and voice take, so every variant really opens differently. The same file in both: the line is spoken in the shot. */
  assetId: string | null;
  sourceIn: number;
  /** Where the line ends in a shot in which it is spoken. */
  sourceOut?: number | null;
  /** Where the next words begin in that shot. It never goes on until there. */
  sourceNext?: number | null;
  voAssetId: string | null;
  /** The part of the voice recording that says the line, when the recording holds more. It counts only for the file it names. */
  voPart?: VoicePart | null;
  jobId: string | null;
  /** Its words were changed while something was being made for it. A voice that says the old ones is not taken. */
  rewritten?: boolean;
  origin: 'human' | 'ai';
}

export type BeatSource = 'footage' | 'product' | 'ai-image' | 'ai-video' | 'stock' | 'avatar' | 'text';

export interface ScriptBeat {
  id: string;
  role: BeatRole;
  name: string;
  vo: string;
  overlay: string;
  /** On the last beat: the words on the button. Left out, they are chosen when the ad is built, see ask.ts. Empty for no button. */
  button?: string;
  /** A review from the product, by its id: it stands on a card, in the customer's own words, and the text on screen is the small line under the name. */
  review?: string | null;
  /** What we see, written so it can be filmed or generated. */
  visual: string;
  shotId: string | null;
  seconds: number;
  source: BeatSource;
  /** Chosen or generated picture. The same file as the voice: the line is spoken in the shot. */
  assetId: string | null;
  sourceIn: number;
  /** Where the line ends in a shot in which it is spoken. */
  sourceOut?: number | null;
  /** Where the next words begin in that shot. It never goes on until there. */
  sourceNext?: number | null;
  voAssetId: string | null;
  /** The part of the voice recording that says the line, when the recording holds more. It counts only for the file it names. */
  voPart?: VoicePart | null;
  jobId: string | null;
  /** Its words were changed while something was being made for it. A voice that says the old ones is not taken. */
  rewritten?: boolean;
}

export interface AdScript {
  id: string;
  title: string;
  structureId: string;
  angleId: string | null;
  seconds: number;
  /** The first beat is the hook; variants swap it for each picked hook. */
  beats: ScriptBeat[];
  origin: 'human' | 'ai';
}

export interface AdVariant {
  id: string;
  name: string;
  scriptId: string;
  hookId: string | null;
  aspect: string;
  sequenceId: string;
}

export interface AdWorkspace extends CaptionChoice {
  step: 'product' | 'angles' | 'hooks' | 'script' | 'storyboard' | 'variants';
  product: Product;
  angles: AdAngle[];
  hooks: AdHook[];
  scripts: AdScript[];
  variants: AdVariant[];
  /** Platform ids the ads will run on. */
  platforms: string[];
  /** The shapes they are built in, such as "9:16". Left out until somebody has chosen. */
  aspects?: string[];
  voice: { provider: string; voiceId: string; model: string; speed: number };
  musicAssetId: string | null;
  /** How other ads are built, to write scripts on the same frame. The newest is first. */
  structures?: AdStructure[];
  /** How the ads did, as far as anybody has said. */
  results?: AdResults;
}

/** What an ad account counted for one ad. Null for what its table does not say. */
export interface AdNumbers {
  spend: number | null;
  impressions: number | null;
  /** 3-second plays on Meta, 2-second views on TikTok. */
  stopped: number | null;
  /** ThruPlays on Meta, 6-second views on TikTok. */
  stayed: number | null;
  clicks: number | null;
  sales: number | null;
}

export interface AdResults {
  /** The file or the account they came from. */
  source: string;
  readAt: number;
  rows: (AdNumbers & {
    /** The ad as the account calls it. */
    name: string;
    /** Null when it is none of the ads in this project. */
    sequenceId: string | null;
  })[];
}

export interface ClipCandidate {
  id: string;
  assetId: string;
  /** Seconds in the source. */
  start: number;
  end: number;
  title: string;
  /** On-screen headline for the first seconds. */
  headline: string;
  /** The line it should open on. */
  hookLine: string;
  why: string;
  /** 0..100 */
  score: number;
  scores: Record<string, number>;
  /** What to look at before posting: missing context, a claim, somebody else's music. */
  warnings: string[];
  /** A stronger line from inside the moment, played first as a teaser. Seconds in the source. */
  opening: { start: number; end: number } | null;
  status: 'suggested' | 'kept' | 'rejected' | 'made';
  sequenceId: string | null;
  origin: 'human' | 'ai';
}

/** How a recording of a screen with a small camera picture in it is shown. */
export interface CameraScreen {
  show: 'both' | 'camera' | 'screen';
  /** Where the camera goes when both are shown. */
  side: 'top' | 'bottom' | 'left' | 'right';
  /** How much of the frame the camera gets, 0..1. */
  share: number;
  /** Fill cuts the screen to its part of the frame. Whole shows all of it, smaller, and the camera gets what is left. */
  screen: 'fill' | 'whole';
  /** The spot of the screen that stays in the picture, as fractions of the recording from the top left. */
  focus?: { x: number; y: number };
}

export interface ClipRecipe extends CaptionChoice {
  aspect: '9:16' | '1:1' | '4:5' | '16:9';
  layout: 'follow' | 'fill' | 'blur' | 'split' | 'letterbox' | 'screen';
  /** For the layout "follow": two people are shown together while they talk to each other. Absent means yes. */
  both?: boolean;
  /** For the layout "screen". Absent means the camera on top with two fifths of the frame. */
  camera?: Partial<Pick<CameraScreen, 'side' | 'share' | 'screen'>>;
  captions: boolean;
  /** Every caption in the colour of the person who says it. */
  speakerColors?: boolean;
  headline: boolean;
  headlineLook?: HeadlineLook;
  removeSilences: boolean;
  /** Pauses longer than this are cut, seconds. */
  silenceSeconds: number;
  removeFillers: boolean;
  punchIns: boolean;
  /** Jumps that no punch-in covers get a smooth cut. */
  smoothJumps?: boolean;
  /** How fast the finished clip plays: 1.1 is a tenth faster than it was recorded. Absent means 1. */
  pace?: number;
  progressBar: boolean;
  minSeconds: number;
  maxSeconds: number;
  /** For recordings without a picture: what is behind the words. A picture goes before a colour; without either it is the brand's background. */
  backdropAssetId?: string | null;
  backdropColor?: string | null;
  /** For recordings without a picture: show the voice as a sound wave. Absent means yes. */
  wave?: boolean;
  /** Plays quietly under every clip, from its start to its end. */
  musicAssetId?: string | null;
}

export interface ClipWorkspace {
  step: 'source' | 'moments' | 'style' | 'review';
  sourceAssetId: string | null;
  /** The timeline that clips are taken from, or null for the recording as it is. Absent: nobody has chosen yet. See fromCut.ts. */
  fromCut?: string | null;
  topic: string;
  candidates: ClipCandidate[];
  recipe: ClipRecipe;
}

// ---------------------------------------------------------------------------------------------------------------------
// What is said in the recordings

export interface Person {
  id: string;
  name: string;
  /** The line under the name on a label: "Dermatologist, 14 years". */
  about?: string;
  color: string;
}

/** A stretch of a recording in which one person speaks, in seconds of the file. */
export interface Turn {
  /** Person id. */
  person: string;
  start: number;
  end: number;
}

/** A face in a recording that somebody pointed at to say whose it is. */
export interface KnownFace {
  /** Person id. Null: somebody whose voice is never heard. */
  person: string | null;
  /** Second of the file, and where the face is then, as fractions of the picture. */
  t: number;
  x: number;
  y: number;
}

/** Recordings of the same event, such as several cameras and a separate microphone. */
export interface Together {
  id: string;
  recordings: Ran[];
}

export interface Ran {
  assetId: string;
  /** When it began, in seconds on a clock that all of them share. */
  at: number;
  /** Seconds on that clock that go by in one second of the file. No two devices run quite alike. */
  pace: number;
  /** Whom a camera shows, by name, as somebody said when the cameras were cut. Empty: everybody. */
  shows?: string[];
}

/** A word nobody should hear. Kept by its place in the file, so that it is still found after a new transcript. */
export interface BleepedWord {
  assetId: string;
  /** Seconds in the file. */
  start: number;
  end: number;
  text: string;
}

export interface Bleep {
  on: boolean;
  sound: 'tone' | 'silence';
  /** How captions write such a word: "sh*t" or "****". */
  mask: 'letters' | 'stars';
  words: BleepedWord[];
}

export interface PaperLine {
  id: string;
  assetId: string;
  /** Seconds in the file. */
  start: number;
  end: number;
  /** Left out of the cut, and why: "Said again later". */
  out?: string;
  /** Media shown over this line. */
  over?: string;
}

// ---------------------------------------------------------------------------------------------------------------------
// Project

export type ProjectKind = 'ad' | 'clip' | 'edit';

export interface Project {
  schema: number;
  id: string;
  name: string;
  kind: ProjectKind;
  createdAt: number;
  updatedAt: number;
  assets: Record<string, Asset>;
  bins: Record<string, Bin>;
  searches?: Record<string, SavedSearch>;
  sequences: Record<string, Sequence>;
  activeSequenceId: string;
  brand: BrandKit;
  textStyles?: Record<string, TitleStyle>;
  /** Corrected transcript words, keyed "assetId:word number". An empty string means the word was merged into the one before. */
  fixes: Record<string, string>;
  /** Who is heard in the recordings, by person id. */
  people?: Record<string, Person>;
  /** Who speaks when, by asset id: sorted, never overlapping. Goes before what the transcriber said, and outlives a new transcript. */
  voices?: Record<string, Turn[]>;
  /** Whose face is whose, by asset id. One face is enough for everything that was filmed the same way: see who.ts. */
  knownFaces?: Record<string, KnownFace[]>;
  /** Which recordings were made side by side, found out by their sound. */
  together?: Together[];
  bleep?: Bleep;
  /** Pauses that are meant, by asset id: seconds of the recording inside them. Nothing shortens such a pause by itself, on any timeline. */
  pauses?: Record<string, number[]>;
  /** The cut on paper: lines from the recordings in the order in which they will be heard. */
  paper?: PaperLine[];
  /** What was sent to people to watch, by the id of the page. */
  pages?: Record<string, SharedPage>;
  /** Who did what, the newest last: see log.ts. */
  log?: LogLine[];
  ad: AdWorkspace;
  clip: ClipWorkspace;
}

/** A step as it is remembered after the project was closed. It cannot be undone any more. */
export interface LogLine {
  /** When it was done, in milliseconds. */
  at: number;
  title: string;
  actor: 'human' | 'ai';
  /** Which AI: the copilot, or the name of another assistant. */
  by?: string;
  /** How many changes it was, when it was more than one. */
  count?: number;
  /** The timeline that changed, where the project had several. */
  where?: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  kind: ProjectKind;
  createdAt: number;
  updatedAt: number;
  assetCount: number;
  sequenceCount: number;
  posterUrl: string | null;
  /** For whom it is made. Kept beside the project, not in it: see clients.ts. */
  clientId?: string;
  /** Put away: it is not in the list of projects any more. */
  away?: boolean;
}
