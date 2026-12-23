import { clipEnd, findClip, makeAsset, makeProject, runCommand, type Clip, type CommandInput, type CommandName, type Project } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { arrange, bare, courseOf, cutAt, cutMeant, inFrames, leadAt, moved, neighbour, pairsOf, picturesAt, sidesOf, spare, tried, type Place } from './cut';

class Film {
  project: Project;
  constructor() {
    const film = (id: string, kind: 'video' | 'image' | 'audio', duration: number, hasAudio = kind === 'audio') => makeAsset({ id, kind, name: id, duration, width: 1920, height: 1080, fps: 30, hasAudio });
    this.project = makeProject('Test', 'edit', {
      assets: { ast_wide: film('ast_wide', 'video', 60), ast_talk: film('ast_talk', 'video', 60, true), ast_still: film('ast_still', 'image', 0), ast_voice: film('ast_voice', 'audio', 20) },
    });
  }
  get seq() { return this.project.sequences[this.project.activeSequenceId]!; }
  clip(id: string): Clip { return findClip(this.seq, id)!.clip; }
  run<N extends CommandName>(name: N, input: CommandInput<N>): { clipId: string } {
    const result = runCommand(this.project, name, input);
    ({ project: this.project } = result);
    return result.output as { clipId: string };
  }
}

/** Three shots of four seconds side by side, from the middle of a file of a minute. */
function shots() {
  const film = new Film();
  const [a, b, c] = [10, 20, 30].map((from) => film.run('add_clip', { assetId: 'ast_wide', from, to: from + 4 }).clipId) as [string, string, string];
  return { film, a, b, c, cut: { clipId: b, where: 'start' } as Place };
}
const open = (project: Project) => project.sequences[project.activeSequenceId]!;
const from = (project: Project, id: string): number => findClip(project.sequences[project.activeSequenceId]!, id)!.clip.sourceIn;

describe('the pictures of a cut', () => {
  it('are the last one before it and the first one after it', () => {
    const { film, a, b, cut } = shots();
    const [[left, right]] = pairsOf(film.seq, { kind: 'cut', ...cut, side: 'before' }) as [ReturnType<typeof pairsOf>[number]];
    expect([left.frame, left.clip!.id, left.moves]).toEqual([119, a, true]);
    expect([right.frame, right.clip!.id, right.moves]).toEqual([120, b, false]);
  });

  it('are four when a clip is slipped or slid: its own change, or those of its neighbours', () => {
    const { film, b } = shots();
    const frames = (kind: 'slip' | 'slide') => pairsOf(film.seq, { kind, clipId: b }).flat().map((s) => `${s.frame}${s.moves ? '*' : ''}`);
    expect(frames('slip')).toEqual(['119', '120*', '239*', '240']);
    expect(frames('slide')).toEqual(['119*', '120', '239', '240*']);
  });

  it('say that there is no clip at an open end', () => {
    const { film, a, c } = shots();
    expect(pairsOf(film.seq, { kind: 'cut', clipId: a, where: 'start', side: 'after' })[0]!.map((s) => [s.frame, s.clip?.id ?? null])).toEqual([[-1, null], [0, a]]);
    expect(pairsOf(film.seq, { kind: 'cut', clipId: c, where: 'end', side: 'before' })[0]!.map((s) => [s.frame, s.clip?.id ?? null])).toEqual([[359, c], [360, null]]);
    expect(sidesOf(film.project, cutAt(film.seq, { clipId: a, where: 'start' })!)).toEqual(['after']);
  });

  it('do not change where no clip touches the one that is slid', () => {
    const { film, c } = shots();
    expect(pairsOf(film.seq, { kind: 'slide', clipId: c }).flat().map((s) => s.moves)).toEqual([true, false, false, false]);
  });

  it('leave out the transition at the cut, and only that one', () => {
    const { film, b, c, cut } = shots();
    film.run('set_transition', { clipIds: [b, c], type: 'dissolve' });
    const plain = bare(film.project, pairsOf(film.seq, { kind: 'cut', ...cut, side: 'both' }));
    const clips = plain.sequences[plain.activeSequenceId]!.tracks.flatMap((t) => t.clips);
    expect(clips.filter((clip) => clip.transitionIn).map((clip) => clip.id)).toEqual([c]);
    expect(film.clip(b).transitionIn).toBeDefined();
    const { film: other, cut: place } = shots();
    expect(bare(other.project, pairsOf(other.seq, { kind: 'cut', ...place, side: 'both' }))).toBe(other.project);
  });
});

