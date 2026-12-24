import { describe, expect, it } from 'vitest';
import { shotOfSound, soundsOf } from '../alternates';
import { splitOf, splitsIn } from '../splitScreen';
import { checkSequence, clipEnd, findClip, sourceTimeAt } from '../timeline';
import { Editor } from './testing';
import { talk } from './testingTalk';

const TALK = { ast_wide: { words: Array.from({ length: 100 }, (_, i) => ({ text: `word${i}`, start: i * 0.55, end: i * 0.55 + 0.45 })) }, ast_tall: { words: [] } } as never;

/** A talk of 4 s above a phone video, then a picture for 3 s and another piece of the talk for 4 s. */
function shared(closed = false) {
  const e = new Editor({ transcripts: TALK });
  const add = (assetId: string, from: number, duration: number) => e.run('add_clip', { assetId, from, duration, mode: 'append' }).clipId;
  const ids = { talk: add('ast_wide', 1, 4), phone: add('ast_tall', 2, 4), still: add('ast_still', 0, 3), last: add('ast_wide', 30, 4) };
  if (closed) e.run('keep_closed_up', { on: true });
  e.run('split_screen', { clipIds: [ids.talk, ids.phone] });
  return { e, ...ids };
}

/** What is seen from cut to cut: "0-120 wide/tall" where two share the frame, "120-210 still" where one fills it, and a + between those that cover each other. */
function seen(e: Editor): string[] {
  const pictures = e.seq.tracks.flatMap((t) => (t.kind === 'video' ? t.clips.filter((c) => ['video', 'image', 'sequence'].includes(c.kind)) : []));
  const edges = [...new Set(pictures.flatMap((c) => [c.start, clipEnd(c)]))].sort((a, b) => a - b);
  const name = (clip: { name: string }) => clip.name.split('.')[0]!;
  return edges.slice(0, -1).flatMap((from, i) => {
    const there = pictures.filter((c) => c.start <= from && clipEnd(c) > from);
    const split = there.length ? splitOf(e.project, e.seq, there[0]!.id) : null;
    const others = there.filter((c) => !split?.parts.some((p) => p.clip.id === c.id)).map(name);
    const together = split ? [split.parts.map((p) => name(p.clip)).join(split.look?.layout === 'columns' ? '|' : split.look ? '/' : '?')] : [];
    return there.length ? [`${from}-${edges[i + 1]} ${[...together, ...others].join('+')}`] : [];
  });
}
/** The same edit on a row with gaps and on one that is kept closed. */
function both(edit: (x: ReturnType<typeof shared>) => void, open: string[], closed = open): void {
  for (const isClosed of [false, true]) {
    const x = shared(isClosed);
    edit(x);
    expect(seen(x.e), isClosed ? 'kept closed' : 'with gaps').toEqual(isClosed ? closed : open);
    expect(checkSequence(x.e.seq, x.e.project)).toEqual([]);
  }
}

