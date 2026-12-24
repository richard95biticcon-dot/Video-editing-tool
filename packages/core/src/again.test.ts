import { describe, expect, it } from 'vitest';
import { macroOf, needsClips, rehearse, repeatable, REPEATS, stepWords, type SavedStep } from './again';
import { COMMANDS, runCommand, type RunOptions } from './commands';
import { Editor, seeded } from './commands/testing';
import { record, type Made } from './history';
import { makeId } from './ids';
import type { Clip } from './types';

/** An editor whose history keeps the edits, as the app does. */
class Session extends Editor {
  /** Several edits in one go, as a drag or an AI reply makes them. */
  edits(...list: [name: string, input: unknown][]): unknown[] {
    const group = `g${this.now}`;
    return list.map(([name, input]) => this.make(name, input, { group }));
  }
  make<T = { clipId: string }>(name: string, input: unknown, extra: { group?: string; coalesce?: string } = {}): T {
    const { project: before } = this;
    const result = runCommand(before, name, input, this.how());
    this.now += extra.coalesce ? 100 : 5000;
    this.history = record(this.history, result, { actor: 'human', now: this.now, ...extra, made: [{ name, input, output: result.output, before }] });
    this.project = result.project;
    return result.output as T;
  }
  how(): RunOptions {
    return { newId: (p) => makeId(p, this.random), now: this.now };
  }
  get last(): { made?: Made[] } { return this.history.past.at(-1)!; }
  /** The last edit once more. */
  again(clipIds: string[], playhead?: number): ReturnType<typeof rehearse> {
    const found = repeatable(this.last);
    if ('why' in found) throw new Error(found.why);
    return this.play(found.steps, clipIds, playhead);
  }
  play(steps: SavedStep[], clipIds: string[], playhead?: number): ReturnType<typeof rehearse> {
    const done = rehearse(this.project, steps, clipIds, this.how(), playhead);
    this.project = done.project;
    return done;
  }
  why(): string {
    const found = repeatable(this.last);
    return 'why' in found ? found.why : 'It can be done again.';
  }
}

/** Three shots of four seconds each, side by side. The media are the same, so that only the clips differ. */
function three(): { e: Session; a: string; b: string; c: string } {
  const e = new Session();
  const [a, b, c] = [0, 4, 8].map((at) => e.make('add_clip', { assetId: 'ast_wide', at, from: at, to: at + 4, part: 'picture' }).clipId) as [string, string, string];
  return { e, a, b, c };
}
/** The same with sound of its own under each, linked to it. */
function withSound(): { e: Session; shots: { picture: string; sound: string }[] } {
  const { e, a, b, c } = three();
  return { e, shots: [a, b, c].map((picture) => ({ picture, sound: e.make('detach_audio', { clipId: picture, linked: true }).clipId })) };
}
const lengths = (e: Session, ids: string[]): number[] => ids.map((id) => e.clip(id).duration);
const scale = (clip: Clip): number => clip.transform.scale;

