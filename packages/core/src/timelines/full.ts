/** For tests: a timeline in which there is something of everything that another program can show as well, and timelines that nobody would think of. */
import { makeBus } from '../buses';
import { Editor, seeded } from '../commands/testing';
import { DEFAULT_TEXT_STYLE, defaultClipAudio, defaultTransform, makeAsset, makeClip, makeSequence, makeTrack } from '../defaults';
import { exactFps } from '../time';
import { clipEnd, fitExtras, sourceSpan } from '../timeline';
import { makeTransition } from '../transitions';
import type { Asset, Clip, Keyframe, Sequence, TextStyle, Track, Transform, Transition } from '../types';

const files: (Partial<Asset> & Pick<Asset, 'id' | 'kind' | 'name'>)[] = [
  { id: 'ast_cam', kind: 'video', name: 'A001 "wide" & <close>.mov', duration: 100.1, width: 3840, height: 2160, fps: 23.976, hasAudio: true, startsAt: 3603.6, channels: 2 },
  { id: 'ast_mono', kind: 'audio', name: 'Recorder.wav', duration: 40, hasAudio: true, channels: 1 },
  { id: 'ast_gif', kind: 'video', name: 'wave.gif', duration: 1.2, width: 400, height: 400, fps: 10, loops: true },
];

/** The clips are written with as little as it takes; whatever is in here counts as part of the clip. */
export interface Rough extends Partial<Omit<Clip, 'audio' | 'transform'>> {
  audio?: Partial<Clip['audio']>;
  transform?: Partial<Transform>;
}

export const blend = (type: string, duration: number, more: Partial<Transition> = {}): Transition => makeTransition(type, duration, { ease: 'linear', ...more });
export const points = (...list: (readonly [t: number, v: number, ease?: Keyframe['ease']])[]): Keyframe[] => list.map(([t, v, ease = 'linear']) => ({ t, v, ease }));

let ids = 0;
export function clip(kind: Clip['kind'], start: number, end: number, { audio, transform, ...more }: Rough = {}): Clip {
  return makeClip(kind, { id: `clp_${++ids}`, name: `Clip ${ids}`, start, duration: end - start, ...more, audio: { ...defaultClipAudio(), ...audio }, transform: { ...defaultTransform(), ...transform } });
}
export const words = (text: string, start: number, end: number, style: Partial<TextStyle> = {}, more: Rough = {}): Clip =>
  clip('text', start, end, { name: text, text: { text, width: 0.8, style: { ...DEFAULT_TEXT_STYLE, shadow: { ...DEFAULT_TEXT_STYLE.shadow, enabled: false }, tracking: 0, ...style } }, ...more });
export const track = (kind: Track['kind'], name: string, clips: Clip[], more: Partial<Track> = {}): Track => makeTrack(kind, { id: `trk_${++ids}`, name, duck: { enabled: false, amount: 0, attack: 0.1, release: 0.4 }, clips, ...more });

/** An editor with this timeline open. */
export function editorWith(seq: Partial<Sequence>, ...others: Sequence[]): Editor {
  const e = new Editor();
  const made = makeSequence({ id: 'seq_open', name: 'Cut & <paste>', width: 1080, height: 1920, fps: 30, ...seq });
  e.project = { ...e.project, assets: { ...e.project.assets, ...Object.fromEntries(files.map((f) => [f.id, makeAsset(f)])) }, sequences: { ...e.project.sequences, [made.id]: made, ...Object.fromEntries(others.map((s) => [s.id, s])) }, activeSequenceId: made.id };
  return e;
}

