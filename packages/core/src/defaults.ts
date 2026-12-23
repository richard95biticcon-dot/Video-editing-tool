import { DEFAULT_CAPTION_PRESET } from './captions';
import { makeId } from './ids';
import { DEFAULT_TEXT_STYLE } from './textStyles';
import {
  SCHEMA_VERSION,
  type AdWorkspace,
  type Asset,
  type BrandKit,
  type Clip,
  type ClipAudio,
  type ClipKind,
  type ClipRecipe,
  type ClipWorkspace,
  type ColorGrade,
  type Product,
  type Project,
  type ProjectKind,
  type Sequence,
  type Track,
  type TrackRole,
  type Transform,
} from './types';

export const DEFAULT_FPS = 30;

export const ASPECTS: Record<string, { width: number; height: number; label: string }> = {
  '9:16': { width: 1080, height: 1920, label: 'Vertical' },
  '4:5': { width: 1080, height: 1350, label: 'Feed portrait' },
  '1:1': { width: 1080, height: 1080, label: 'Square' },
  '16:9': { width: 1920, height: 1080, label: 'Landscape' },
  '2:3': { width: 1000, height: 1500, label: 'Pin' },
};

/** Nearest named aspect for a frame size, for labels and file names. */
export function aspectOf(width: number, height: number): string {
  const ratio = width / height;
  let best = '16:9';
  let bestError = Infinity;
  for (const [name, a] of Object.entries(ASPECTS)) {
    const error = Math.abs(Math.log(ratio / (a.width / a.height)));
    if (error < bestError) [best, bestError] = [name, error];
  }
  return best;
}

export const defaultTransform = (): Transform => ({
  x: 0, y: 0, scale: 1, scaleX: 1, scaleY: 1, rotation: 0, anchorX: 0.5, anchorY: 0.5, flipX: false, flipY: false,
});

export const neutralGrade = (): ColorGrade => ({
  enabled: true,
  exposure: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0,
  temperature: 0, tint: 0, vibrance: 0, saturation: 0, hue: 0,
  lift: { r: 0, g: 0, b: 0, y: 0 },
  gamma: { r: 0, g: 0, b: 0, y: 0 },
  gain: { r: 0, g: 0, b: 0, y: 0 },
  curves: { master: [[0, 0], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] },
  bands: [],
  lut: null,
  lutMix: 1,
});

export const defaultClipAudio = (): ClipAudio => ({
  volume: 0, pan: 0, channels: 'stereo', muted: false, fadeIn: 0, fadeOut: 0, eqLow: 0, eqMid: 0, eqHigh: 0, highpass: 0, compress: 0,
  deEss: 0, deHum: 0, humHz: 50, deReverb: 0, deNoise: 0,
});

export function makeClip(kind: ClipKind, fields: Partial<Clip> & Pick<Clip, 'id' | 'start' | 'duration'>): Clip {
  return {
    kind,
    name: kind,
    enabled: true,
    sourceIn: 0,
    speed: 1,
    reversed: false,
    preservePitch: true,
    fit: kind === 'image' ? 'contain' : 'cover',
    transform: defaultTransform(),
    crop: { left: 0, top: 0, right: 0, bottom: 0 },
    opacity: 1,
    blend: 'normal',
    radius: 0,
    stroke: { color: '#ffffff', width: 0 },
    shadow: { enabled: false, color: '#000000aa', blur: 24, x: 0, y: 10 },
    mask: { shape: 'none', x: 0.5, y: 0.5, width: 0.8, height: 0.8, rotation: 0, feather: 0.05, radius: 0, invert: false },
    key: { enabled: false, color: '#00ff00', similarity: 0.35, smoothness: 0.1, spill: 0.5 },
    backdrop: { type: 'none', color: '#000000', blur: 60, dim: 0.35 },
    color: neutralGrade(),
    effects: [],
    keyframes: {},
    audio: defaultClipAudio(),
    origin: 'human',
    ...fields,
  };
}

const TRACK_NAMES: Record<TrackRole, string> = {
  main: 'Main', broll: 'B-roll', overlay: 'Overlay', captions: 'Captions', voice: 'Voice', music: 'Music', sfx: 'SFX',
};

/** "Overlay", then "Overlay 2": two tracks of one name cannot be told apart, by a person or by the AI. */
export function numbered(name: string, taken: readonly { name: string }[]): string {
  let n = 1;
  let own = name;
  while (taken.some((t) => t.name === own)) own = `${name} ${++n}`;
  return own;
}