describe('the last edit on other clips', () => {
  it('sets the same on what is selected now, and only that', () => {
    const { e, a, b, c } = three();
    e.make('set_clip', { clipIds: [a], scale: 1.4, opacity: 0.5 });
    const { problems, patches, inverse } = e.again([b]);
    expect(problems).toEqual([]);
    expect([a, b, c].map((id) => [scale(e.clip(id)), e.clip(id).opacity])).toEqual([[1.4, 0.5], [1.4, 0.5], [1, 1]]);
    expect(patches.length).toBeGreaterThan(0);
    expect(inverse.length).toBeGreaterThan(0);
  });

  it('trims by as much as it did then, not to the same time', () => {
    const { e, a, b, c } = three();
    e.make('trim_clip', { clipId: a, end: 3 });
    e.again([b, c]);
    expect(lengths(e, [a, b, c])).toEqual([90, 90, 90]);
    expect([b, c].map((id) => e.clip(id).start)).toEqual([120, 240]);
    e.make('trim_clip', { clipId: c, start: 8.5 });
    e.again([b]);
    expect([e.clip(b).start, e.clip(b).duration]).toEqual([135, 75]);
  });

  it('moves by as much, and stretches to the same length', () => {
    const { e, c } = three();
    const title = e.make('add_text', { text: 'One', at: 1, duration: 2, preset: 'headline' }).clipId;
    const other = e.make('add_text', { text: 'Two', at: 5, duration: 2, preset: 'headline' }).clipId;
    e.make('move_clips', { clipIds: [title], to: 1.5 });
    e.again([other]);
    expect(e.clip(other).start).toBe(165);
    e.make('stretch_clip', { clipId: c, end: 11 });
    e.again([title]);
    expect(lengths(e, [c, title])).toEqual([90, 90]);
  });

  it('counts a time inside the clip from its start', () => {
    const { e, a, b } = three();
    e.make('freeze_frame', { clipId: a, at: 1, seconds: 0.5 });
    const from = e.clip(b).start;
    e.again([b]);
    expect(e.clip(b).duration).toBe(30);
    expect(e.seq.tracks.flatMap((t) => t.clips).some((clip) => clip.speed === 0 && clip.start === from + 30)).toBe(true);
  });

  it('puts something new at the playhead, or as far into the selected clips as it was', () => {
    const { e, a, b, c } = three();
    e.make('add_text', { text: 'Now', at: 1, duration: 1, preset: 'headline' });
    const found = repeatable(e.last) as { steps: SavedStep[] };
    expect(needsClips(found.steps, 6)).toBe(false);
    expect(needsClips(found.steps)).toBe(true);
    e.again([], 6);
    const titles = () => e.seq.tracks.flatMap((t) => t.clips).flatMap((clip) => (clip.text ? [clip.start / 30] : [])).sort((x, y) => x - y);
    expect(titles()).toEqual([1, 6]);
    e.play(found.steps, [b, c]);
    expect(titles()).toEqual([1, 5, 6, 9]);
    e.make('split_clip', { at: 2, clipIds: [a] });
    e.again([b], 11);
    expect(e.clip(b).duration).toBe(60);
  });

  it('keeps words that look like ids or marks as they were typed', () => {
    const { e } = three();
    const [one, two] = [1, 3].map((at) => e.make('add_text', { text: 'x', at, duration: 1, preset: 'headline' }).clipId) as [string, string];
    e.make('set_text', { clipIds: [one], text: 'my_video by @clip and clp_nobody' });
    e.again([two]);
    expect(e.clip(two).text!.text).toBe('my_video by @clip and clp_nobody');
  });

  it('works on the effect of the same kind', () => {
    const { e, a, b, c } = three();
    const ids = [a, b].map((id) => (e.make('add_effect', { clipIds: [id], type: 'blur' }) as unknown as { added: { effectId: string }[] }).added[0]!.effectId);
    e.make('set_effect', { clipId: a, effectId: ids[0], params: { amount: 80 } });
    const { problems } = e.again([b, c]);
    expect(e.clip(b).effects[0]!.params.amount).toBe(80);
    expect(problems.map(({ clipId, why }) => [clipId, why])).toEqual([[c, '"wide.mp4" does not have that effect.']]);
    e.make('set_keyframes', { clipId: a, path: `effects.${ids[0]}.amount`, keys: [{ t: 0, v: 0 }, { t: 1, v: 80 }] });
    e.again([b]);
    expect(Object.keys(e.clip(b).keyframes)).toEqual([`effects.${ids[1]}.amount`]);
  });
});

describe('a picture and its sound', () => {
  it('gives an edit of the picture to the picture, and one of the sound to the sound', () => {
    const { e, shots: [one, two] } = withSound();
    e.make('set_color', { clipIds: [one!.picture], exposure: 0.5 });
    expect(e.again([two!.picture, two!.sound]).problems).toEqual([]);
    expect(e.clip(two!.picture).color.exposure).toBe(0.5);
    e.make('set_audio', { clipIds: [one!.sound], volume: -6 });
    e.again([two!.picture]);
    expect([e.clip(two!.sound).audio.volume, e.clip(two!.picture).audio.volume]).toEqual([-6, 0]);
  });

  it('trims a pair once, not once for each half', () => {
    const { e, shots: [one, two] } = withSound();
    e.make('trim_clip', { clipId: one!.picture, endBy: -1 });
    e.again([two!.picture, two!.sound]);
    expect(lengths(e, [two!.picture, two!.sound])).toEqual([90, 90]);
  });
});

