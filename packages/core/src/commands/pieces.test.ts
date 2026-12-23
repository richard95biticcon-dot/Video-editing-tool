import { describe, expect, it } from 'vitest';
import { makeAsset } from '../defaults';
import { undo } from '../history';
import { describeAsset, describeSequence } from '../describe';
import { clipSize, layerBox } from '../layout';
import { STILL } from '../motion';
import { cameraScreenOf, largestPiece, partOf } from '../pieces';
import { captionHeight } from '../safe';
import { findClip } from '../timeline';
import type { Area, Clip, FaceBox } from '../types';
import { textHeight } from './graphics';
import { Editor } from './testing';

const SIZE = { width: 1920, height: 1080 };
/** A camera picture in the lower right corner, as streams have it. */
const CORNER: Area = { x: 0.78, y: 0.72, width: 0.2, height: 0.25 };

function session(fields: object = {}, aspect = '9:16') {
  const e = new Editor();
  e.project = { ...e.project, assets: { ...e.project.assets, ast_talk: makeAsset({ id: 'ast_talk', kind: 'video', name: 'Tutorial', duration: 60, fps: 30, hasAudio: true, ...SIZE, ...fields } as never) } };
  e.run('set_sequence', { aspect });
  return e;
}
const add = (e: Editor, input: object = {}) => e.run<{ clipId: string }>('add_clip', { assetId: 'ast_talk', at: 0, duration: 10, role: 'main', ...input }).clipId;
type Made = { clips: { clipId: string; cameraClipId?: string }[] };
const both = (e: Editor, input: object = {}) => e.run<Made>('camera_and_screen', input).clips;

/** The part of the frame a clip fills: left, top, right, bottom, in pixels. */
function seen(e: Editor, id: string): number[] {
  const { x, y, width, height } = partOf(e.clip(id), SIZE, e.seq);
  return [x * e.seq.width, y * e.seq.height, (x + width) * e.seq.width, (y + height) * e.seq.height].map((n) => Math.round(n * 10) / 10 || 0);
}
/** The part of the recording it shows. */
const shows = ({ crop }: Clip): Area => ({ x: crop.left, y: crop.top, width: 1 - crop.left - crop.right, height: 1 - crop.top - crop.bottom });
/** Whether pixels are square: the piece is not stretched to fit its part. */
function stretch(e: Editor, id: string): number {
  const clip = e.clip(id);
  const box = layerBox({ clip, motion: STILL }, clipSize(clip, SIZE, e.seq), e.seq);
  return box.width / box.height / (SIZE.width / SIZE.height);
}
const inside = (a: Area, b: Area) => a.x >= b.x - 1e-6 && a.y >= b.y - 1e-6 && a.x + a.width <= b.x + b.width + 1e-6 && a.y + a.height <= b.y + b.height + 1e-6;
const apart = (a: Area, b: Area) => a.x + a.width <= b.x + 1e-6 || b.x + b.width <= a.x + 1e-6 || a.y + a.height <= b.y + 1e-6 || b.y + b.height <= a.y + 1e-6;

describe('largestPiece', () => {
  it('takes as much as there is, keeps the shape, and stays inside', () => {
    const piece = largestPiece(CORNER, SIZE, 1, { x: 1, y: 1 });
    expect((piece.width * SIZE.width) / (piece.height * SIZE.height)).toBeCloseTo(1, 6);
    expect(piece.height).toBeCloseTo(0.25, 6);
    expect(inside(piece, CORNER)).toBe(true);
    expect(piece.x + piece.width).toBeCloseTo(CORNER.x + CORNER.width, 6);
  });
});