describe('shots that share the frame stay together', () => {
  it('at first', () => both(() => {}, ['0-120 wide/tall', '120-210 still', '210-330 wide']));

  it('when one of them is trimmed', () => {
    both(({ e, talk }) => e.run('trim_clip', { clipId: talk, end: 3 }), ['0-90 wide/tall', '120-210 still', '210-330 wide'], ['0-90 wide/tall', '90-180 still', '180-300 wide']);
    both(({ e, phone }) => e.run('trim_clip', { clipId: phone, startBy: 1, ripple: 'track' }), ['0-90 wide/tall', '90-180 still', '180-300 wide']);
  });

  it('when they are cut, with a link of its own for every piece', () => {
    both(({ e, talk }) => {
      e.run('split_clip', { at: 1, clipIds: [talk] });
      e.run('trim_clip', { clipId: talk, startBy: 0.5, ripple: 'track' });
      e.run('split_clip', { at: 1 });
    }, ['0-15 wide/tall', '15-30 wide/tall', '30-105 wide/tall', '105-195 still', '195-315 wide']);
    const { e } = shared();
    e.run('split_clip', { at: 1 });
    e.run('split_clip', { at: 2 });
    const links = e.track('main').clips.slice(0, 3).map((c) => c.linkId);
    expect(new Set(links).size).toBe(3);
  });

  it('when something is put between them, over their end, or cut out of them', () => {
    const insert = ({ e }: ReturnType<typeof shared>) => e.run('add_clip', { assetId: 'ast_still', duration: 1, at: 2, mode: 'insert', role: 'main' });
    both(insert, ['0-60 wide/tall', '60-90 still', '90-150 wide/tall', '150-240 still', '240-360 wide']);
    const over = ({ e }: ReturnType<typeof shared>) => e.run('add_clip', { assetId: 'ast_still', duration: 2, at: 3, mode: 'overwrite', role: 'main' });
    both(over, ['0-90 wide/tall', '90-150 still', '150-210 still', '210-330 wide']);
    both(({ e }) => e.run('delete_ranges', { ranges: [{ start: 1, end: 2 }] }), ['0-30 wide/tall', '30-90 wide/tall', '90-180 still', '180-300 wide']);
  });

  it('takes nothing for a piece of them that was put there anew', () => {
    // Another moment of the same recording, in the middle of the two.
    both(({ e }) => e.run('add_clip', { assetId: 'ast_wide', from: 40, duration: 1, at: 2, mode: 'insert', role: 'main' }), ['0-60 wide/tall', '60-90 wide', '90-150 wide/tall', '150-240 still', '240-360 wide']);
  });

  it('when they are moved, copied, all deleted, or change their speed', () => {
    both(({ e, talk }) => e.run('move_clips', { clipIds: [talk], to: 7, mode: 'insert' }), ['0-90 still', '90-210 wide/tall', '210-330 wide']);
    both(({ e, talk, phone }) => e.run('delete_clips', { clipIds: [talk, phone], ripple: 'track' }), ['0-90 still', '90-210 wide']);
    both(({ e, talk }) => e.run('set_speed', { clipId: talk, speed: 2, ripple: 'track' }), ['0-60 wide/tall', '60-150 still', '150-270 wide']);
    const { e, talk, phone } = shared();
    e.run('duplicate_clips', { clipIds: [talk, phone] });
    const splits = e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'video' && splitOf(e.project, e.seq, c.id));
    expect(new Set(splits.map((c) => c.linkId)).size).toBe(2);
  });

  it('wherever a cut beside them goes', () => {
    both(({ e, still }) => e.run('roll_edit', { clipId: still, by: 0.5 }), ['0-135 wide/tall', '135-210 still', '210-330 wide']);
    both(({ e, still }) => e.run('roll_edit', { clipId: still, by: -0.5 }), ['0-105 wide/tall', '105-210 still', '210-330 wide']);
    both(({ e, talk, still }) => e.run('swap_clips', { clipId: talk, withId: still }), ['0-90 still', '90-210 wide/tall', '210-330 wide']);
  });

  it('when a title between them and the next shot makes the story longer', () => {
    const { e, still } = shared(true);
    // Everything behind the inserted shot goes along with it, the two that share the frame as one.
    e.run('add_clip', { assetId: 'ast_still', duration: 2, at: 0, mode: 'insert', role: 'main' });
    expect(seen(e)).toEqual(['0-60 still', '60-180 wide/tall', '180-270 still', '270-390 wide']);
    e.run('delete_clips', { clipIds: [still], ripple: 'track' });
    expect(seen(e)).toEqual(['0-60 still', '60-180 wide/tall', '180-300 wide']);
  });
});

describe('two moments of one recording at once', () => {
  it('each have their own sound, also when it lies on a track of its own', () => {
    const e = new Editor({ transcripts: TALK });
    const [one, two] = [3, 20].map((from) => e.run('add_clip', { assetId: 'ast_wide', from, duration: 4, mode: 'append' }).clipId) as [string, string];
    for (const clipId of [one, two]) e.run('detach_audio', { clipId });
    e.run('split_screen', { clipIds: [one, two] });
    const soundOf = (id: string) => soundsOf(e.seq, e.project.assets, e.clip(id)).map((s) => s.clip);
    expect([one, two].map((id) => soundOf(id).map((s) => s.sourceIn))).toEqual([[3], [20]]);
    for (const id of [one, two]) expect(shotOfSound(e.seq, e.project.assets, soundOf(id)[0]!)!.id).toBe(id);
    const [first, second] = [one, two].map((id) => soundOf(id)[0]!.id) as [string, string];
    e.run('split_screen', { clipIds: [one], heard: [two] });
    expect([e.clip(first).audio.muted, e.clip(second).audio.muted]).toEqual([true, false]);
    // Slipping one of them takes its own sound along and leaves the other.
    e.run('slip_clip', { clipId: two, by: 1 });
    expect([one, two].map((id) => [e.clip(id).sourceIn, ...soundOf(id).map((s) => s.sourceIn)])).toEqual([[3, 3], [21, 21]]);
  });
});