describe('what cannot be done again', () => {
  it('says why, by what the edit is about', () => {
    const { e, a, b } = three();
    e.make('add_track', { kind: 'video' });
    expect(e.why()).toBe('It is about a whole track, not about clips.');
    e.make('set_brand', { tone: 'calm' });
    expect(e.why()).toMatch(/library or the brand/);
    e.edits(['set_clip', { clipIds: [a], scale: 1.1 }], ['set_clip', { clipIds: [b], scale: 1.3 }]);
    expect(e.why()).toBe('It did different things to different clips.');
  });

  it('takes the same for one clip after the other as one step', () => {
    const { e, a, b, c } = three();
    e.edits(['set_clip', { clipIds: [a], scale: 1.1 }], ['set_clip', { clipIds: [b], scale: 1.1 }]);
    expect((repeatable(e.last) as { steps: SavedStep[] }).steps).toHaveLength(1);
    e.again([c]);
    expect(scale(e.clip(c))).toBe(1.1);
  });

  it('leaves out the clips it does not suit and names them, before anything is changed', () => {
    const { e, a, b, c } = three();
    const music = e.make('add_clip', { assetId: 'ast_music', at: 0 }).clipId;
    e.make('set_color', { clipIds: [a], exposure: 1 });
    const before = e.project;
    const tried = rehearse(before, (repeatable(e.last) as { steps: SavedStep[] }).steps, [b, music, c], e.how());
    expect(tried.problems).toEqual([expect.objectContaining({ clipId: music, why: 'Audio clips have no colour.' })]);
    expect(tried.made).toHaveLength(1);
    expect(e.project).toBe(before);
    expect(e.clip(b).color.exposure).toBe(0);
  });

  it('refuses steps that are not edits of clips, whoever wrote them', () => {
    const { e, a } = three();
    const tried = e.play([{ name: 'delete_sequence', input: { sequenceId: e.seq.id } }, { name: 'set_learned', input: { learned: [] } }], [a]);
    expect(tried.problems.map((p) => p.why)).toEqual(['It is not an edit of clips.', 'It is not an edit of clips.']);
    expect(tried.patches).toEqual([]);
  });

  it('only knows edits that exist, on clips where it says so', () => {
    for (const [name, needs] of REPEATS) {
      const fields = (COMMANDS.get(name)?.input as unknown as { shape: Record<string, unknown> } | undefined)?.shape ?? {};
      if (needs === 'clips') expect('clipId' in fields || 'clipIds' in fields, name).toBe(true);
      else if (needs === 'moment') expect('at' in fields, name).toBe(true);
      else expect(COMMANDS.has(name), name).toBe(true);
    }
  });
});

