/**
 * The marketing brain's vocabulary.
 *
 * Everything here is data, not prose: the Ads and Clips studios render it as pickers, the AI writer
 * receives it as grounding, and Creative QA scores finished timelines against it. One source, three uses.
 */

/** Eugene Schwartz's stages of awareness, coldest to warmest. */
export type Awareness = 'unaware' | 'problem' | 'solution' | 'product' | 'most';

export type HookFamily =
  | 'negative' // "Stop doing X"
  | 'curiosity' // open loop
  | 'contrarian' // unpopular opinion, myth-bust
  | 'callout' // names the viewer
  | 'question'
  | 'proof' // result, testimonial, number first
  | 'demo' // product doing the thing in frame one
  | 'story' // in medias res, confession, founder
  | 'comparison' // us vs them, dupe, price
  | 'authority' // expert, insider, ingredient science
  | 'listicle' // "3 reasons"
  | 'offer' // deal, scarcity, price reveal
  | 'visual' // pure pattern interrupt, no words needed
  | 'trend'; // native format, POV, meme structure

export type StudioMode = 'ad' | 'clip';

/** What the camera sees. Drives storyboard shots, b-roll search terms and generation prompts. */
export interface ShotType {
  id: string;
  name: string;
  /** One line a camera operator could execute. */
  description: string;
  /** Prompt template for image/video generation. Slots: {product} {audience} {setting} {action} {mood} */
  prompt: string;
  /** Camera move phrase understood by video models, e.g. "slow push-in". */
  camera: string;
  /** Typical length in seconds. */
  seconds: [min: number, max: number];
  /** Keywords for stock search when there is no footage. */
  stock: string[];
}

export interface HookPattern {
  id: string;
  name: string;
  family: HookFamily;
  /** The psychological mechanism, one sentence. */
  why: string;
  /** Spoken line templates. Slots in braces: {product} {audience} {pain} {outcome} {time} {number} {competitor} {ingredient} {objection} {price} */
  verbal: string[];
  /** On-screen text templates, at most 9 words each. */
  onScreen: string[];
  /** What frame one shows. Concrete and filmable. */
  visual: string[];
  /** ShotType id suggested for the opening shot. */
  shot: string;
  awareness: Awareness[];
  modes: StudioMode[];
  /** Angle ids this pairs with best. */
  angles: string[];
  /** When this backfires. */
  avoidWhen: string;
  /** One fully written example, no slots. */
  example: string;
}

export interface Angle {
  id: string;
  name: string;
  /** The argument this angle makes, one sentence. */
  idea: string;
  /** When to reach for it. */
  when: string;
  awareness: Awareness[];
  emotions: string[];
  /** Questions to answer about the product before writing from this angle. */
  questions: string[];
  /** What makes it credible. Without this the angle is an empty claim. */
  proof: string[];
  hookFamilies: HookFamily[];
  /** AdStructure ids that carry this angle best. */
  structures: string[];
  example: string;
}

export type BeatRole =
  | 'hook'
  | 'problem'
  | 'agitate'
  | 'turn'
  | 'mechanism'
  | 'demo'
  | 'benefit'
  | 'proof'
  | 'objection'
  | 'comparison'
  | 'story'
  | 'offer'
  | 'cta';

export interface Beat {
  role: BeatRole;
  name: string;
  /** Share of total runtime, all beats in a structure sum to 1. */
  share: number;
  /** The job this beat does to the viewer. */
  goal: string;
  /** Direction for the voiceover writer. */
  vo: string;
  /** Direction for the on-screen text. */
  overlay: string;
  /** ShotType ids, best first. */
  shots: string[];
  /** How much there is of it in the video it was read from. */
  counted?: { shots: number; words: number };
}

export interface AdStructure {
  id: string;
  name: string;
  summary: string;
  /** Best total length in seconds. */
  seconds: [min: number, max: number];
  awareness: Awareness[];
  /** Nobody speaks in it. What it says stands in the picture. */
  silent?: true;
  beats: Beat[];
  /** The ad it was read from, when it is none of the library: its file, if there is one, and how long it is. */
  from?: { assetId: string | null; seconds: number };
}

export interface Placement {
  id: string;
  name: string;
  aspect: '9:16' | '4:5' | '1:1' | '16:9' | '2:3';
  width: number;
  height: number;
  /** Pixels at the given width/height that platform UI covers. Keep text, faces and logos out. */
  safe: { top: number; bottom: number; left: number; right: number };
  /** The same for a normal post, which has less text below it and no button. Left out where only ads run. */
  posts?: Placement['safe'];
  maxSeconds: number | null;
  /** Range that tends to perform, in seconds. */
  sweetSpot: [min: number, max: number];
  maxFileMB: number | null;
  /** 'verified' = read on an official page; 'reported' = widely reported by practitioners. */
  confidence: 'verified' | 'reported';
  source: string;
  notes: string;
}

export interface Platform {
  id: string;
  name: string;
  /** Is audio normally on or off when people see this? */
  sound: 'on' | 'off' | 'mixed';
  placements: Placement[];
}

/** A claim or phrasing that gets ads rejected or accounts restricted. */
export interface ComplianceRule {
  id: string;
  /** Platform ids, or ['all']. */
  platforms: string[];
  category: 'health' | 'personal-attributes' | 'before-after' | 'finance' | 'superlative' | 'urgency' | 'testimonial' | 'ai-disclosure' | 'restricted-goods' | 'platform-reference';
  /** Case-insensitive regular expression source, tested against all spoken and on-screen copy. */
  pattern: string;
  why: string;
  /** How to rewrite it. */
  fix: string;
  severity: 'block' | 'warn';
}

/** One dimension the clip finder scores a candidate moment on. */
export interface ClipCriterion {
  id: string;
  name: string;
  /** Weight; all criteria sum to 1. */
  weight: number;
  question: string;
  /** What a 9-10 looks like. */
  high: string;
  /** What a 1-3 looks like. */
  low: string;
}

export interface CtaPattern {
  id: string;
  name: string;
  awareness: Awareness[];
  verbal: string[];
  onScreen: string[];
  why: string;
}
