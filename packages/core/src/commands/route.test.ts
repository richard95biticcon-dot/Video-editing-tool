import { describe, expect, it } from 'vitest';
import { alongRoute, routeDrawn, routeGone, routeLine } from '../route';
import { Editor } from './testing';

const [HERE, THERE, BEYOND] = [{ x: -0.3, y: 0.2 }, { x: 0.3, y: -0.1 }, { x: 0.1, y: 0.3 }] as const;
/** Where the places of a route are in the frame, from its centre. */
const placesOf = (e: Editor, id: string) => {
  const { shape, transform } = e.clip(id);
  return shape!.route!.places.map((p) => [transform.x + (p.x - 0.5) * shape!.width, transform.y + (p.y - 0.5) * shape!.height].map((v) => Math.round(v * 1000) / 1000));
};

const add = (e: Editor, input: object) => e.run('add_route', { places: [HERE, THERE], at: 0, ...input }) as unknown as { clipId: string; arrives: number[] };

describe('A route over a map', () => {
  it('goes through its places, and says when it gets to each of them', () => {
    const e = new Editor();
    const out = add(e, { places: [HERE, THERE, BEYOND], at: 2, duration: 6 });
    const clip = e.clip(out.clipId);
    expect(placesOf(e, out.clipId)).toEqual([[-0.3, 0.2], [0.3, -0.1], [0.1, 0.3]]);
    expect(clip.shape!.route).toMatchObject({ way: 'curved', line: 'dashed', stops: true, traveller: 'plane' });
    expect(clip.motionIn!.id).toBe('draw');
    expect(out.arrives[0]).toBe(2);
    expect(out.arrives.at(-1)).toBeCloseTo(2 + clip.motionIn!.duration / 30, 1);
    expect(out.arrives[1]).toBeGreaterThan(2.3);
    expect(add(e, { in: null }).arrives, 'all of it is there at once').toEqual([0, 0]);
  });

  it('is an arch above the straight way for a flight, whichever way it goes', () => {
    for (const places of [[{ x: 0, y: 1 }, { x: 1, y: 1 }], [{ x: 1, y: 1 }, { x: 0, y: 1 }]]) {
      const line = routeLine({ places, way: 'arch' }, 400, 100);
      const highest = Math.min(...line.points.map(([, y]) => y));
      expect(100 - highest).toBeGreaterThan(70);
      expect(100 - highest).toBeLessThan(120);
      expect(alongRoute(line, 0.5, 20).y).toBeCloseTo(highest, 0);
    }
  });

  it('knows how far along it is, and looks where it goes', () => {
    const line = routeLine({ places: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], way: 'straight' }, 300, 100);
    expect(line.at).toEqual([0, 0.75, 1]);
    expect(alongRoute(line, 0.375, 10)).toMatchObject({ x: expect.closeTo(150, 0), y: 0, turn: 0 });
    expect(alongRoute(line, 0.9, 10).turn).toBeCloseTo(Math.PI / 2);
    expect([routeGone(0), routeGone(1), routeGone(0.5)]).toEqual([0, 1, 0.5]);
    for (const gone of [0.1, 0.4, 0.8]) expect(routeGone(routeDrawn(gone))).toBeCloseTo(gone, 4);
  });

  it('keeps all other places where they are when one is moved, also after it was made larger and turned', () => {
    const e = new Editor();
    const { clipId } = add(e, {});
    e.run('set_clip', { clipIds: [clipId], scale: 2, rotation: 30 });
    e.run('set_route', { clipIds: [clipId], places: [HERE, BEYOND, THERE], way: 'straight', traveller: 'car' });
    expect(placesOf(e, clipId)).toEqual([[-0.3, 0.2], [0.1, 0.3], [0.3, -0.1]]);
    const { shape, transform } = e.clip(clipId);
    expect([transform.scale, transform.rotation, shape!.thickness]).toEqual([1, 0, 24]);
    expect(shape!.route).toMatchObject({ way: 'straight', traveller: 'car', line: 'dashed' });
  });

  it('has a colour, a thickness and a pace of its own like a mark, but stays a route', () => {
    const e = new Editor();
    const { clipId } = add(e, {});
    e.run('set_shape', { clipIds: [clipId], thickness: 20, fill: '#ff0000' });
    e.run('set_keyframes', { clipId, path: 'shape.drawn', keys: [{ t: 0, v: 0 }, { t: 4, v: 1 }] });
    expect(e.clip(clipId).shape).toMatchObject({ shape: 'route', thickness: 20, fill: '#ff0000' });
    expect(() => e.run('set_shape', { clipIds: [clipId], shape: 'rect' })).toThrow('A route stays a route');
    expect(() => e.run('set_route', { clipIds: [e.run('add_shape', { shape: 'rect', at: 0 }).clipId], way: 'arch' })).toThrow('is not a route');
    e.run('set_keyframes', { clipId, path: 'transform.x', keys: [{ t: 0, v: 0 }, { t: 1, v: 0.2 }] });
    expect(() => e.run('set_route', { clipIds: [clipId], places: [HERE, THERE] })).toThrow('moves by itself');
  });

  it('is easy to see on any map: a light line gets a dark edge', () => {
    const e = new Editor();
    const edge = (color: string) => e.clip(add(e, { color }).clipId).shape!.stroke.color;
    expect([edge('#ffffff'), edge('#d02020')]).toEqual(['#17181b', '#ffffff']);
  });
});