describe('camera_and_screen', () => {
  it('puts the camera above the screen, each filling its part, in step and linked', () => {
    const e = session();
    const id = add(e, { from: 5 });
    const [made] = both(e, { clipIds: [id], camera: CORNER });
    expect(made!.clipId).toBe(id);
    const [screen, camera] = [e.clip(id), e.clip(made!.cameraClipId!)];
    expect(seen(e, camera.id)).toEqual([0, 0, 1080, 768]);
    expect(seen(e, screen.id)).toEqual([0, 768, 1080, 1920]);
    for (const clip of [camera, screen]) expect(stretch(e, clip.id)).toBeCloseTo(1, 4);
    expect(inside(shows(camera), CORNER)).toBe(true);
    expect(apart(shows(screen), CORNER)).toBe(true);
    expect([camera.start, camera.duration, camera.sourceIn]).toEqual([screen.start, screen.duration, screen.sourceIn]);
    expect(camera.linkId).toBe(screen.linkId);
    expect([screen.audio.muted, camera.audio.muted]).toEqual([false, true]);
    expect(e.project.assets.ast_talk!.inset).toEqual(CORNER);
    const before = undo(e.project, e.history)!.project;
    expect(before.sequences[e.seq.id]!.tracks.flatMap((t) => t.clips)).toHaveLength(1);
    expect(before.assets.ast_talk!.inset).toBeUndefined();
  });

  it('shows whatever the camera does not cover, also with the camera in another corner', () => {
    for (const x of [0.02, 0.78]) for (const y of [0.03, 0.72]) for (const aspect of ['9:16', '1:1', '4:5', '16:9']) {
      const e = session({ inset: { ...CORNER, x, y } }, aspect);
      add(e);
      const [made] = both(e);
      expect(apart(shows(e.clip(made!.clipId)), { ...CORNER, x, y }), `${x} ${y} ${aspect}`).toBe(true);
      const [a, b] = [seen(e, made!.clipId), seen(e, made!.cameraClipId!)];
      const covered = [a, b].reduce((sum, [l, t, r, down]) => sum + (r! - l!) * (down! - t!), 0);
      expect(covered / (e.seq.width * e.seq.height)).toBeCloseTo(1, 3);
    }
  });

  it('would rather show the person twice than a sliver of the screen', () => {
    const e = session({ inset: { x: 0.2, y: 0.15, width: 0.6, height: 0.85 } });
    add(e);
    const [made] = both(e, { share: 0.2 });
    expect(shows(e.clip(made!.clipId)).height).toBeCloseTo(1, 4);
  });

  it('can be changed again without piling up, from either of the two clips', () => {
    const e = session({ inset: CORNER });
    add(e);
    const [first] = both(e);
    const [second] = both(e, { clipIds: [first!.cameraClipId!], side: 'bottom', share: 0.5 });
    expect(second).toEqual(first);
    expect(e.seq.tracks.flatMap((t) => t.clips)).toHaveLength(2);
    expect(seen(e, first!.cameraClipId!)).toEqual([0, 960, 1080, 1920]);
    expect(seen(e, first!.clipId)).toEqual([0, 0, 1080, 960]);
    both(e, { clipIds: [first!.clipId, first!.cameraClipId!] });
    expect(e.seq.tracks.flatMap((t) => t.clips)).toHaveLength(2);
  });

  it('shows only the person, or only the screen, and gives the second clip back', () => {
    const e = session({ inset: CORNER });
    add(e);
    e.run('split_clip', { at: 4 });
    const [hook, rest] = both(e);
    both(e, { clipIds: [hook!.clipId], show: 'camera' });
    expect(findClip(e.seq, hook!.cameraClipId!)).toBeNull();
    expect(e.clip(hook!.clipId).linkId).toBeUndefined();
    expect(seen(e, hook!.clipId)).toEqual([0, 0, 1080, 1920]);
    expect(inside(shows(e.clip(hook!.clipId)), CORNER)).toBe(true);
    both(e, { clipIds: [rest!.clipId], show: 'screen' });
    expect(apart(shows(e.clip(rest!.clipId)), CORNER)).toBe(true);
    expect(e.seq.tracks.flatMap((t) => t.clips)).toHaveLength(2);
    both(e, { clipIds: [rest!.clipId], show: 'screen', screen: 'whole' });
    expect(shows(e.clip(rest!.clipId))).toEqual({ x: 0, y: 0, width: 1, height: 1 });
    expect(e.clip(rest!.clipId).backdrop.type).toBe('blur');
    expect(both(e, { clipIds: [rest!.clipId] })[0]!.cameraClipId).toBeDefined();
    expect(e.clip(rest!.clipId).backdrop.type).toBe('none');
  });

  it('shows all of a wide screen and gives the camera what is left', () => {
    const e = session({ inset: CORNER });
    add(e);
    const [made] = both(e, { screen: 'whole' });
    const [, top, , bottom] = seen(e, made!.clipId);
    expect([top, bottom]).toEqual([expect.closeTo(1312.5, 0), expect.closeTo(1920, 0)]);
    expect(seen(e, made!.cameraClipId!)[3]).toBeGreaterThanOrEqual(top!);
    expect(shows(e.clip(made!.clipId))).toEqual({ x: 0, y: 0, width: 1, height: 1 });
    // Beside each other in a wide frame, a whole screen cannot fill its part.
    const wide = session({ inset: CORNER }, '16:9');
    add(wide);
    const [beside] = both(wide, { screen: 'whole', side: 'left', share: 0.3 });
    expect(seen(wide, beside!.cameraClipId!)).toEqual([0, 0, 576, 1080]);
    expect(seen(wide, beside!.clipId)[0]).toBe(576);
    expect(wide.clip(beside!.clipId).backdrop.type).toBe('blur');
  });

  it('keeps the spot that matters, and the face, in the picture', () => {
    const face: FaceBox = { x: 0.95, y: 0.8, w: 0.05, h: 0.1 };
    const e = session({ inset: CORNER, faces: { interval: 0.5, samples: Array.from({ length: 40 }, () => [{ x: 0.4, y: 0.4, w: 0.2, h: 0.3 }, face]) } });
    add(e);
    const [made] = both(e, { focus: { x: 0.1, y: 0.5 } });
    expect(shows(e.clip(made!.clipId)).x).toBe(0);
    const { x, width } = shows(e.clip(made!.cameraClipId!));
    expect(x + width).toBeCloseTo(CORNER.x + CORNER.width, 4);
  });

  it('shows the same pieces of a mirrored recording', () => {
    const e = session({ inset: CORNER });
    const id = add(e);
    e.run('set_clip', { clipIds: [id], flipX: true });
    const [made] = both(e);
    const { crop } = e.clip(made!.cameraClipId!);
    expect(inside({ x: crop.right, y: crop.top, width: 1 - crop.left - crop.right, height: 1 - crop.top - crop.bottom }, CORNER)).toBe(true);
    expect(seen(e, made!.cameraClipId!)).toEqual([0, 0, 1080, 768]);
  });

  it('goes under cutaways and titles that are there already', () => {
    const e = session({ inset: CORNER });
    add(e);
    const { clipId: cutaway } = e.run<{ clipId: string }>('add_clip', { assetId: 'ast_talk', at: 3, duration: 2, role: 'broll' });
    const [made] = both(e, { clipIds: [e.seq.tracks.find((t) => t.role === 'main')!.clips[0]!.id] });
    const row = (id: string) => e.seq.tracks.findIndex((t) => t.clips.some((c) => c.id === id));
    expect(row(made!.clipId)).toBeLessThan(row(made!.cameraClipId!));
    expect(row(made!.cameraClipId!)).toBeLessThan(row(cutaway));
  });

  it('says what it needs', () => {
    const e = session();
    const id = add(e);
    expect(() => both(e)).toThrow(/known camera picture/);
    expect(() => both(e, { clipIds: [id] })).toThrow(/not known where the camera picture is in "Tutorial"/);
    expect(() => both(e, { clipIds: [id], camera: { x: 0.9, y: 0.2, width: 0.2, height: 0.2 } })).toThrow(/beyond the picture/);
  });

  it('can be read back', () => {
    const e = session({ inset: CORNER });
    const id = add(e);
    const now = () => cameraScreenOf(e.seq, findClip(e.seq, id)!, e.project.assets.ast_talk!);
    expect(now()).toBeNull();
    for (const look of [{ show: 'both', side: 'top', share: 0.4, screen: 'fill' }, { show: 'both', side: 'right', share: 0.3, screen: 'fill', focus: { x: 0.3, y: 0.5 } }, { show: 'both', side: 'bottom', share: 0.55, screen: 'whole' }]) {
      both(e, look);
      expect(now()).toMatchObject({ ...look, share: expect.any(Number), ...(look.focus ? { focus: { x: expect.closeTo(0.3, 4), y: 0.5 } } : {}) });
      if (look.screen === 'fill') expect(now()!.share).toBeCloseTo(look.share, 2);
    }
    both(e, { show: 'camera' });
    expect(now()?.show).toBe('camera');
    both(e, { show: 'screen' });
    expect(now()?.show).toBe('screen');
  });
});