describe('the pictures while a clip runs on', () => {
  it('are those the cut would have if it were put there', () => {
    const { film, a, b, cut } = shots();
    film.run('set_transition', { clipIds: [b], type: 'dissolve' });
    const { project, pairs } = picturesAt(film.project, { kind: 'cut', ...cut, side: 'both' }, 12, false);
    expect(pairs[0]!.map((shot) => [shot.frame, shot.clip!.id, shot.clip!.duration])).toEqual([[131, a, 132], [132, b, 108]]);
    expect(findClip(open(project), b)!.clip.transitionIn).toBeUndefined();
    // Where it cannot be put, they stay as they are.
    expect(picturesAt(film.project, { kind: 'slip', clipId: b }, 12, false).pairs).toHaveLength(2);
  });
});

describe('the frames that were moved', () => {
  it('are counted for each side', () => {
    const { film, a, b, cut } = shots();
    const [thenA, thenB] = [film.clip(a), film.clip(b)];
    const after = (project: Project) => {
      const seq = project.sequences[project.activeSequenceId]!;
      return [moved(thenA, findClip(seq, a)!.clip, 'end', 30), moved(thenB, findClip(seq, b)!.clip, 'start', 30)];
    };
    expect(after(tried(film.project, cut, 'both', 5, false)!)).toEqual([5, 5]);
    expect(after(tried(film.project, cut, 'before', -3, false)!)).toEqual([-3, 0]);
    expect(after(tried(film.project, cut, 'after', 7, false)!)).toEqual([0, 7]);
  });

  it('count in the file when a clip is slipped, also at another speed', () => {
    const { film, b } = shots();
    film.run('set_speed', { clipId: b, speed: 2 });
    const then = film.clip(b);
    film.run('slip_clip', { clipId: b, by: 1 });
    expect([moved(then, film.clip(b), 'start', 30), moved(then, film.clip(b), 'end', 30)]).toEqual([15, 15]);
  });

  it('are written with a sign', () => expect([inFrames(12), inFrames(-1), inFrames(0)]).toEqual(['+12 frames', '−1 frame', '0 frames']));
});

describe('trimming in the view', () => {
  it('moves only the cut with both sides, and lets the rest follow with one', () => {
    const { film, a, b, c, cut } = shots();
    const spans = (project: Project | null) => [a, b, c].map((id) => [findClip(project!.sequences[project!.activeSequenceId]!, id)!.clip].map((clip) => [clip.start, clipEnd(clip)])[0]);
    expect(spans(tried(film.project, cut, 'both', 5, false))).toEqual([[0, 125], [125, 240], [240, 360]]);
    expect(spans(tried(film.project, cut, 'before', 5, false))).toEqual([[0, 125], [125, 245], [245, 365]]);
    expect(spans(tried(film.project, cut, 'after', 5, false))).toEqual([[0, 120], [120, 235], [235, 355]]);
    expect(film.project).toBe(tried(film.project, cut, 'after', 0, false));
  });

  it('cannot trim a side that is not there', () => {
    const { film, a } = shots();
    expect(tried(film.project, { clipId: a, where: 'start' }, 'both', 5, false)).toBeNull();
  });

  it('knows what a file still has, and that a still never runs out', () => {
    const { film, a, b } = shots();
    expect([spare(film.project, film.clip(a), 'end'), spare(film.project, film.clip(b), 'start')]).toEqual([46, 20]);
    const still = film.run('add_clip', { assetId: 'ast_still', at: 20, duration: 2 }).clipId;
    expect(spare(film.project, film.clip(still), 'end')).toBeNull();
  });
});