describe('a line that is spoken over shots', () => {
  it('stays with them when the large one of a corner changes places with what lies below it', () => {
    const e = new Editor({ transcripts: TALK });
    const add = (assetId: string, from: number, duration: number) => e.run('add_clip', { assetId, from, duration, mode: 'append' }).clipId;
    const [, phone, still] = [add('ast_still', 0, 2), add('ast_tall', 1, 4), add('ast_still', 0, 3)];
    e.run('split_screen', { clipIds: [phone, still] });
    const { clipId: line } = e.run('add_clip', { assetId: 'ast_voice', at: 2.5, role: 'voice', mode: 'place' });
    const before = [e.clip(line).start, ...e.track('main').clips.map((c) => c.start)];
    e.run('split_screen', { clipIds: [still, phone], layout: 'corner' });
    expect([e.clip(line).start, ...e.track('main').clips.map((c) => c.start)]).toEqual(before);
    expect(e.lastNotes).toEqual([]);
  });
});

describe('a shot that loses the others', () => {
  it('fills the frame again, for as long as it is alone', () => {
    both(({ e, phone }) => e.run('trim_clip', { clipId: phone, end: 3, alone: true }), ['0-90 wide/tall', '90-120 wide', '120-210 still', '210-330 wide']);
    both(({ e, phone }) => e.run('delete_clips', { clipIds: [phone], alone: true }), ['0-120 wide', '120-210 still', '210-330 wide']);
    both(({ e, phone }) => e.run('move_clips', { clipIds: [phone], to: 8, alone: true }), ['0-120 wide', '120-210 still', '210-240 wide', '240-330 wide+tall', '330-360 tall']);
  });

  it('fills the frame when the other one is deleted, whichever that is, and its place does not close', () => {
    for (const ripple of ['none', 'track', 'all'] as const) {
      both(({ e, phone }) => {
        e.run('delete_clips', { clipIds: [phone], ripple });
        expect(e.lastNotes).toEqual([]);
      }, ['0-120 wide', '120-210 still', '210-330 wide']);
      both(({ e, talk }) => e.run('delete_clips', { clipIds: [talk], ripple }), ['0-120 tall', '120-210 still', '210-330 wide']);
    }
    // What is deleted with it leaves a hole all the same.
    both(({ e, phone, still }) => e.run('delete_clips', { clipIds: [phone, still], ripple: 'track' }), ['0-120 wide', '120-240 wide']);
  });

  it('is deleted together with its own sound, also by that', () => {
    const { e, talk, phone } = shared(true);
    const sound = e.run('detach_audio', { clipId: talk });
    const { deleted } = e.run<{ deleted: string[] }>('delete_clips', { clipIds: [sound.clipId] });
    expect(deleted).toHaveLength(2);
    expect(e.seq.tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'audio')).toEqual([]);
    expect(seen(e)[0]).toBe('0-120 tall');
    // The one that stays came down to the place on the main track.
    expect([e.track('main').clips[0]!.id, deleted.includes(phone)]).toEqual([talk, true]);
  });

  it('tells the assistant which clip shows what when one comes down to the place of another', () => {
    const { e, talk, phone } = shared(true);
    const ai = new Editor({ actor: 'ai', transcripts: TALK });
    ai.project = e.project;
    ai.run('delete_clips', { clipIds: [talk] });
    expect(ai.lastNotes.join(' ')).toContain(`${talk} shows "tall.mp4" now, and ${phone} is gone.`);
  });

  it('fills the frame where only one of them is copied', () => {
    const { e, talk, phone } = shared();
    const { newClipIds: [alone] } = e.run<{ newClipIds: string[] }>('duplicate_clips', { clipIds: [phone], at: 20, alone: true });
    expect(e.clip(alone!)).toMatchObject({ transform: { scale: 1 }, crop: { left: 0, right: 0, top: 0, bottom: 0 } });
    expect(e.clip(alone!).linkId).toBeUndefined();
    const { newClipIds } = e.run<{ newClipIds: string[] }>('duplicate_clips', { clipIds: [talk], at: 30 });
    expect(splitOf(e.project, e.seq, newClipIds[0]!)?.look?.layout).toBe('stack');
  });

  it('gives its room to those that stay', () => {
    const { e, talk, phone, still } = shared();
    e.run('split_screen', { clipIds: [talk, phone, still] });
    expect(seen(e)).toEqual(['0-120 wide/tall/still', '120-240 wide']);
    e.run('delete_clips', { clipIds: [phone], alone: true });
    expect(seen(e)).toEqual(['0-120 wide/still', '120-240 wide']);
    expect(splitOf(e.project, e.seq, talk)!.look!.share).toBeCloseTo(0.5, 2);
  });

  it('stays as it lies when somebody has taken the link off, or put it by hand', () => {
    const { e, talk, phone } = shared();
    e.run('set_clip', { clipIds: [phone], y: 0.2 });
    expect(seen(e)[0]).toBe('0-120 wide?tall');
    e.run('trim_clip', { clipId: talk, end: 3 });
    expect([seen(e)[0], e.clip(phone).transform.y]).toEqual(['0-90 wide?tall', 0.2]);
    e.run('link_clips', { clipIds: [talk, phone], action: 'unlink' });
    e.run('trim_clip', { clipId: talk, end: 2 });
    expect([clipEnd(e.clip(talk)), clipEnd(e.clip(phone)), e.clip(phone).transform.y]).toEqual([60, 90, 0.2]);
  });
});

