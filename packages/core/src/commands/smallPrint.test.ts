import { describe, expect, it } from 'vitest';
import { roughBox, upright } from '../boxes';
import { undo } from '../history';
import { areaFor } from '../safe';
import type { Clip } from '../types';
import { Editor } from './testing';

/** An upright ad that ends on a green card: a promise, a button and an address, as low as the apps allow. */
function closing() {
  const e = new Editor();
  e.project = { ...e.project, kind: 'ad' };
  e.run('set_sequence', { aspect: '9:16' });
  e.run('add_solid', { color: '#1f3a34', at: 0, duration: 4, role: 'main' });
  const add = (text: string, y: number, more = {}) => e.run('add_text', { text, at: 0, duration: 4, y, in: null, loop: null, ...more }).clipId;
  return { e, promise: add('Free shipping until 31 January', -0.09, { style: { size: 58 } }), button: add('Shop now', 0.04, { preset: 'button' }), address: add('brisk.example', 0.121, { preset: 'disclaimer' }) };
}
const NOTE = 'Contains 180 mg caffeine per can';
const small = (e: Editor, more = {}): Clip => e.clip(e.run('add_text', { text: NOTE, at: 0, duration: 4, preset: 'disclaimer', ...more }).clipId);
/** Upper and lower edge as fractions of the frame from its middle. */
function edges(e: Editor, clip: Clip): [number, number] {
  const { cy, height } = upright(roughBox(e.project, e.seq, clip)!);
  return [(cy - height / 2) / e.seq.height - 0.5, (cy + height / 2) / e.seq.height - 0.5];
}

describe('small print on a card', () => {
  it('goes below everything else, and what is there moves up to make room', () => {
    const { e, promise, button, address } = closing();
    const before = e.project;
    const order = [promise, button, address, small(e).id].map((id) => edges(e, e.clip(id)));
    // One below the other, nothing on anything else, and nothing under the buttons of the apps.
    for (const [i, [top]] of order.slice(1).entries()) expect(top).toBeGreaterThan(order[i]![1]);
    expect(order.at(-1)![1]).toBeLessThanOrEqual(0.5 - areaFor(e.project, e.seq)!.bottom + 0.001);
    expect(e.clip(promise).transform.y).toBe(-0.09);
    expect(e.lastNotes.join()).toContain('moved up a little');
    expect(undo(e.project, e.history)!.project.sequences).toEqual(before.sequences);
  });

  it('can be read on a phone', () => expect(small(closing().e).text!.style.size).toBeGreaterThanOrEqual(32));

  it('leaves everything in its place where there is room below, no room at all, or a place was named', () => {
    const roomy = closing();
    roomy.e.run('delete_clips', { clipIds: [roomy.address] });
    const placed = small(roomy.e);
    expect([roomy.e.clip(roomy.button).transform.y, edges(roomy.e, placed)[0] > edges(roomy.e, roomy.e.clip(roomy.button))[1]]).toEqual([0.04, true]);

    const full = closing();
    full.e.run('set_text', { clipIds: [full.promise], text: 'Free shipping on the first pack until 31 January, and a glass with every second one', style: { size: 150 } });
    full.e.run('set_clip', { clipIds: [full.promise], y: -0.18 });
    small(full.e);
    expect([full.promise, full.button, full.address].map((id) => full.e.clip(id).transform.y)).toEqual([-0.18, 0.04, 0.121]);

    const named = closing();
    expect(small(named.e, { y: -0.3 }).transform.y).toBe(-0.3);
    expect(named.e.clip(named.address).transform.y).toBe(0.121);
  });
});