describe('the picture without its sound', () => {
  /** Two shots in which somebody speaks, and a still behind them. */
  function talk() {
    const film = new Film();
    const [a, b] = [10, 20].map((from) => film.run('add_clip', { assetId: 'ast_talk', from, to: from + 4 }).clipId) as [string, string];
    const still = film.run('add_clip', { assetId: 'ast_still', duration: 2, mode: 'append' }).clipId;
    return { film, a, b, still };
  }
  const at = (project: Project, clipId: string, where: 'start' | 'end' = 'start') => cutAt(open(project), { clipId, where })!;

  it('is offered wherever a shot is heard', () => {
    const { film, a, b, still } = talk();
    const sides = (clipId: string, where?: 'end') => sidesOf(film.project, at(film.project, clipId, where)).includes('alone');
    expect([sides(a), sides(b), sides(still), sides(still, 'end')]).toEqual([true, true, true, false]);
    // The hole in front of it would close at once.
    film.run('keep_closed_up', { on: true });
    expect([sides(a), sides(b)]).toEqual([false, true]);
  });

  it('makes a J or an L cut, which can be taken back from the cut of the sound as well', () => {
    const { film, b } = talk();
    for (const lead of [12, -12]) {
      const parted = tried(film.project, { clipId: b, where: 'start' }, 'alone', lead, false)!;
      const sounds = open(parted).tracks.find((t) => t.role === 'voice')!.clips;
      expect(sounds.map((c) => [c.start, clipEnd(c)])).toEqual([[0, 120], [120, 240]]);
      expect([at(parted, b), at(parted, sounds[1]!.id)].map((cut) => leadAt(parted, cut))).toEqual([lead, lead]);
      const together = tried(parted, { clipId: sounds[1]!.id, where: 'start' }, 'alone', lead, false)!;
      expect(leadAt(together, at(together, b))).toBe(0);
    }
  });

  it('is what runs on while somebody looks for the place, and is trimmed alone at an open end', () => {
    const { film, b } = talk();
    const course = courseOf(film.project, { clipId: b, where: 'start' }, 'alone', 1, false)!;
    expect([course.runs, course.from, course.by(130)]).toEqual(['before', 120, 11]);
    const only = new Film();
    const { clipId } = only.run('add_clip', { assetId: 'ast_talk', from: 10, to: 14 });
    const shorter = tried(only.project, { clipId, where: 'end' }, 'alone', -30, true)!;
    expect(open(shorter).tracks.flatMap((t) => t.clips.map((c) => [t.role, clipEnd(c)]))).toEqual([['main', 90], ['voice', 120]]);
  });
});

describe('playing around a cut to find its place', () => {
  /** The moment in the file that is seen at a frame of what is played. */
  const seen = (project: Project, id: string, frame: number) => from(project, id) + (frame - findClip(project.sequences[project.activeSequenceId]!, id)!.clip.start) / 30;

  it('lets the clip before the cut run on, and cuts behind the last picture that was seen', () => {
    const { film, a, cut } = shots();
    const course = courseOf(film.project, cut, 'both', 1, false)!;
    expect(course.from).toBe(120);
    expect(seen(course.project, a, 120)).toBeCloseTo(14);
    expect(course.runs).toBe('before');
    // Stopped ten frames later: these ten and the one on screen belong to the clip now.
    expect(course.by(130)).toBe(11);
    // Something has to stay of the clip behind the cut.
    expect(course.by(course.last)).toBe(119);
  });

  it('shows what came before the other clip when it runs backwards', () => {
    const { film, b, cut } = shots();
    const course = courseOf(film.project, cut, 'both', -1, false)!;
    expect(course.from).toBe(119);
    expect(seen(course.project, b, 119)).toBeCloseTo(20 - 1 / 30);
    expect(course.by(110)).toBe(-10);
    expect(course.by(course.first)).toBe(-119);
  });

  it('stays with one clip when only that one is trimmed', () => {
    const { film, a, b, cut } = shots();
    const [on, back] = [courseOf(film.project, cut, 'before', 1, false)!, courseOf(film.project, cut, 'before', -1, false)!];
    expect([seen(on.project, a, on.from), on.by(on.from), seen(back.project, a, back.from), back.by(back.from - 4)]).toEqual([14, 1, 14 - 1 / 30, -4].map((n) => expect.closeTo(n)));
    const [later, earlier] = [courseOf(film.project, cut, 'after', 1, false)!, courseOf(film.project, cut, 'after', -1, false)!];
    expect(seen(later.project, b, later.from)).toBeCloseTo(20);
    expect(later.by(later.from + 6)).toBe(6);
    expect(seen(earlier.project, b, earlier.from)).toBeCloseTo(20 - 1 / 30);
    expect(earlier.by(earlier.from)).toBe(-1);
    // Everything the file has before it, and no more.
    expect(seen(earlier.project, b, earlier.first)).toBeCloseTo(0);
  });

  it('has nothing to play where the file ends', () => {
    const film = new Film();
    const a = film.run('add_clip', { assetId: 'ast_wide', from: 50, to: 60 }).clipId;
    const b = film.run('add_clip', { assetId: 'ast_wide', from: 0, to: 4 }).clipId;
    const cut: Place = { clipId: b, where: 'start' };
    expect([courseOf(film.project, cut, 'both', 1, false), courseOf(film.project, cut, 'before', 1, false), courseOf(film.project, cut, 'after', -1, false)]).toEqual([null, null, null]);
    expect(courseOf(film.project, cut, 'before', -1, false)!.by(290)).toBe(-9);
    expect(film.clip(a).duration).toBe(300);
  });

  it('stops where the other clip has nothing left, also after turning round', () => {
    const film = new Film();
    film.run('add_clip', { assetId: 'ast_wide', from: 10, to: 14 });
    // Ten frames of its file come before it.
    const b = film.run('add_clip', { assetId: 'ast_wide', from: 1 / 3, to: 4 }).clipId;
    const cut: Place = { clipId: b, where: 'start' };
    const [on, back] = [courseOf(film.project, cut, 'both', 1, false)!, courseOf(film.project, cut, 'both', -1, false)!];
    expect([on, back].map((course) => [course.by(course.first), course.by(course.last)])).toEqual([[-10, 109], [-10, 109]]);
    for (const by of [-10, 109]) expect(cutAt(open(tried(film.project, cut, 'both', by, false)!), cut)!.at).toBe(120 + by);
  });

  it('works at an open end too', () => {
    const { film, c } = shots();
    const course = courseOf(film.project, { clipId: c, where: 'end' }, 'before', 1, false)!;
    expect([course.from, seen(course.project, c, course.from), course.last]).toEqual([360, expect.closeTo(34), 360 + 26 * 30 - 1]);
  });
});

