import { describe, expect, it } from 'vitest';
import { Editor } from './commands/testing';
import { RAMPS } from './properties';
import { moveRamp, namedRamp, rampMoment } from './ramps';
import { sourceSpan, sourceTimeAt } from './timeline';
import type { Clip, SpeedPoint } from './types';

const FPS = 30;

describe('named speed curves', () => {
  it.each(RAMPS)('$name runs from the first to the last frame, at speeds a clip can have', ({ points, moment, about }) => {
    expect([points[0]!.t, points.at(-1)!.t]).toEqual([0, 1]);
    expect(points.every((p, i) => p.speed >= 0.05 && p.speed <= 20 && p.t > (points[i - 1]?.t ?? -1))).toBe(true);
    expect(moment.every((i) => i > 0 && i < points.length - 1)).toBe(true);
    expect(about).toMatch(/^[A-Z].*\.$/);
  });

  it('are told apart by their speeds, wherever the moment lies', () => {
    expect(new Set(RAMPS.map((r) => r.id)).size).toBe(RAMPS.length);
    for (const { id, points } of RAMPS) {
      expect(namedRamp(points)?.id).toBe(id);
      expect(namedRamp(moveRamp(points, 0.3))?.id).toBe(id);
    }
    expect(namedRamp([{ t: 0, speed: 1 }, { t: 1, speed: 3 }])).toBeUndefined();
  });
});

describe('the moment of a curve', () => {
  const hero = RAMPS.find((r) => r.id === 'hero')!.points;

  it('is the slow part, also in one without a name', () => {
    expect(rampMoment(hero)).toBeCloseTo(0.55, 5);
    expect(rampMoment([{ t: 0, speed: 1 }, { t: 0.2, speed: 0.3 }, { t: 0.3, speed: 0.3 }, { t: 1, speed: 2 }])).toBeCloseTo(0.25, 5);
    // Of two that are equally slow it is the one nearer to the middle.
    expect(rampMoment([{ t: 0, speed: 2 }, { t: 0.1, speed: 0.5 }, { t: 0.3, speed: 2 }, { t: 0.6, speed: 0.5 }, { t: 1, speed: 2 }])).toBe(0.6);
  });

  it('lies between the ends, which never move', () => {
    expect(rampMoment([{ t: 0, speed: 0.3 }, { t: 0.4, speed: 0.3 }, { t: 1, speed: 2 }])).toBeCloseTo(0.4, 5);
    expect(rampMoment([{ t: 0, speed: 3 }, { t: 0.3, speed: 2 }, { t: 0.7, speed: 1 }, { t: 1, speed: 0.3 }])).toBeCloseTo(0.7, 5);
    // Slowest in the first frame alone, which stays where it is.
    expect(rampMoment([{ t: 0, speed: 0.3 }, { t: 0.4, speed: 1 }, { t: 0.7, speed: 3 }, { t: 1, speed: 3 }])).toBeCloseTo(0.4, 5);
    const straight = [{ t: 0, speed: 1 }, { t: 1, speed: 3 }];
    expect(rampMoment(straight)).toBeNull();
    expect(moveRamp(straight, 0.2)).toEqual(straight);
  });

  it('moves with its slopes, and the points stay in order at the edges', () => {
    const later = moveRamp(hero, 0.7);
    expect(rampMoment(later)).toBeCloseTo(0.7, 5);
    expect(later[2]!.t - later[1]!.t).toBeCloseTo(0.12, 5);
    for (const to of [0, 0.02, 0.98, 1]) {
      const moved = moveRamp(hero, to);
      expect(moved.map((p) => p.speed)).toEqual(hero.map((p) => p.speed));
      expect(moved.every((p, i) => i === 0 || p.t > moved[i - 1]!.t)).toBe(true);
      expect([moved[0]!.t, moved.at(-1)!.t]).toEqual([0, 1]);
    }
  });
});