export function makeTrack(kind: Track['kind'], fields: Partial<Track> = {}): Track {
  const role = fields.role;
  return {
    id: makeId('trk'),
    kind,
    name: role ? TRACK_NAMES[role] : kind === 'video' ? 'Video' : 'Audio',
    clips: [],
    muted: false, solo: false, hidden: false, locked: false, aiLocked: false,
    height: role === 'captions' || role === 'overlay' ? 36 : kind === 'video' ? 60 : 48,
    volume: 0,
    pan: 0,
    duck: { enabled: role === 'music', amount: 14, attack: 0.15, release: 0.45 },
    ...fields,
  };
}

export function makeSequence(fields: Partial<Sequence> = {}): Sequence {
  return {
    id: makeId('seq'),
    name: 'Sequence 1',
    width: 1080,
    height: 1920,
    fps: DEFAULT_FPS,
    background: '#000000',
    tracks: [
      makeTrack('video', { role: 'main' }),
      makeTrack('video', { role: 'broll' }),
      makeTrack('video', { role: 'overlay' }),
      makeTrack('video', { role: 'captions' }),
      makeTrack('audio', { role: 'voice' }),
      makeTrack('audio', { role: 'music' }),
      makeTrack('audio', { role: 'sfx' }),
    ],
    markers: [],
    inPoint: null,
    outPoint: null,
    createdAt: Date.now(),
    loudness: -14,
    masterVolume: 0,
    ...fields,
  };
}

export const emptyBrand = (): BrandKit => ({
  name: '', logoAssetId: null, colors: ['#ffffff', '#111111', '#d7f64a'], headingFont: 'Montserrat', bodyFont: 'Inter',
  tone: '', avoid: [], spellings: [], website: '', captionPreset: DEFAULT_CAPTION_PRESET, voiceId: null,
});

export const emptyProduct = (): Product => ({
  name: '', callIt: '', url: '', category: '', description: '', price: '', offer: '',
  benefits: [], features: [], objections: [], proof: [], audiences: [], competitors: [], imageAssetIds: [],
});

export const emptyAdWorkspace = (): AdWorkspace => ({
  step: 'product',
  product: emptyProduct(),
  angles: [], hooks: [], scripts: [], variants: [],
  platforms: ['meta', 'tiktok'],
  voice: { provider: 'elevenlabs', voiceId: '', model: '', speed: 1 },
  musicAssetId: null,
  captionPreset: DEFAULT_CAPTION_PRESET,
});

export const defaultRecipe = (): ClipRecipe => ({
  aspect: '9:16', layout: 'follow', captionPreset: DEFAULT_CAPTION_PRESET, captions: true, headline: true,
  removeSilences: true, silenceSeconds: 0.6, removeFillers: true, punchIns: true, progressBar: false,
  minSeconds: 20, maxSeconds: 60,
});

export const emptyClipWorkspace = (): ClipWorkspace => ({
  step: 'source', sourceAssetId: null, topic: '', candidates: [], recipe: defaultRecipe(),
});

export function makeProject(name: string, kind: ProjectKind, fields: Partial<Project> = {}): Project {
  const sequence = makeSequence({ name: kind === 'edit' ? 'Sequence 1' : kind === 'ad' ? 'Ad 1' : 'Clip 1' });
  const now = Date.now();
  return {
    schema: SCHEMA_VERSION,
    id: makeId('prj'),
    name,
    kind,
    createdAt: now,
    updatedAt: now,
    assets: {},
    bins: {},
    sequences: { [sequence.id]: sequence },
    activeSequenceId: sequence.id,
    brand: emptyBrand(),
    fixes: {},
    ad: emptyAdWorkspace(),
    clip: emptyClipWorkspace(),
    ...fields,
  };
}

/** What somebody starts with. A video of one's own takes its shape from its first shot. Ads and clips are upright on purpose. */
export function startProject(kind: ProjectKind): Project {
  const project = makeProject('', kind);
  if (kind === 'edit') project.sequences[project.activeSequenceId]!.asShot = true;
  return project;
}

export function makeAsset(fields: Partial<Asset> & Pick<Asset, 'kind' | 'name'>): Asset {
  return {
    id: makeId('ast'),
    binId: null,
    status: 'ready',
    createdAt: Date.now(),
    sizeBytes: 0,
    mime: '',
    duration: 0,
    width: 0,
    height: 0,
    fps: 0,
    hasVideo: fields.kind === 'video',
    hasAudio: fields.kind === 'audio',
    hasAlpha: false,
    files: {},
    tags: [],
    ...fields,
  };
}

export { DEFAULT_TEXT_STYLE };
