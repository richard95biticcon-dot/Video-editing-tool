import { describe, expect, it } from 'vitest';
import { captionPreset } from './captions';
import { captionPlace, captionsInTheWay, captionWish, wornCaptions } from './captionSeat';
import { coveredBy, takenBy } from './clearPlace';
import { overlap } from './boxes';
import { Editor } from './commands/testing';
import { makeAsset } from './defaults';
import { areaFor, captionBand, captionHeight } from './safe';
import { facesAt, thingsAt } from './standing';
import type { Asset, FaceBox, TranscriptWord } from './types';

const WORDS: TranscriptWord[] = Array.from({ length: 32 }, (_, i) => ({ text: `word${i}${i % 8 === 7 ? '.' : ''}`, start: i * 0.3, end: i * 0.3 + 0.28, speaker: 'Maya' }));

/** Somebody who talks into the camera, as tall in an upright frame as `face` says. */
function talk(face: FaceBox | FaceBox[] | null, { transcribed = true, seconds = 10 } = {}): Editor {
  const e = new Editor({ transcripts: transcribed ? { ast_me: { assetId: 'ast_me', language: 'en', provider: 'test', words: WORDS } } : {} });
  const samples = Array.from({ length: seconds * 5 + 1 }, () => (face ? [face].flat() : []));
  const asset: Asset = makeAsset({ id: 'ast_me', kind: 'video', name: 'Me', duration: seconds, width: 1080, height: 1920, fps: 30, hasAudio: true, ...(face ? { faces: { interval: 0.2, samples } } : {}) });
  e.project = { ...e.project, assets: { ...e.project.assets, ast_me: asset } };
  e.run('add_clip', { assetId: 'ast_me', at: 0 });
  return e;
}

/** From the forehead to the chin, as parts of the frame's height. */
const from = (top: number, chin: number, w = 0.6): FaceBox => ({ x: 0.5, y: (top + chin) / 2, w, h: chin - top });
const look = (e: Editor) => e.track('captions').captionStyle!;
const covers = (e: Editor): number => captionsInTheWay(e.project, e.seq, e.track('captions'));