describe('clips from a recording with a camera picture', () => {
  const words = 'So this is the one setting that nobody ever changes and it costs them hours every single week.'.split(' ').map((text, i) => ({ text, start: 2 + i * 0.4, end: 2.3 + i * 0.4 }));
  const build = (e: Editor, recipe: object = {}) => {
    e.run('set_clip_settings', { recipe: { layout: 'screen', removeSilences: false, removeFillers: false, ...recipe } });
    e.run('add_candidates', { assetId: 'ast_talk', candidates: [{ start: 2, end: 9, title: 'Setting', headline: 'The setting nobody changes' }] });
    e.run('build_clips', { candidateIds: e.project.clip.candidates.map((c) => c.id) }, { transcripts: { ast_talk: { assetId: 'ast_talk', language: 'en', provider: 'test', words } } });
    const clips = e.seq.tracks.flatMap((t) => t.clips);
    const headline = clips.find((c) => c.text)!;
    return { headline, style: e.seq.tracks.find((t) => t.captionStyle)!.captionStyle!, videos: clips.filter((c) => c.kind === 'video') };
  };

  it('puts the words where the two pictures meet, the headline above the captions', () => {
    for (const [camera, seam] of [[{}, -0.1], [{ side: 'bottom', share: 0.5 }, 0]] as const) {
      const e = session({ inset: CORNER });
      const { headline, style, videos } = build(e, { camera });
      expect(videos).toHaveLength(2);
      expect(videos.every((c) => !c.motionLoop)).toBe(true);
      const bottom = headline.transform.y + textHeight(headline, e.seq) / 2;
      expect(bottom).toBeCloseTo(seam, 2);
      expect(style.y - captionHeight(style, e.seq) / 2).toBeCloseTo(seam, 2);
    }
  });

  it('keeps the words on the line between the two when it moves', () => {
    const e = session({ inset: CORNER });
    build(e);
    const line = () => {
      const headline = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.text)!;
      const style = e.seq.tracks.find((t) => t.captionStyle)!.captionStyle!;
      return [headline.transform.y + textHeight(headline, e.seq) / 2, style.y - captionHeight(style, e.seq) / 2];
    };
    const at = (where: number) => line().forEach((y) => expect(y).toBeCloseTo(where, 2));
    e.run('camera_and_screen', { share: 0.55 });
    at(0.05);
    e.run('camera_and_screen', { side: 'bottom', share: 0.3 });
    at(0.2);
    e.run('duplicate_sequence', { aspect: '1:1' });
    at(0.2);
    e.run('set_sequence', { aspect: '4:5' });
    at(0.2);
    // Somebody who moved the headline away has decided where it belongs.
    const headline = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.text)!;
    e.run('set_clip', { clipIds: [headline.id], y: -0.4 });
    e.run('camera_and_screen', { side: 'top' });
    expect(e.seq.tracks.flatMap((t) => t.clips).find((c) => c.text)!.transform.y).toBeCloseTo(-0.4, 5);
  });

  it('shows everything when nobody has said where the camera is', () => {
    const e = session();
    const { videos } = build(e);
    expect(videos.map((c) => [c.fit, c.backdrop.type])).toEqual([['contain', 'blur']]);
    expect(e.lastNotes.join(' ')).toMatch(/not known where the camera picture is/);
  });

  it('tells the copilot which part a clip shows', () => {
    const e = session({ inset: CORNER });
    build(e);
    const text = describeSequence(e.project, e.seq);
    expect(text).toMatch(/the camera part/);
    expect(text).toMatch(/the screen part/);
    expect(describeAsset(e.project.assets.ast_talk!)).toContain('small camera picture at x 0.78');
  });
});