/** Cuts, blends, speeds, places, titles, levels, fades. */
export function everything(fps = 30, size: Pick<Sequence, 'width' | 'height'> = { width: 1080, height: 1920 }): Editor {
  const inner = makeSequence({ id: 'seq_inner', name: 'Inner', width: 1080, height: 1080, fps: 25, tracks: [
    track('video', 'Inside', [clip('video', 0, 50, { assetId: 'ast_wide', sourceIn: 5 }), clip('image', 50, 100, { assetId: 'ast_still', fit: 'contain' })]),
    track('audio', 'Inside sound', [clip('audio', 10, 90, { assetId: 'ast_music', sourceIn: 3, audio: { volume: -5 } })]),
  ] });
  return editorWith({ fps, ...size, inPoint: 30, outPoint: 480, markers: [{ id: 'mrk_1', at: 45, duration: 0, name: 'Look here', color: '#5aa9ff', kind: 'note' }, { id: 'mrk_2', at: 200, duration: 30, name: 'Offer', color: '#9b8cff', kind: 'chapter' }], tracks: [
    track('video', 'Main', [
      clip('video', 0, 90, { assetId: 'ast_wide', sourceIn: 10 }),
      clip('video', 90, 180, { assetId: 'ast_cam', sourceIn: 20, transitionIn: blend('dissolve', 20) }),
      clip('image', 180, 240, { assetId: 'ast_still', transitionIn: blend('wipe', 12) }),
      clip('video', 260, 320, { assetId: 'ast_tall', sourceIn: 1, speed: 2, transitionIn: blend('dissolve', 10), transitionOut: blend('dip', 10) }),
      clip('video', 330, 390, { assetId: 'ast_wide', sourceIn: 30, reversed: true }),
      clip('video', 390, 420, { assetId: 'ast_wide', sourceIn: 12.5, speed: 0 }),
      clip('video', 420, 510, { assetId: 'ast_wide', sourceIn: 40, ramp: [{ t: 0, speed: 1 }, { t: 0.5, speed: 3 }, { t: 1, speed: 1 }] }),
      clip('sequence', 520, 600, { sequenceId: 'seq_inner', sourceIn: 0.4, fit: 'contain', audio: { volume: -2 } }),
    ], { role: 'main', volume: -1 }),
    track('video', 'Above', [
      clip('image', 20, 80, { assetId: 'ast_still', opacity: 0.8, blend: 'multiply', transform: { x: 0.2, y: -0.1, scale: 0.5, rotation: 15, anchorX: 0, anchorY: 0 }, keyframes: { 'transform.x': points([0, 0.2, 'inOut'], [40, -0.2]), 'transform.rotation': points([10, 15], [50, 45]) }, motionIn: { id: 'pop', duration: 10, strength: 1 } }),
      clip('video', 100, 160, { assetId: 'ast_wide', sourceIn: 3, fit: 'contain', crop: { left: 0.1, top: 0.2, right: 0, bottom: 0.05 }, keyframes: { 'transform.scale': points([0, 1, 'in'], [59, 1.6]), opacity: points([0, 0], [15, 1]) }, audio: { volume: -6 } }),
      words('Big *sale*\ntoday', 200, 260, { uppercase: true, size: 90, weight: 800, fill: '#ffcc00' }, { transform: { y: -0.3 } }),
      words('Only now', 270, 330, { size: 60, align: 'left' }, { motionIn: { id: 'slide-up', duration: 12, strength: 1 }, transform: { x: 0.1 } }),
      clip('solid', 340, 380, { fill: '#336699', transform: { scale: 0.5, x: 0.1 } }),
      clip('video', 440, 500, { assetId: 'ast_gif' }),
    ], { role: 'overlay', volume: 2 }),
    track('audio', 'Voice', [
      clip('audio', 0, 60, { assetId: 'ast_voice', sourceIn: 0 }),
      clip('audio', 60, 150, { assetId: 'ast_voice', sourceIn: 2.51, transitionIn: blend('dissolve', 10) }),
      clip('audio', 200, 260, { assetId: 'ast_voice', sourceIn: 1.111, audio: { volume: -3, fadeIn: 15, fadeOut: 20 } }),
      clip('audio', 260, 320, { assetId: 'ast_mono', sourceIn: 4, audio: { fadeIn: 10, pan: 0.4 } }),
      clip('audio', 330, 400, { assetId: 'ast_wide', sourceIn: 7, audio: { channels: 'right' } }),
    ], { role: 'voice' }),
    track('audio', 'Music', [
      clip('audio', 0, 500, { assetId: 'ast_music', sourceIn: 0.5, keyframes: { 'audio.volume': points([0, -30], [90, -8, 'inOut'], [150, -14], [400, -14], [450, -40]) }, audio: { pan: -0.2, fadeOut: 30 } }),
      clip('audio', 510, 600, { assetId: 'ast_music', sourceIn: 6, speed: 1.5, preservePitch: false }),
    ], { role: 'music', volume: -4, pan: 0.3 }),
  ] }, inner);
}