describe('other edits that know about it', () => {
  it('another shape of the frame turns it', () => {
    const { e } = shared();
    e.run('set_sequence', { aspect: '16:9' });
    expect(seen(e)[0]).toBe('0-120 wide|tall');
    e.run('set_sequence', { aspect: '9:16' });
    expect(seen(e)[0]).toBe('0-120 wide/tall');
  });

  it('a nest takes both, and they share the frame in there', () => {
    const { e, phone } = shared();
    const { clipId } = e.run('nest_clips', { clipIds: [phone], name: 'Both' });
    expect(seen(e)).toEqual(['0-120 Both', '120-210 still', '210-330 wide']);
    const inside = e.project.sequences[e.clip(clipId).sequenceId!]!;
    expect(splitsIn(e.project, inside).map((s) => [s.look?.layout, s.parts.map((p) => p.clip.name)])).toEqual([['stack', ['wide.mp4', 'tall.mp4']]]);
  });

  it('but nothing leaves a locked track when a shot before it gets shorter', () => {
    const e = new Editor();
    const add = (assetId: string, from: number, more = {}) => e.run('add_clip', { assetId, from, duration: 4, mode: 'append', ...more }).clipId;
    const before = add('ast_wide', 0);
    const three = [add('ast_wide', 20), add('ast_tall', 2), add('ast_still', 0)];
    e.run('split_screen', { clipIds: three });
    const above = splitOf(e.project, e.seq, three[0]!)!.parts.at(-1)!;
    e.run('set_track', { trackId: above.track.id, locked: true });
    e.run('trim_clip', { clipId: before, endBy: -1, ripple: 'all' });
    expect(e.seq.tracks.find((t) => t.id === above.track.id)!.clips).toEqual([above.clip]);
    expect(e.seq.tracks.filter((t) => t.kind === 'video').flatMap((t) => t.clips)).toHaveLength(4);
  });

  it('another file takes the part of the one before it', () => {
    const { e, phone } = shared();
    e.run('replace_media', { clipIds: [phone], assetId: 'ast_still' });
    expect(seen(e)[0]).toBe('0-120 wide/still');
    expect(splitOf(e.project, e.seq, phone)!.look).toMatchObject({ layout: 'stack' });
    const title = e.run('add_text', { text: 'Hello', at: 0, duration: 1 }).clipId;
    expect(() => e.run('replace_media', { clipIds: [title], assetId: 'ast_still' })).toThrow('shows no file that another one could stand in for');
  });

  it('framing finds a face inside the part, and quicker cuts leave it alone', () => {
    const { e, talk } = shared();
    // Somebody sits at the left of the wide picture.
    const faces = { interval: 0.5, samples: Array.from({ length: 120 }, () => [{ x: 0.2, y: 0.4, w: 0.1, h: 0.18, talk: 0.5 }]) };
    e.project = { ...e.project, assets: { ...e.project.assets, ast_wide: { ...e.project.assets.ast_wide!, faces } } };
    expect(() => e.run('auto_reframe', {})).not.toThrow();
    const middle = ({ crop }: ReturnType<typeof e.clip>) => crop.left + (1 - crop.left - crop.right) / 2;
    expect(middle(e.clip(talk))).toBeCloseTo(0.5, 2);
    e.run('auto_reframe', { clipIds: [talk] });
    expect(middle(e.clip(talk))).toBeLessThan(0.35);
    expect(() => e.run('punch_ins', { clipIds: [talk] })).toThrow('two pictures at once');
    expect(seen(e)[0]).toBe('0-120 wide/tall');
  });

  it('a transition at its beginning is there for all of it', () => {
    const { e, talk, phone, still } = shared();
    e.run('swap_clips', { clipId: talk, withId: still });
    e.run('set_transition', { clipIds: [talk], type: 'dissolve', seconds: 0.4 });
    expect([e.clip(talk).transitionIn?.type, e.clip(phone).transitionIn?.type]).toEqual(['dissolve', 'dissolve']);
  });

  it('a transition at its end leaves out what lies on a track that nobody may change', () => {
    for (const [shut, actor] of [[null, 'human'], ['locked', 'human'], ['aiLocked', 'ai']] as const) {
      const { e, phone, still } = shared(true);
      const { id: trackId } = findClip(e.seq, phone)!.track;
      if (shut) e.run('set_track', { trackId, [shut]: true });
      e.run('set_transition', { clipIds: [still], type: 'dissolve', seconds: 0.4 }, { actor });
      expect(e.clip(still).transitionIn, String(shut)).toMatchObject({ type: 'dissolve', align: shut ? 'center' : 'end' });
      expect(e.clip(phone).transitionOut?.type, String(shut)).toBe(shut ? undefined : 'dissolve');
      e.run('set_transition', { clipIds: [still], type: null }, { actor });
      expect([e.clip(still).transitionIn, e.clip(phone).transitionOut]).toEqual([undefined, undefined]);
    }
  });
});