describe('in a frame of another shape', () => {
  it('lays camera and screen out again', () => {
    const e = session({ inset: CORNER });
    add(e);
    both(e);
    e.run('duplicate_sequence', { aspect: '1:1' });
    const parts = () => e.seq.tracks.flatMap((t) => t.clips).map((c) => seen(e, c.id));
    expect(parts()).toEqual([[0, 432, 1080, 1080], [0, 0, 1080, 432]]);
    e.run('duplicate_sequence', { aspect: '16:9' });
    const [screen, camera] = parts();
    expect(camera).toEqual([1306, 0, 1920, 1080]);
    expect(screen).toEqual([0, 0, 1306, 1080]);
    e.run('duplicate_sequence', { aspect: '9:16' });
    expect(parts()).toEqual([[0, 768, 1080, 1920], [0, 0, 1080, 768]]);
    e.run('set_sequence', { aspect: '1:1' });
    expect(parts()).toEqual([[0, 432, 1080, 1080], [0, 0, 1080, 432]]);
  });
});

describe('two people above each other', () => {
  const people = (left: Partial<FaceBox>, right: Partial<FaceBox>) => ({
    faces: { interval: 0.5, samples: Array.from({ length: 121 }, () => [{ x: 0.25, y: 0.4, w: 0.12, h: 0.2, ...left }, { x: 0.75, y: 0.42, w: 0.11, h: 0.19, ...right }]) },
  });
  const build = (fields: object) => {
    const e = session(fields);
    e.run('set_clip_settings', { recipe: { layout: 'split', punchIns: false, removeSilences: false, removeFillers: false, captions: false, headline: false } });
    e.run('add_candidates', { assetId: 'ast_talk', candidates: [{ start: 2, end: 14, title: 'Two' }] });
    e.run('build_clips', { candidateIds: e.project.clip.candidates.map((c) => c.id) });
    return { e, clips: ['main', 'broll'].map((role) => e.seq.tracks.find((t) => t.role === role)!.clips[0]!) };
  };

  it('fills each half with one of them, whole face and nobody else', () => {
    for (const [left, right] of [[0.25, 0.75], [0.12, 0.9], [0.35, 0.62]] as const) {
      const { e, clips } = build(people({ x: left }, { x: right }));
      expect(seen(e, clips[0]!.id)).toEqual([0, 0, 1080, 960]);
      expect(seen(e, clips[1]!.id)).toEqual([0, 960, 1080, 1920]);
      clips.forEach((clip, i) => {
        const [x, other] = i ? [right, left] : [left, right];
        const piece = shows(clip);
        expect(stretch(e, clip.id)).toBeCloseTo(1, 4);
        expect(inside({ x: x - 0.06, y: 0.3, width: 0.12, height: 0.22 }, piece), `${x}`).toBe(true);
        expect(other > piece.x && other < piece.x + piece.width, `${other} beside ${x}`).toBe(false);
      });
    }
  });

  it('keeps both faces when the clip gets another shape, and gives the first shape back unchanged', () => {
    const { e, clips } = build(people({}, {}));
    const before = clips.map((c) => shows(c));
    for (const aspect of ['4:5', '1:1', '9:16'] as const) {
      e.run('duplicate_sequence', { aspect });
      const now = ['main', 'broll'].map((role) => e.seq.tracks.find((t) => t.role === role)!.clips[0]!);
      const half = e.seq.height / 2;
      expect(now.map((c) => seen(e, c.id))).toEqual([[0, 0, 1080, half], [0, half, 1080, 2 * half]]);
      now.forEach((clip, i) => {
        const x = i ? 0.75 : 0.25;
        expect(inside({ x: x - 0.05, y: 0.32, width: 0.1, height: 0.18 }, shows(clip)), aspect).toBe(true);
        expect(stretch(e, clip.id)).toBeCloseTo(1, 4);
      });
      if (aspect === '9:16') now.forEach((clip, i) => expect(shows(clip).width).toBeCloseTo(before[i]!.width, 2));
    }
    // In a wide frame they sit beside each other, and above each other again after that.
    e.run('duplicate_sequence', { aspect: '16:9' });
    const pair = () => ['main', 'broll'].map((role) => e.seq.tracks.find((t) => t.role === role)!.clips[0]!);
    expect(pair().map((c) => seen(e, c.id))).toEqual([[0, 0, 960, 1080], [960, 0, 1920, 1080]]);
    pair().forEach((clip, i) => expect(inside({ x: (i ? 0.75 : 0.25) - 0.05, y: 0.32, width: 0.1, height: 0.18 }, shows(clip))).toBe(true));
    e.run('duplicate_sequence', { aspect: '9:16' });
    expect(pair().map((c) => seen(e, c.id))).toEqual([[0, 0, 1080, 960], [0, 960, 1080, 1920]]);
  });

  it('are not taken for a camera and its screen in a recording that has a camera picture', () => {
    const { e, clips } = build({ ...people({}, {}), inset: { x: 0.45, y: 0.2, width: 0.4, height: 0.6 } });
    expect(clips.map((c) => cameraScreenOf(e.seq, findClip(e.seq, c.id)!, e.project.assets.ast_talk!))).toEqual([null, null]);
    e.run('duplicate_sequence', { aspect: '1:1' });
    const pair = ['main', 'broll'].map((role) => e.seq.tracks.find((t) => t.role === role)!.clips[0]!);
    expect(pair.map((c) => seen(e, c.id))).toEqual([[0, 0, 1080, 540], [0, 540, 1080, 1080]]);
    expect(e.run('auto_reframe', { both: false })).toMatchObject({ reframed: 1 });
  });

  it('does not cut into faces that are very close to the camera', () => {
    const { e, clips } = build(people({ h: 0.5, w: 0.25 }, { h: 0.45, w: 0.24 }));
    for (const clip of clips) expect(shows(clip).height).toBeCloseTo(1, 4);
    expect(seen(e, clips[0]!.id)).toEqual([0, 0, 1080, 960]);
  });
});
