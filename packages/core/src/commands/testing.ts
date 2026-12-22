/** A small editing session for tests: a few media files, and commands run the way the app runs them. */
import { makeAsset, makeProject } from '../defaults';
import { emptyHistory, record } from '../history';
import { makeId } from '../ids';
import { clipEnd } from '../timeline';
import type { Clip, Project, Sequence, Track } from '../types';
import { runCommand, type RunOptions } from './index';

/** Deterministic randomness, so a failing run can be repeated. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Editor {
  project: Project;
  history = emptyHistory();
  now = 1000;
  constructor(readonly options: RunOptions = {}, readonly random = seeded(7)) {
    this.project = makeProject('Test', 'edit');
    const add = (id: string, fields: Parameters<typeof makeAsset>[0]) => (this.project = { ...this.project, assets: { ...this.project.assets, [id]: makeAsset({ id, ...fields } as Parameters<typeof makeAsset>[0]) } });
    add('ast_wide', { kind: 'video', name: 'wide.mp4', duration: 60, width: 1920, height: 1080, fps: 30, hasAudio: true });
    add('ast_tall', { kind: 'video', name: 'tall.mp4', duration: 10, width: 1080, height: 1920, fps: 30, hasAudio: true });
    add('ast_still', { kind: 'image', name: 'still.png', width: 1000, height: 1000 });
    add('ast_music', { kind: 'audio', name: 'music.mp3', duration: 30, role: 'music', hasAudio: true });
    add('ast_voice', { kind: 'audio', name: 'voice.mp3', duration: 6, role: 'voiceover', hasAudio: true });
  }
  get seq(): Sequence { return this.project.sequences[this.project.activeSequenceId]!; }
  track(role: string): Track { return this.seq.tracks.find((t) => t.role === role)!; }
  clip(id: string): Clip { return this.seq.tracks.flatMap((t) => t.clips).find((c) => c.id === id)!; }
  run<T = { clipId: string; start: number; end: number }>(name: string, input: unknown, extra: Partial<RunOptions> & { group?: string; coalesce?: string } = {}): T {
    this.now += 5000;
    const result = runCommand(this.project, name, input, { newId: (p) => makeId(p, this.random), now: this.now, ...this.options, ...extra });
    this.history = record(this.history, result, { actor: extra.actor ?? 'human', now: this.now, ...(extra.group ? { group: extra.group } : {}), ...(extra.coalesce ? { coalesce: extra.coalesce } : {}) });
    this.project = result.project;
    this.lastNotes = result.notes;
    return result.output as T;
  }
  lastNotes: string[] = [];
  layout(role: string): [number, number][] { return this.track(role).clips.map((c) => [c.start, clipEnd(c)]); }
}