describe('several edits as a macro', () => {
  it('does them in their order on each clip, also on what an earlier step made', () => {
    const { e, a, b, c } = three();
    const from = e.history.past.length;
    e.make('set_color', { clipIds: [a], exposure: 0.4 });
    const copy = (e.make('duplicate_clips', { clipIds: [a], at: 20 }) as unknown as { newClipIds: string[] }).newClipIds[0]!;
    e.make('set_clip', { clipIds: [copy], scale: 1.2, opacity: 0.3 });
    const { steps, why } = macroOf(e.history.past.slice(from));
    expect(why).toEqual([null, null, null]);
    const { problems } = e.play(JSON.parse(JSON.stringify(steps)) as SavedStep[], [b, c]);
    expect(problems).toEqual([]);
    expect([b, c].map((id) => e.clip(id).color.exposure)).toEqual([0.4, 0.4]);
    expect([b, c].map((id) => scale(e.clip(id)))).toEqual([1, 1]);
    const copies = e.seq.tracks.flatMap((t) => t.clips).filter((clip) => clip.opacity === 0.3).sort((x, y) => x.start - y.start);
    expect(copies.map((clip) => [clip.start / 30, clip.color.exposure])).toEqual([[20, 0.4], [24, 0.4], [28, 0.4]]);
  });

  it('works in another project, where tracks go by their names', () => {
    const { e, a } = three();
    const from = e.history.past.length;
    e.make('add_clip', { assetId: 'ast_still', at: 1, duration: 1, trackId: e.track('broll').id });
    e.make('replace_media', { clipIds: [a], assetId: 'ast_tall' });
    e.make('move_clips', { clipIds: [a], by: 0, trackId: e.track('overlay').id });
    const { steps } = macroOf(e.history.past.slice(from));
    expect(JSON.stringify(steps)).not.toMatch(/\b(clp|trk)_/);

    const other = new Session({}, seeded(99));
    const shot = other.make('add_clip', { assetId: 'ast_wide', at: 0, from: 0, to: 4 }).clipId;
    expect(other.play(steps, [shot]).problems).toEqual([]);
    expect(other.track('broll').clips.map((clip) => [clip.start, clip.assetId])).toEqual([[30, 'ast_still']]);
    expect(other.track('overlay').clips.map((clip) => [clip.id, clip.assetId])).toEqual([[shot, 'ast_tall']]);

    const { name } = other.track('overlay');
    const without = { ...other.project, sequences: { [other.seq.id]: { ...other.seq, tracks: other.seq.tracks.filter((t) => t.role !== 'overlay') } } };
    const main = other.seq.tracks.flatMap((t) => (t.role === 'broll' ? t.clips : []))[0]!.id;
    expect(rehearse(without, steps.slice(2), [main], other.how()).problems.map((p) => p.why)).toEqual([`There is no track "${name}" on this timeline.`]);
  });

  it('can itself be done again, once for each clip', () => {
    const { e, a, b, c } = three();
    const from = e.history.past.length;
    const copy = (e.make('duplicate_clips', { clipIds: [a], at: 20 }) as unknown as { newClipIds: string[] }).newClipIds[0]!;
    e.make('trim_clip', { clipId: copy, endBy: -1 });
    const { steps } = macroOf(e.history.past.slice(from));
    const { made } = e.play(steps, [b, c]);
    expect(made).toHaveLength(4);
    expect(repeatable({ made })).toEqual({ steps });
  });

  it('keeps out what needs another clip, and says so at its place', () => {
    const { e, a, b, c } = three();
    const from = e.history.past.length;
    e.make('set_clip', { clipIds: [a], scale: 1.2 });
    e.make('paste_attributes', { fromClipId: a, clipIds: [b] });
    e.make('add_track', { kind: 'audio' });
    const { steps, why } = macroOf(e.history.past.slice(from));
    expect(steps.map((s) => s.name)).toEqual(['set_clip']);
    expect(why).toEqual([null, expect.stringMatching(/another clip/), expect.stringMatching(/whole track/)]);
    // In the same project the other clip is still there.
    e.make('set_clip', { clipIds: [b], scale: 1 });
    e.make('paste_attributes', { fromClipId: a, clipIds: [b] });
    e.again([c]);
    expect(scale(e.clip(c))).toBe(1.2);
  });

  it('does not go on with what could not be made, and says it once', () => {
    const { e, a, b } = three();
    const from = e.history.past.length;
    e.make('split_clip', { at: 3, clipIds: [a] });
    const half = e.seq.tracks.flatMap((t) => t.clips).find((clip) => clip.start === 90)!.id;
    e.make('set_clip', { clipIds: [half], scale: 1.5 });
    const { steps } = macroOf(e.history.past.slice(from));
    e.make('trim_clip', { clipId: b, endBy: -2 });
    expect(e.play(steps, [b]).problems).toHaveLength(1);
    expect(scale(e.clip(b))).toBe(1);
  });
});

