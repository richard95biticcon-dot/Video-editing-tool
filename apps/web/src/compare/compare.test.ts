import type { PlayerEvents } from '@cutroom/engine';
import { makeAsset, makeProject, runCommand, writeTimeline, type CommandInput, type CommandName, type Project, type Sequence } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { carriedIn, kindOf, lengthsOf, othersOf, pairOf, spotOf, timelineIn, type Side } from './sides';
import { Together, type Running } from './together';

const active = (project: Project): Sequence => project.sequences[project.activeSequenceId]!;
const edit = <N extends CommandName>(project: Project, name: N, input: CommandInput<N>): Project => runCommand(project, name, input).project;

/** Three shots of 4 seconds each, at 30 frames a second. */
function cut(): Project {
  const project = makeProject('Launch', 'edit');
  const file = (id: string, name: string) => makeAsset({ id, kind: 'video', name, duration: 60, width: 1920, height: 1080, fps: 30, status: 'ready' } as Parameters<typeof makeAsset>[0]);
  const start: Project = { ...project, assets: { ast_a: file('ast_a', 'a.mp4'), ast_b: file('ast_b', 'b.mp4'), ast_c: file('ast_c', 'c.mp4') } };
  return ['ast_a', 'ast_b', 'ast_c'].reduce((p, assetId) => edit(p, 'add_clip', { assetId, from: 10, to: 14 }), start);
}
const shot = (project: Project, index: number) => active(project).tracks.find((t) => t.role === 'main')!.clips[index]!;
const without = (project: Project, index: number): Project => edit(project, 'delete_clips', { clipIds: [shot(project, index).id], ripple: 'all' });