const FRAMES = [[1080, 1920], [1920, 1080], [1080, 1080], [1080, 1350]] as const;
const RATES = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60] as const;

/** Any timeline at all, always the same one for a number. */
export function anything(seed: number): Editor {
  const random = seeded(seed);
  const maybe = (chance: number): boolean => random() < chance;
  const between = (low: number, high: number): number => low + random() * (high - low);
  const whole = (low: number, high: number): number => Math.floor(between(low, high + 1));
  const one = <T,>(list: readonly T[]): T => list[whole(0, list.length - 1)]!;
  const inTwo = (value: number): number => Math.round(value * 100) / 100;
  const { project: { assets } } = editorWith({});

  const rough = (length: number, sound: boolean, blends: boolean): Rough => {
    const row = (low: number, high: number): Keyframe[] => [0, ...Array.from({ length: whole(1, 3) }, () => whole(1, length + 5))].sort((a, b) => a - b).filter((t, i, all) => t !== all[i - 1]).map((t) => ({ t, v: inTwo(between(low, high)), ease: one(['linear', 'linear', 'inOut', 'hold'] as const) }));
    const rows: Clip['keyframes'] = {
      ...(!sound && maybe(0.15) ? { 'transform.x': row(-0.4, 0.4) } : {}), ...(!sound && maybe(0.15) ? { 'transform.y': row(-0.4, 0.4) } : {}), ...(!sound && maybe(0.15) ? { 'transform.scale': row(0.3, 2) } : {}),
      ...(!sound && maybe(0.1) ? { 'transform.rotation': row(-90, 90) } : {}), ...(!sound && maybe(0.15) ? { opacity: row(0.1, 1) } : {}), ...(maybe(0.15) ? { 'audio.volume': row(-30, 6) } : {}), ...(maybe(0.05) ? { 'audio.pan': row(-1, 1) } : {}),
    };
    const look: Partial<Transform> = maybe(0.4) ? { x: inTwo(between(-0.4, 0.4)), y: inTwo(between(-0.4, 0.4)), scale: inTwo(between(0.3, 1.8)), rotation: whole(-180, 180), flipX: maybe(0.1), scaleY: maybe(0.1) ? 1.3 : 1 } : {};
    const into = blends && maybe(0.45);
    const out = blends && maybe(0.2);
    return {
      keyframes: rows, enabled: !maybe(0.05), audio: { volume: maybe(0.4) ? whole(-20, 6) : 0, pan: maybe(0.2) ? inTwo(between(-1, 1)) : 0, fadeIn: !into && maybe(0.2) ? whole(1, length / 2) : 0, fadeOut: !into && !out && maybe(0.1) ? whole(1, length / 2) : 0, muted: maybe(0.05) },
      ...(sound ? {} : { transform: look, opacity: maybe(0.15) ? inTwo(between(0.2, 1)) : 1, fit: one(['cover', 'cover', 'contain'] as const), ...(maybe(0.15) ? { crop: { left: inTwo(between(0, 0.3)), top: inTwo(between(0, 0.3)), right: inTwo(between(0, 0.3)), bottom: 0 } } : {}) }),
      ...(into ? { transitionIn: blend(one(['dissolve', 'dissolve', 'wipe', 'dip']), whole(2, 40), { align: one(['center', 'center', 'start', 'end'] as const) }) } : {}), ...(out ? { transitionOut: blend(one(['dissolve', 'dip']), whole(2, 30)) } : {}),
    };
  };
  const pictures = (fps: number, inner: readonly string[]): Clip[] => {
    const out: Clip[] = [];
    for (let at = maybe(0.7) ? 0 : whole(1, 60); out.length < whole(1, 6); at = clipEnd(out.at(-1)!) + (maybe(0.7) ? 0 : whole(1, 50))) {
      const end = at + whole(2, 110);
      const more = rough(end - at, false, true);
      const kind = random();
      if (kind < 0.12) out.push(words(one(['Now', 'Two\nlines', 'A *b* & <c>']), at, end, { size: whole(30, 120) }, { ...more, fit: 'none', crop: { left: 0, top: 0, right: 0, bottom: 0 } }));
      else if (kind < 0.17) out.push(clip('solid', at, end, { ...more, fill: one(['#336699', '#000000']), crop: { left: 0, top: 0, right: 0, bottom: 0 } }));
      else if (kind < 0.3) out.push(clip('image', at, end, { ...more, assetId: 'ast_still' }));
      else if (kind < 0.42 && inner.length) out.push(clip('sequence', at, end, { ...more, sequenceId: one(inner), sourceIn: inTwo(between(0, 1)) }));
      else out.push(footage('video', one(['ast_wide', 'ast_tall', 'ast_cam', 'ast_cam', 'ast_gif']), at, end, fps, more));
    }
    return out;
  };
  const footage = (kind: 'video' | 'audio', assetId: string, start: number, end: number, fps: number, more: Rough): Clip => {
    const pace = random();
    const made = clip(kind, start, end, { ...more, assetId, ...(pace < 0.1 ? { speed: one([0.5, 1.5, 2, 3]) } : pace < 0.15 ? { reversed: true } : pace < 0.2 && kind === 'video' ? { speed: 0 } : pace < 0.27 && end - start > 40 ? { ramp: [{ t: 0, speed: 1 }, { t: inTwo(between(0.2, 0.8)), speed: 2.5 }, { t: 1, speed: 0.5 }] } : {}) });
    const { duration, loops } = assets[assetId]!;
    const span = sourceSpan(made, fps);
    if (!loops) made.sourceIn = Math.round(between(0, Math.max(0, duration - span)) * exactFps(fps)) / exactFps(fps);
    // Nothing is shown that is not in the file.
    if (span > duration && !loops) made.duration = Math.max(1, Math.floor(duration * exactFps(fps) / Math.max(1, made.speed)) - 1);
    return made;
  };
  const sounds = (fps: number): Clip[] => {
    const out: Clip[] = [];
    for (let at = whole(0, 60); out.length < whole(1, 4); at = clipEnd(out.at(-1)!) + (maybe(0.6) ? 0 : whole(1, 50))) {
      const end = at + whole(2, 150);
      out.push(footage('audio', one(['ast_music', 'ast_voice', 'ast_mono', 'ast_wide']), at, end, fps, rough(end - at, true, true)));
      if (out.at(-1)!.transitionIn) out.at(-1)!.transitionIn!.type = 'dissolve';
      delete out.at(-1)!.transitionOut;
    }
    return out;
  };
  const tracks = (fps: number, inner: readonly string[], most: number): Track[] => {
    const settings = (): Partial<Track> => ({ volume: maybe(0.3) ? whole(-12, 6) : 0, pan: maybe(0.15) ? inTwo(between(-0.5, 0.5)) : 0, muted: maybe(0.08), solo: maybe(0.05) });
    return [
      ...Array.from({ length: whole(1, most) }, (_, i) => track('video', `V${i + 1}`, pictures(fps, inner), { ...settings(), hidden: maybe(0.05), role: i ? 'overlay' : 'main' })),
      ...Array.from({ length: whole(0, most) }, (_, i) => track('audio', `A${i + 1}`, sounds(fps), { ...settings(), role: one(['voice', 'music', 'sfx'] as const) })),
    ];
  };
  const nested = Array.from({ length: whole(0, 2) }, (_, i) => makeSequence({ id: `seq_in${i}`, name: `Inside ${i}`, width: 1080, height: 1080, fps: one(RATES), tracks: [] }));
  nested.forEach((seq, i) => (seq.tracks = tracks(seq.fps, nested.slice(0, i).map(({ id }) => id), 1)));
  const [width, height] = one(FRAMES);
  const fps = one(RATES);
  const outer = tracks(fps, nested.map(({ id }) => id), 3);
  // Where one sound goes over into the next, neither of them goes quiet on its own.
  for (const { clips } of [...outer, ...nested.flatMap((seq) => seq.tracks)]) clips.forEach((c, i) => {
    if (c.transitionIn && i && clipEnd(clips[i - 1]!) === c.start) Object.assign(clips[i - 1]!.audio, { fadeIn: 0, fadeOut: 0 });
    fitExtras(c);
  });
  return editorWith({
    fps, width, height, masterVolume: maybe(0.2) ? whole(-9, 3) : 0, tracks: outer,
    ...(maybe(0.2) ? { buses: [makeBus({ id: 'voice', name: 'Voice', volume: whole(-6, 3), pan: 0.2 }), makeBus({ id: 'music', name: 'Music', muted: maybe(0.3) })] } : {}),
  }, ...nested);
}