it('does not animate the picture of a sound', () => {
  const { e, shots } = withSound();
  e.make('set_keyframes', { clipId: shots[0]!.picture, path: 'transform.scale', keys: [{ t: 0, v: 1 }, { t: 1, v: 1.2 }] });
  e.make('link_clips', { clipIds: [shots[1]!.picture, shots[1]!.sound], action: 'unlink' });
  const { steps } = macroOf(e.history.past.slice(-2, -1));
  const { problems, made } = rehearse(e.project, steps, [shots[1]!.sound]);
  expect([problems.map((p) => p.why), made]).toEqual([['A sound has no picture to animate.'], []]);
});

it('says in words what a step does', () => {
  const { e, a, b } = three();
  const from = e.history.past.length;
  e.make('set_color', { clipIds: [a], exposure: 0.333, lut: 'teal-orange' });
  const effectId = (e.make('add_effect', { clipIds: [a], type: 'blur', params: { amount: 30 } }) as unknown as { added: { effectId: string }[] }).added[0]!.effectId;
  e.make('set_keyframes', { clipId: a, path: `effects.${effectId}.amount`, keys: [{ t: 0, v: 0 }, { t: 1, v: 80 }] });
  e.make('set_keyframes', { clipId: a, path: 'transform.scale', keys: [{ t: 0, v: 1 }] });
  e.make('trim_clip', { clipId: a, end: 3.5, ripple: 'all' });
  e.make('add_text', { text: 'Two for\n$58', at: 1, duration: 2, preset: 'headline', in: { id: 'pop' } });
  e.make('set_audio', { clipIds: [a], muted: false, fadeIn: 0.5 });
  e.make('add_clip', { assetId: 'ast_still', at: 2, duration: 1 });
  e.make('set_transition', { clipIds: [b], type: 'dissolve', seconds: 0.5 });
  e.make('set_transition', { clipIds: [b], type: null });
  const { steps } = macroOf(e.history.past.slice(from));
  expect(steps.map((s) => stepWords(s, e.project.assets)).map((w) => `${w.title}: ${w.detail}`)).toEqual([
    'Colour: exposure 0.33, look Teal and orange', 'Add effect: Gaussian blur, amount 30', 'Keyframes: Gaussian blur, 2 keys', 'Keyframes: Scale, 1 key', 'Trim: end by -0.5 s',
    'Add text: "Two for $58", 1 s in, duration 2 s, headline, in Pop', 'Clip sound: not muted, fade in 0.5 s', 'Add clip: still.png, 2 s in, duration 1 s', 'Transition: Cross dissolve, 0.5 s', 'Transition: none',
  ]);
});

describe('what the history keeps of an edit', () => {
  it('counts one gesture as one edit', () => {
    const { e, a, b } = three();
    for (const scale of [1.1, 1.2, 1.3]) e.make('set_clip', { clipIds: [a], scale }, { coalesce: 'scale' });
    expect(e.last.made!.map((m) => m.input)).toEqual([{ clipIds: [a], scale: 1.3 }]);
    const title = e.make('add_text', { text: 'x', at: 1, duration: 1, preset: 'headline' }).clipId;
    for (let i = 0; i < 10; i++) e.make('move_clips', { clipIds: [title], by: 1 / 30 }, { coalesce: 'nudge' });
    expect(e.last.made).toHaveLength(1);
    expect(e.clip(title).start).toBe(40);
    const next = e.make('add_text', { text: 'y', at: 6, duration: 1, preset: 'headline' }).clipId;
    e.make('move_clips', { clipIds: [title], by: 1 / 30 }, { coalesce: 'a' });
    e.make('move_clips', { clipIds: [next], by: 1 / 30 }, { coalesce: 'a' });
    expect(e.last.made).toHaveLength(2);
    expect(e.clip(b).start).toBe(120);
  });
});

it('says of a step from before that its edits are not known any more', () => {
  const { steps, why } = macroOf([{ kept: true }]);
  expect([steps, why]).toEqual([[], [expect.stringContaining('before the project was opened')]]);
  expect(repeatable({ kept: true })).toEqual({ why: why[0] });
});