describe('a frame of a talk that two cameras share', () => {
  const SHOTS = [['tom', 0, 4], ['ruth', 4, 9], ['tom', 9, 14]].map(([assetId, start, end]) => ({ assetId, start, end }));
  /** The camera of Ruth and the one for both, from the frame at which the first shot ends. */
  function shares(seconds: number) {
    const { e, cut, sounds } = talk();
    cut({ shots: SHOTS });
    if (seconds) e.run('voice_first', { seconds });
    e.run('show_camera', { assetId: 'all', clipIds: [e.track('main').clips[1]!.id], beside: true });
    const small = () => e.seq.tracks.flatMap((t) => (t.role === 'main' ? [] : t.clips.filter((c) => c.assetId === 'all')));
    /** From where to where every small picture is seen, and the second of the talk at which it and the large one are there. */
    const spans = () => small().map((c) => {
      const large = e.track('main').clips.find((shot) => shot.linkId === c.linkId)!;
      const at = (clip: typeof c) => Math.round((sourceTimeAt(clip, c.start - clip.start, 30) - 1 / 60) * 1000) / 1000;
      return { small: [c.start, clipEnd(c)], large: [large.start, clipEnd(large)], shows: [at(c), at(large)] };
    });
    return { e, sounds, spans };
  }

  it('shows one moment in both when a shot goes into its middle and its voice was heard first', () => {
    const { e, sounds, spans } = shares(0.5);
    expect(spans()).toEqual([{ small: [147, 270], large: [147, 270], shows: [4.9, 4.9] }]);
    // Of its first part one second is heard, and three frames were seen.
    e.run('move_clips', { clipIds: [e.track('main').clips[0]!.id], to: 5, mode: 'insert' });
    expect(spans()).toEqual([{ small: [0, 30], large: [0, 30], shows: [4, 4] }, { small: [150, 270], large: [150, 270], shows: [5, 5] }]);
    expect(sounds()).toEqual([0, 30, 150, 270]);
  });

  it.each([
    [1, 0.5, [135, 270], 4.5],
    [1, -0.5, [105, 270], 3.5],
    [2, 0.5, [120, 285], 4],
    [2, -0.5, [120, 255], 4],
  ] as const)('begins and ends as a whole where cut %s beside it moves by %s s and the sound stays', (cut, by, span, second) => {
    const { e, sounds, spans } = shares(0);
    e.run('roll_edit', { clipId: e.track('main').clips[cut]!.id, by, alone: true });
    expect(spans()).toEqual([{ small: span, large: span, shows: [second, second] }]);
    expect(sounds()).toEqual([0, 120, 270]);
    expect(checkSequence(e.seq, e.project)).toEqual([]);
  });
});