describe('laying it on a picture', () => {
  /** The second of the file that is shown at the moment of the clip's curve. */
  const shown = (clip: Clip) => sourceTimeAt(clip, rampMoment(clip.ramp!)! * clip.duration - 0.5, FPS);
  function setUp(fields: Record<string, unknown> = {}) {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', at: 2, from: 5, to: 25 });
    if (Object.keys(fields).length) e.run('set_speed', { clipId, ...fields });
    return { e, clipId };
  }

  it.each(RAMPS.flatMap(({ id }) => (['content', 'duration'] as const).flatMap((keep) => [false, true].map((reversed) => [id, keep, reversed] as const))))('%s, keeping the %s, backwards %s', (ramp, keep, reversed) => {
    const { e, clipId } = setUp({ reversed });
    const at = 11;
    const picture = sourceTimeAt(e.clip(clipId), (at - 2) * FPS, FPS);
    const span = sourceSpan(e.clip(clipId), FPS);
    e.run('set_speed', { clipId, ramp, moment: at, keep });
    const clip = e.clip(clipId);
    // One frame of a clip that runs at eight times the speed is a quarter of a second of footage.
    if (!e.lastNotes.length) expect(Math.abs(shown(clip) - picture)).toBeLessThan(0.11);
    // With a curve that is slow most of the way, a clip of the same length does not get that far.
    else expect(keep).toBe('duration');
    if (keep === 'content') expect(Math.abs(sourceSpan(clip, FPS) - span)).toBeLessThan(0.3);
    else expect(clip.duration).toBeLessThanOrEqual(20 * FPS);
    expect(namedRamp(clip.ramp!)?.id).toBe(ramp);
  });

  it('moves the curve that is there, again and again, to the same place', () => {
    const { e, clipId } = setUp({ ramp: 'hero' });
    const at = 6;
    const picture = sourceTimeAt(e.clip(clipId), (at - 2) * FPS, FPS);
    e.run('set_speed', { clipId, moment: at });
    const first = e.clip(clipId);
    expect(shown(first)).toBeCloseTo(picture, 1);
    const where = first.start / FPS + (rampMoment(first.ramp!)! * first.duration) / FPS;
    e.run('set_speed', { clipId, moment: where });
    expect(Math.abs(rampMoment(e.clip(clipId).ramp!)! - rampMoment(first.ramp!)!)).toBeLessThan(0.003);
  });

  it('keeps a curve of its own as it was drawn', () => {
    const { e, clipId } = setUp();
    const own: SpeedPoint[] = [{ t: 0, speed: 2 }, { t: 0.4, speed: 0.3 }, { t: 0.5, speed: 0.3 }, { t: 1, speed: 2 }];
    const picture = sourceTimeAt(e.clip(clipId), 14 * FPS, FPS);
    e.run('set_speed', { clipId, ramp: own, moment: 16 });
    const { ramp } = e.clip(clipId);
    expect(shown(e.clip(clipId))).toBeCloseTo(picture, 1);
    expect(ramp![2]!.t - ramp![1]!.t).toBeCloseTo(0.1, 4);
    expect(ramp!.map((p) => p.speed)).toEqual([2, 0.3, 0.3, 2]);
  });

  it('says so when it gets no nearer, when there is no curve, and when the second is somewhere else', () => {
    const { e, clipId } = setUp();
    e.run('set_speed', { clipId, ramp: 'open', moment: 21.5, keep: 'duration' });
    expect(e.lastNotes[0]).toMatch(/^The moment of the ramp lies [\d.]+ s of footage away from that picture\. Keep the footage instead/);
    expect(() => setUp().e.run('set_speed', { clipId, moment: 5 })).toThrow('has no speed ramp');
    expect(() => e.run('set_speed', { clipId, moment: 1 })).toThrow('0:01.0 is not inside that clip.');
    expect(() => e.run('set_speed', { clipId, ramp: [{ t: 0, speed: 1 }, { t: 1, speed: 3 }], moment: 5 })).toThrow('no moment in it to move');
  });

  it('counts with the next clip when nothing may move', () => {
    const { e, clipId } = setUp();
    e.run('add_clip', { assetId: 'ast_tall', at: 24 });
    const picture = sourceTimeAt(e.clip(clipId), 2 * FPS, FPS);
    e.run('set_speed', { clipId, ramp: 'open', moment: 4, ripple: 'none' });
    expect(e.lastNotes).toContain('Cut short by the next clip. Use ripple "all" to push it along.');
    expect(shown(e.clip(clipId))).toBeCloseTo(picture, 1);
  });
});