describe('the two timelines', () => {
  it('finds the open timeline in an earlier version, or what it was copied from', () => {
    const first = cut();
    const copied = edit(first, 'duplicate_sequence', { name: 'Shorter' });
    const again = edit(copied, 'duplicate_sequence', { name: 'Shorter still' });
    expect(timelineIn(first, first, active(first))).toBe(first.activeSequenceId);
    expect(timelineIn(copied, again, active(again))).toBe(copied.activeSequenceId);
    expect(timelineIn(first, again, active(again))).toBe(first.activeSequenceId);
    const other = edit(first, 'create_sequence', { name: 'Something else' });
    expect(timelineIn(first, other, active(other))).toBe(first.activeSequenceId);
  });

  it('puts those that were made from one another first', () => {
    const first = cut();
    const other = edit(first, 'create_sequence', { name: 'Something else' });
    const back = edit(other, 'activate_sequence', { sequenceId: first.activeSequenceId });
    const copied = edit(back, 'duplicate_sequence', { name: 'Copy' });
    expect(othersOf(copied, active(copied)).map((s) => s.name)).toEqual([active(first).name, 'Something else']);
    expect(othersOf(copied, copied.sequences[first.activeSequenceId]!).map((s) => s.name)).toEqual(['Copy', 'Something else']);
  });

  it('knows where a moment is on the other side, and that it is not there', () => {
    const before = cut();
    const now = without(before, 1);
    const { places, comparison } = pairOf(active(before), active(now), now);
    expect(comparison.differences.map((d) => `${d.what} ${d.how}`)).toEqual(['b.mp4 is gone']);
    expect(places.then(30)).toEqual({ at: 30 });
    expect(places.then(150)).toEqual({ at: 120, gone: true });
    expect(places.then(250)).toEqual({ at: 130 });
    expect(places.now(130)).toEqual({ at: 250 });
  });

  it('compares one that was in another program with what its file could hold, and takes changes back from that', () => {
    const before = edit(cut(), 'add_text', { text: 'Only now', at: 1, duration: 2 });
    const theirs = without(before, 1);
    const { text } = writeTimeline('edl', theirs, active(theirs), ({ name }) => name);
    const now = edit(before, 'open_timeline', { name: 'Cut.edl', text, fps: 30 });
    const pair = pairOf(active(before), active(now), now);
    // A list of cuts has no titles, and nobody took this one away.
    expect(pair.comparison.differences.map((d) => `${d.what} ${d.how}`)).toEqual(['b.mp4 is gone']);
    expect([pair.returned, pair.then]).toEqual([true, active(before)]);
    expect([pair.places.then(30), pair.places.then(150), pair.places.then(250), pair.places.now(130)]).toEqual([{ at: 30 }, { at: 120, gone: true }, { at: 130 }, { at: 250 }]);
    const again = edit(now, 'take_back', { from: pair.back.seq, sequences: pair.back.sequences, ids: pair.comparison.differences.map((d) => d.id) });
    expect(pairOf(active(before), active(again), again).comparison.differences).toEqual([]);
    expect(pairOf(active(before), active(theirs), theirs).returned).toBe(false);
  });

  it('rests on the last picture of the shorter one', () => {
    const before = cut();
    const now = without(before, 2);
    const { places } = pairOf(active(before), active(now), now);
    expect(places.then(300)).toEqual({ at: 239, gone: true });
    expect(places.then(400)).toEqual({ at: 239, gone: true });
  });

  it('counts the same frames on both sides when the frame rate was changed', () => {
    const before = cut();
    const now = edit(before, 'set_sequence', { fps: 60 });
    const { then, places } = pairOf(active(before), active(now), now);
    expect(then.fps).toBe(60);
    expect(places.then(300)).toEqual({ at: 300 });
  });

  it('works from a copy, where every clip has another id', () => {
    const before = cut();
    const copied = edit(before, 'duplicate_sequence', { name: 'Copy' });
    const now = without(copied, 0);
    const { places } = pairOf(now.sequences[before.activeSequenceId]!, active(now), now);
    expect(places.now(0)).toEqual({ at: 120 });
    expect(places.then(60)).toEqual({ at: 0, gone: true });
  });

  it('goes to the side that has more of a difference', () => {
    const before = cut();
    const gone = pairOf(active(before), active(without(before, 1)), before).comparison.differences[0]!;
    expect(spotOf(gone, 30)).toEqual({ side: 'then', from: 120, rest: 150 });
    const fresh = pairOf(active(without(before, 1)), active(before), before).comparison.differences[0]!;
    expect(spotOf(fresh, 30)).toEqual({ side: 'now', from: 120, rest: 150 });
    expect([gone, fresh].map(kindOf)).toEqual(['cut', 'cut']);
  });

  it('says how long both are, and what only moved along', () => {
    const before = cut();
    const now = without(before, 0);
    const { comparison } = pairOf(active(before), active(now), now);
    expect(lengthsOf(comparison)).toBe('It is 0:08.0 long and was 0:12.0.');
    expect(lengthsOf(comparison, 'Copy')).toBe('It is 0:08.0 long, "Copy" 0:12.0.');
    expect(carriedIn(comparison)).toBe('2 more clips only moved along.');
    expect(lengthsOf(pairOf(active(now), active(now), now).comparison)).toBe('Both are 0:08.0 long.');
  });
});

// ---------------------------------------------------------------------------------------------------------------------

/** A player without a picture. It moves by one frame with every tick, once `slow` ticks have gone by since it was told to play. */
class Fake {
  frame = 0;
  state = { playing: false, waiting: false, rate: 1, loop: false };
  volume = 1;
  starts: number[] = [];
  private wait = 0;
  private readonly listeners: { event: string; listener: (value: never) => void }[] = [];

  constructor(private readonly length: number, public slow = 0) {}

  on<K extends keyof PlayerEvents>(event: K, listener: (value: PlayerEvents[K]) => void): () => void {
    const entry = { event, listener: listener as (value: never) => void };
    this.listeners.push(entry);
    return () => void this.listeners.splice(this.listeners.indexOf(entry), 1);
  }
  play({ from = this.frame }: { from?: number } = {}): void {
    this.frame = from;
    this.wait = this.slow;
    this.starts.push(from);
    this.set({ playing: true });
  }
  pause(): void {
    if (this.state.playing) this.set({ playing: false, waiting: false });
  }
  seek(frame: number): void {
    this.frame = frame;
  }
  setVolume(volume: number): void {
    this.volume = volume;
  }
  set(change: Partial<Fake['state']>): void {
    this.state = { ...this.state, ...change };
    this.emit('state', this.state);
  }
  tick(): void {
    if (!this.state.playing || this.state.waiting) return;
    if (this.wait) return void this.wait--;
    if (this.frame >= this.length - 1) return this.pause();
    this.emit('frame', ++this.frame);
  }
  get heard(): number {
    return this.listeners.length;
  }
  private emit(event: string, value: unknown): void {
    for (const l of [...this.listeners]) if (l.event === event) l.listener(value as never);
  }
}