describe('which cut is meant', () => {
  it('goes from cut to cut on the same track, up to both ends', () => {
    const { film, a, b, c } = shots();
    const names = (place: Place): string[] => {
      const next = neighbour(film.seq, place, 1);
      return next ? [`${next.clipId} ${next.where}`, ...names(next)] : [];
    };
    expect(names({ clipId: a, where: 'start' })).toEqual([`${b} start`, `${c} start`, `${c} end`]);
    expect(neighbour(film.seq, { clipId: a, where: 'start' }, -1)).toBeNull();
  });

  it('is one of the selected sound, which has no transition', () => {
    const { film, b } = shots();
    const [one, two] = [0, 5].map((start) => film.run('add_clip', { assetId: 'ast_voice', at: start, from: start, duration: 5 }).clipId) as [string, string];
    expect(cutMeant(film.seq, null, [one], 0)).toMatchObject({ clipId: two, where: 'start', at: 150 });
    expect(cutMeant(film.seq, null, [], 130)).toMatchObject({ clipId: b, where: 'start', at: 120 });
  });

  it('is the nearer end when there is only one clip, and nothing in an empty video', () => {
    const film = new Film();
    expect(cutMeant(film.seq, null, [], 0)).toBeNull();
    const only = film.run('add_clip', { assetId: 'ast_wide', from: 5, to: 8 }).clipId;
    expect(cutMeant(film.seq, null, [], 70)).toMatchObject({ clipId: only, where: 'end', at: 90 });
  });
});

describe('the size of the pictures', () => {
  it('puts upright pictures side by side and wide ones in two rows', () => {
    const upright = arrange({ width: 700, height: 420 }, 9 / 16, 2, 34);
    expect(upright.stacked).toBe(false);
    const wide = arrange({ width: 700, height: 420 }, 16 / 9, 2, 34);
    expect(wide.stacked).toBe(true);
    for (const [size, pairs] of [[upright, 2], [wide, 1]] as const) expect(size.width * 2 * pairs + 4 * pairs + 20 * (pairs - 1)).toBeLessThanOrEqual(700);
    expect(wide.height * 2 + 34 * 2 + 20).toBeLessThanOrEqual(420);
  });

  it('is never negative', () => expect(arrange({ width: 10, height: 10 }, 1, 2, 34)).toMatchObject({ width: 0, height: 0 }));
});