describe('where captions stand', () => {
  it('is the usual place when nothing is in the way', () => {
    for (const e of [talk(null), talk(from(0.2, 0.45))]) {
      e.run('add_captions', { preset: 'punch' });
      expect(look(e).y).toBe(0.2);
    }
  });

  it('is under the lips of somebody close, clear of the buttons', () => {
    const e = talk(from(0.25, 0.74));
    e.run('add_captions', { preset: 'punch' });
    const [{ y }, half, area] = [look(e), captionHeight(look(e), e.seq) / 2, areaFor(e.project, e.seq)!];
    expect(y).toBeGreaterThan(0.2);
    expect(y + half).toBeLessThanOrEqual(0.5 - area.bottom + 0.001);
    expect(covers(e)).toBe(0);
    expect(captionsInTheWay(e.project, e.seq, e.track('captions'), 0.1)).toBeGreaterThan(0.5);
  });

  it('is above the head where an ad leaves no room below', () => {
    const e = talk(from(0.36, 0.75));
    e.run('set_sequence', { runsAs: 'ad' });
    e.run('add_captions', { preset: 'punch' });
    expect(look(e).y).toBeLessThan(-0.15);
    expect(covers(e)).toBe(0);
    // As a normal post there is room again.
    e.run('set_sequence', { runsAs: 'post' });
    expect(look(e).y).toBeGreaterThan(0.15);
  });

  it('keeps off other words', () => {
    const e = talk(null);
    e.run('add_text', { text: 'Only this week', at: 0, duration: 10, preset: 'headline', y: 0.2 });
    e.run('add_captions', { preset: 'punch' });
    const words = thingsAt(e.project, e.seq, 60, { kinds: ['words'] })[0]!.box;
    expect(overlap(words, captionBand(look(e), e.seq))).toBe(0);
  });

  it('is one for the whole video, where it is right for most of it', () => {
    const e = talk(from(0.25, 0.74));
    // Somebody farther away for the first second and a half.
    e.run('add_clip', { assetId: 'ast_tall', at: 10, to: 1.5 });
    e.run('add_captions', { preset: 'punch' });
    expect(new Set(e.track('captions').clips.map((c) => c.caption!.style.y))).toEqual(new Set([undefined]));
  });

  it('is as wide as the buttons at the side leave it', () => {
    const e = talk(null);
    e.run('add_captions', { preset: 'clean' });
    const { right } = areaFor(e.project, e.seq)!;
    expect(look(e).width / 2).toBeLessThanOrEqual(0.5 - right + 0.001);
  });

  it('stays where somebody has put them', () => {
    const e = talk(from(0.25, 0.74));
    e.run('add_captions', { preset: 'punch' });
    e.run('set_caption_style', { style: { y: 0.05 } });
    expect(captionWish(e.project, e.seq, e.track('captions'))).toBeNull();
    const { right } = areaFor(e.project, e.seq)!;
    for (const [name, input] of [['add_captions', {}], ['set_caption_style', { preset: 'clean' }], ['set_caption_style', { style: { size: 70 } }], ['set_sequence', { runsAs: 'post' }]] as const) {
      e.run(name, input);
      expect(look(e).y, name).toBe(0.05);
      // That was about the height. At the sides there are buttons as before.
      expect(look(e).width / 2, name).toBeLessThanOrEqual(0.5 - right + 0.001);
    }
  });

  it('is found again on request, and with another size', () => {
    const e = talk(from(0.25, 0.74));
    e.run('add_captions', { preset: 'punch' });
    const was = look(e).y;
    e.run('set_caption_style', { style: { y: 0.05 } });
    e.run('place_captions', {});
    expect(covers(e)).toBe(0);
    expect(look(e).y).toBeCloseTo(was, 1);
    e.run('set_caption_style', { style: { size: 130 } });
    expect(covers(e)).toBeLessThan(0.03);
    expect(look(e).y).toBeGreaterThan(was);
  });

  it('does not change because somebody looks at what one app covers', () => {
    const e = talk(from(0.25, 0.74));
    e.run('add_captions', { preset: 'punch' });
    const { y } = look(e);
    e.run('set_sequence', { placement: 'tiktok-infeed' });
    expect(look(e).y).toBe(y);
    expect(e.lastNotes.join()).toMatch(/cover the captions/);
  });

  it('is found anew in another shape', () => {
    const e = talk(from(0.25, 0.74));
    e.run('add_captions', { preset: 'punch' });
    e.run('set_sequence', { aspect: '1:1' });
    const { y } = look(e);
    expect(y).toBe(captionPlace(e.project, e.seq, e.track('captions')));
    expect(Math.abs(y) + captionHeight(look(e), e.seq) / 2).toBeLessThan(0.46);
  });

  it('is not kept in the look of new captions', () => {
    const e = talk(from(0.25, 0.74));
    e.run('add_captions', { preset: 'punch' });
    e.run('set_usual_captions', { where: ['clips'], fromTimeline: true });
    expect(e.project.clip.recipe.captionPreset).toBe('punch');
    expect(e.project.clip.recipe.captionStyle).toBeUndefined();
    e.run('set_caption_style', { style: { fill: '#ffee00' } });
    expect(wornCaptions(e.project, e.seq, e.track('captions'))).toEqual({ ...captionPreset('punch'), fill: '#ffee00' });
  });

  it('is the one that a look was given on purpose, also in front of a face', () => {
    const first = talk(from(0.25, 0.74));
    first.run('add_captions', { preset: 'punch' });
    first.run('set_caption_style', { style: { y: 0.05 } });
    first.run('set_usual_captions', { where: ['brand'], fromTimeline: true });
    const e = talk(from(0.25, 0.74));
    e.project = { ...e.project, brand: first.project.brand };
    e.run('add_captions', {});
    expect(look(e).y).toBe(0.05);
    for (const [name, input] of [['set_caption_style', { style: { size: 60 } }], ['set_sequence', { runsAs: 'ad' }], ['set_sequence', { aspect: '1:1' }], ['set_sequence', { aspect: '9:16' }], ['add_captions', {}]] as const) {
      e.run(name, input);
      expect(look(e).y, `${name} ${JSON.stringify(input)}`).toBe(0.05);
    }
    // Handed on, it is still that place.
    expect(wornCaptions(e.project, e.seq, e.track('captions')).y).toBe(0.05);
    // Until somebody asks for the best place.
    e.run('set_sequence', { runsAs: 'post' });
    e.run('place_captions', {});
    expect(covers(e)).toBe(0);
    e.run('set_caption_style', { style: { size: 110 } });
    expect(covers(e)).toBeLessThan(0.03);
  });

  it('is low in a wide picture, where subtitles stand, and each shape has its own', () => {
    const e = talk(null);
    e.run('add_captions', { preset: 'punch' });
    e.run('set_sequence', { aspect: '16:9', runsAs: 'post' });
    const low = look(e).y;
    expect(low + captionHeight(look(e), e.seq) / 2).toBeCloseTo(0.42, 2);
    e.run('add_captions', { preset: 'clean' });
    expect(look(e).y + captionHeight(look(e), e.seq) / 2).toBeCloseTo(0.42, 2);
    expect(wornCaptions(e.project, e.seq, e.track('captions')).y).toBe(0.2);
    // At chin height only when somebody wants them there.
    e.run('set_caption_style', { style: { y: 0.2 } });
    expect([look(e).y, captionWish(e.project, e.seq, e.track('captions'))]).toEqual([0.2, null]);
    e.run('place_captions', {});
    expect(look(e).y).toBeGreaterThan(0.3);
    e.run('set_sequence', { aspect: '9:16' });
    expect(look(e).y).toBe(0.2);
    // Moved down a little there still means below the chin. Over the head is a place of its own.
    e.run('set_caption_style', { style: { y: 0.25 } });
    e.run('set_sequence', { aspect: '16:9' });
    expect(look(e).y).toBeGreaterThan(0.3);
    e.run('set_sequence', { aspect: '9:16' });
    e.run('set_caption_style', { style: { y: -0.3 } });
    e.run('set_sequence', { aspect: '16:9' });
    expect(look(e).y).toBe(-0.3);
  });

  it('is moved clear of the buttons, and back to where it was chosen where there are none', () => {
    const e = talk(null);
    e.run('set_usual_captions', { where: ['brand'], preset: 'punch', style: { y: 0.42 } });
    e.run('add_captions', {});
    const [{ y }, area] = [look(e), areaFor(e.project, e.seq)!];
    expect(y + captionHeight(look(e), e.seq) / 2).toBeCloseTo(0.5 - area.bottom, 2);
    e.run('set_sequence', { aspect: '16:9' });
    expect(look(e).y).toBeGreaterThan(y);
    expect(wornCaptions(e.project, e.seq, e.track('captions')).y).toBe(0.42);
  });
});