/** Both sides of a cut that lost its second shot: 12 seconds before, 8 now. */
function together(slow: Partial<Record<Side, number>> = {}) {
  const before = cut();
  const now = without(before, 1);
  const { places } = pairOf(active(before), active(now), now);
  const players = { then: new Fake(360, slow.then), now: new Fake(240, slow.now) };
  let time = 0;
  const told: Running[] = [];
  const both = new Together(players, places, (running) => told.push(running), () => time);
  const pass = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      time += 1000 / 30;
      players[told.at(-1)?.lead ?? 'now'].tick();
      players[told.at(-1)?.lead === 'then' ? 'now' : 'then'].tick();
    }
  };
  /** How far the other side is from where it should be. */
  const off = () => {
    const { lead, frame } = told.at(-1)!;
    return Math.abs(places[lead](frame).at - players[lead === 'then' ? 'now' : 'then'].frame);
  };
  return { both, players, told, pass, off };
}

describe('two players at the same moment', () => {
  it('show the same moment when one of them is moved, and the cut when the other does not have it', () => {
    const { both, players, told } = together();
    both.seek(130);
    expect([players.now.frame, players.then.frame]).toEqual([130, 250]);
    both.setLead('then');
    both.seek(150);
    expect([players.then.frame, players.now.frame]).toEqual([150, 120]);
    expect(told.at(-1)).toMatchObject({ lead: 'then', frame: 150, other: { at: 120, gone: true }, playing: false });
  });

  it('only the one that leads is heard, and it hands over at the same moment', () => {
    const { both, players, pass } = together();
    expect([players.then.volume, players.now.volume]).toEqual([0, 1]);
    both.play(130);
    pass(10);
    both.setLead('then');
    expect([players.then.volume, players.now.volume]).toEqual([1, 0]);
    expect(players.then.state.playing && players.now.state.playing).toBe(true);
    expect([players.then.frame, players.now.frame]).toEqual([260, 140]);
  });

  it('the other one waits at the cut for what only the leading one has, and then goes on with it', () => {
    const { both, players, pass, off } = together({ now: 3 });
    both.setLead('then');
    both.play(110);
    pass(60);
    expect(players.then.frame).toBe(170);
    expect([players.now.frame, players.now.state.playing]).toEqual([120, false]);
    pass(100);
    expect(players.now.state.playing).toBe(true);
    expect(off()).toBeLessThanOrEqual(3);
  });

  it('the other one jumps over what the leading one does not have', () => {
    const { both, players, pass, off } = together({ then: 6 });
    both.play(60);
    pass(200);
    expect(players.now.frame).toBeGreaterThan(200);
    expect(players.then.frame).toBeGreaterThan(300);
    expect(off()).toBeLessThanOrEqual(3);
  });

  it('a slow start is made up for, and is not corrected over and over', () => {
    const { both, players, pass, off } = together({ now: 14 });
    both.setLead('then');
    // Again and again over the end of the shot that only this side has.
    for (let i = 0; i < 4; i++) {
      both.play(200);
      pass(100);
      expect(off()).toBeLessThanOrEqual(3);
    }
    players.now.starts = [];
    both.play(200);
    pass(150);
    // It learned how much sooner it has to be, so one start is enough.
    expect(players.now.starts).toHaveLength(1);
    expect(off()).toBeLessThanOrEqual(3);
  });

  it('stop, wait and end together', () => {
    const { both, players, pass, told } = together();
    both.play(0);
    pass(10);
    players.now.set({ waiting: true });
    expect(players.then.state.playing).toBe(false);
    pass(20);
    players.now.set({ waiting: false });
    pass(5);
    expect(players.then.state.playing).toBe(true);
    both.pause();
    expect(told.at(-1)).toMatchObject({ playing: false });
    expect(players.then.state.playing).toBe(false);
    both.play(230);
    pass(30);
    expect([players.now.state.playing, players.then.state.playing]).toEqual([false, false]);
    expect([players.now.frame, players.then.frame]).toEqual([239, 359]);
  });

  it('nothing is heard of the players after the window is closed', () => {
    const { both, players } = together();
    both.dispose();
    expect([players.then.heard, players.now.heard]).toEqual([0, 0]);
  });
});