describe('faces in the frame', () => {
  it('are found where the picture was moved to, up to the lips', () => {
    const e = talk(from(0.3, 0.7));
    const [clip] = e.track('main').clips;
    e.run('set_clip', { clipIds: [clip!.id], scale: 0.5, y: 0.25 });
    const [face] = facesAt(e.project, e.seq, 30);
    expect(face!.cy / 1920).toBeCloseTo(0.75 - 0.4 * 0.5 * 0.06, 2);
    expect(face!.height / 1920).toBeCloseTo(0.4 * 0.5 * 0.88, 2);
  });
  it('do not count in the background, behind something else, or outside', () => {
    const small = talk(from(0.5, 0.54, 0.05));
    expect(facesAt(small.project, small.seq, 30)).toEqual([]);
    const e = talk(from(0.3, 0.7));
    expect(facesAt(e.project, e.seq, 30)).toHaveLength(1);
    expect(facesAt(e.project, e.seq, 3000)).toEqual([]);
    e.run('add_clip', { assetId: 'ast_tall', at: 0, trackId: undefined, role: 'broll' });
    expect(facesAt(e.project, e.seq, 30)).toEqual([]);
  });
  it('are found on a timeline inside of this one', () => {
    const e = talk(from(0.3, 0.7));
    const before = facesAt(e.project, e.seq, 30);
    e.run('nest_clips', { clipIds: e.track('main').clips.map((c) => c.id) });
    const [face] = facesAt(e.project, e.seq, 30);
    expect(face!.cy).toBeCloseTo(before[0]!.cy, 0);
  });
});

describe('a name label', () => {
  const labelled = (face: FaceBox | null): { e: Editor; overFace: number; overCaptions: number; y: number } => {
    const e = talk(face);
    e.run('add_captions', { preset: 'punch' });
    e.run('add_name_labels', {});
    const clip = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.text)!;
    const taken = takenBy(e.project, e.seq, clip)!;
    const box = { cx: taken.cx, cy: (0.5 + taken.y) * e.seq.height, width: taken.width, height: taken.height, rotation: 0 };
    const [seen] = facesAt(e.project, e.seq, clip.start + 10);
    return { e, y: taken.y, overFace: seen ? overlap(box, seen) : 0, overCaptions: overlap(box, captionBand(look(e), e.seq)) };
  };
  it('is in the lower third, and neither on the face nor on the captions', () => {
    for (const face of [null, from(0.2, 0.45), from(0.3, 0.7), from(0.25, 0.74)]) {
      const { overFace, overCaptions, y } = labelled(face);
      expect([overFace, overCaptions], JSON.stringify(face)).toEqual([0, 0]);
      if (!face) expect(y).toBeGreaterThan(0);
    }
  });

  it('stands above the hair when there is room, and on it rather than on the face or the captions when there is none', () => {
    const over = (face: FaceBox) => {
      const { e } = labelled(face);
      const clip = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.text)!;
      return coveredBy(e.project, e.seq, clip, ['hair']).share;
    };
    expect(over(from(0.36, 0.7))).toBe(0);
    expect(over(from(0.25, 0.74))).toBeGreaterThan(0);
  });
});
