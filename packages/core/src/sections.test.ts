import { describe, expect, it } from 'vitest';
import { Editor, seeded } from './commands/testing';
import { makeAsset, makeClip } from './defaults';
import { evaluateScene, mediaNeeds, type Layer } from './evaluate';
import { frameKey, sectionsOf, type Section } from './sections';
import { clipEnd } from './timeline';
import { makeTransition } from './transitions';
import type { Clip, Project } from './types';
import { clone } from './util';

const now = (e: Editor): Section[] => sectionsOf(e.project, e.seq);
const spans = (sections: Section[]): string[] => sections.map((s) => `${s.from}-${s.to}`);
/** The sections whose picture is another one than any before. */
const old = (before: Section[], after: Section[]): string[] => spans(after.filter(({ key }) => !before.some((s) => s.key === key)));
const clipIn = (project: Project, id: string): Clip => project.sequences[project.activeSequenceId]!.tracks.flatMap((t) => t.clips).find((c) => c.id === id)!;

/** Three shots of 2, 1.5 and 1 seconds, with a title over the first cut. */
function film(): Editor & { shots: string[]; title: string } {
  const e = new Editor();
  const shots = [[0, 2], [10, 11.5], [20, 21]].map(([from, to]) => e.run('add_clip', { assetId: 'ast_wide', mode: 'append', role: 'main', from, to }).clipId);
  const title = e.run('add_text', { text: 'Half the weight', at: 1.5, duration: 1 }).clipId;
  return Object.assign(e, { shots, title });
}
/** Does something, and says which sections are drawn from something else since. */
const after = (e: Editor, change: () => unknown): string[] => {
  const before = now(e);
  change();
  return old(before, now(e));
};

describe('sections', () => {
  it('begin and end where pictures do, and are never long', () => {
    const e = film();
    expect(spans(now(e))).toEqual(['0-60', '60-105', '105-135']);
    // Words over a shot do not cut it. A long one is cut from its beginning, and what is left over is not a snippet.
    e.run('add_clip', { assetId: 'ast_wide', mode: 'append', role: 'main', from: 30, to: 36.3 });
    expect(spans(now(e)).slice(3)).toEqual(['135-195', '195-255', '255-324']);
    // Cuts close together share a section, and nothing is drawn where nothing is seen.
    const flicker = new Editor();
    for (const at of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 5]) flicker.run('add_clip', { assetId: 'ast_still', role: 'broll', at, mode: 'overwrite', duration: 0.1 });
    expect(spans(now(flicker))).toEqual(['0-21', '150-153']);
  });

  it('are old where something changed, and nowhere else', () => {
    const e = film();
    const change = (name: string, input: unknown) => after(e, () => e.run(name, input));
    expect(change('set_clip', { clipIds: [e.shots[1]], scale: 1.2 })).toEqual(['60-105']);
    expect(change('add_effect', { clipIds: [e.shots[0]], type: 'grain' })).toEqual(['0-60']);
    // The title lies over the first cut.
    expect(change('set_text', { clipIds: [e.title], text: 'All of the heat' })).toEqual(['0-60', '60-105']);
    expect(change('set_transition', { clipIds: [e.shots[2]], type: 'dissolve', seconds: 0.4 })).toEqual(['60-105', '105-135']);
    // What nobody sees makes nothing old.
    expect(change('set_audio', { clipIds: [e.shots[0]], volume: -6, fadeOut: 0.5 })).toEqual([]);
    expect(change('add_marker', { at: 1, name: 'Here' })).toEqual([]);
    expect(change('set_clip', { clipIds: [e.shots[0]], name: 'Opening', beat: 'hook' })).toEqual([]);
    expect(change('add_clip', { assetId: 'ast_music', role: 'music', at: 0 })).toEqual([]);
  });

  it('stay as they are when they only move along', () => {
    const e = film();
    expect(after(e, () => e.run('move_clips', { clipIds: [...e.shots, e.title], by: 1 }))).toEqual([]);
    expect(spans(now(e))).toEqual(['30-90', '90-135', '135-165']);
    // Without its beginning, only the first shot is another picture. The others have just come closer, with the title over the cut.
    const early = after(e, () => e.run('trim_clip', { clipId: e.shots[0], startBy: 0.5, ripple: 'all' }));
    expect(early).toEqual(['30-75']);
    expect(spans(now(e))).toEqual(['30-75', '75-120', '120-150']);
  });

  it('also tell the picture at one frame from others', () => {
    const e = film();
    const at = (frame: number) => frameKey(e.project, e.seq, frame);
    const [shot, words] = [at(110), at(70)];
    e.run('move_clips', { clipIds: [...e.shots, e.title], by: 1 });
    expect([at(140), at(100)]).toEqual([shot, words]);
    e.run('set_text', { clipIds: [e.title], text: 'All of the heat' });
    expect([at(140) === shot, at(100) === words]).toEqual([true, false]);
  });

  it('of a long shot stay as well, where it still looks the same', () => {
    const e = new Editor();
    const { clipId } = e.run('add_clip', { assetId: 'ast_wide', mode: 'append', role: 'main', from: 20, to: 32 });
    e.run('add_effect', { clipIds: [clipId], type: 'glow' });
    const change = (name: string, input: unknown) => after(e, () => e.run(name, input));
    expect(now(e)).toHaveLength(6);
    expect(change('trim_clip', { clipId, endBy: -0.7 })).toEqual(['300-339']);
    // The two sides of a cut, and nothing behind them.
    expect(change('split_clip', { at: 3.5 })).toEqual(['60-105', '105-120']);
    expect(change('add_clip', { assetId: 'ast_tall', role: 'broll', at: 5, mode: 'overwrite', duration: 1.5 })).toEqual(['120-150', '150-180', '180-195', '195-240']);
    const [, right] = e.seq.tracks.find((t) => t.role === 'main')!.clips;
    // What lies over it does not move along here, so it shows with another part of the shot.
    expect(change('trim_clip', { clipId: right!.id, startBy: 0.8, ripple: 'track' })).toEqual(['105-150', '150-195', '195-216']);
    // An entrance and a movement only where they are seen.
    const left = now(e);
    expect(change('set_motion', { clipIds: [right!.id], out: { id: 'fade', seconds: 0.4 } })).toEqual(spans(left).slice(-1));
    e.run('set_keyframes', { clipId: right!.id, path: 'transform.scale', keys: [{ t: 0, v: 1 }, { t: 1, v: 1.2 }, { t: 6.8, v: 1.2 }, { t: 7, v: 1.3 }] });
    expect(change('set_keyframes', { clipId: right!.id, path: 'transform.scale', keys: [{ t: 0, v: 1 }, { t: 1, v: 1.2 }, { t: 6.8, v: 1.2 }, { t: 7, v: 1.4 }] })).toEqual(spans(left).slice(-1));
    // Grain has never the same grains twice, so it matters how long it has been running.
    e.run('add_effect', { clipIds: [right!.id], type: 'grain' });
    expect(change('trim_clip', { clipId: right!.id, startBy: 0.1 }).length).toBeGreaterThan(3);
  });

  it('show the time of the timeline where it snows, so that a cut does not make the snow jump', () => {
    const e = film();
    const { clipId } = e.run('add_adjustment', { at: 0, duration: 4.5 });
    e.run('add_effect', { clipIds: [clipId], type: 'snow' });
    // The layer begins somewhere else, and still the same snow falls behind its first cut.
    expect(after(e, () => e.run('split_clip', { at: 2, clipIds: [clipId] }))).toEqual([]);
    expect(after(e, () => e.run('move_clips', { clipIds: e.seq.tracks.filter((t) => t.kind === 'video').flatMap((t) => t.clips.map((c) => c.id)), by: 1 })).length).toBe(3);
  });

  it('know what is seen though it is not in the clip', () => {
    const e = film();
    const change = (edit: (project: Project) => unknown) => after(e, () => {
      const project = clone(e.project);
      edit(project);
      e.project = project;
    });
    const all = ['0-60', '60-105', '105-135'];
    expect(change(() => null)).toEqual([]);
    expect(change((p) => (p.assets.ast_wide!.files.proxy = '/media/x/proxy.mp4?v=2'))).toEqual(all);
    expect(change((p) => (p.assets.ast_tall!.files.proxy = '/media/y/proxy.mp4?v=2'))).toEqual([]);
    // Nobody sees that a recording was written down, or that there are small pictures of it now.
    expect(change((p) => Object.assign(p.assets.ast_wide!, { hasTranscript: true, description: 'A pan', files: { ...p.assets.ast_wide!.files, thumbs: '/media/x/thumbs.jpg', peaks: '/media/x/peaks.bin' } }))).toEqual([]);
    // Only where there are words.
    expect(change((p) => (p.assets.ast_font = makeAsset({ id: 'ast_font', kind: 'font', name: 'Brand.ttf' })))).toEqual(['0-60', '60-105']);
    expect(change((p) => (p.sequences[p.activeSequenceId]!.background = '#ffffff'))).toEqual(all);
    // A fade out is not used any more once another shot touches the end.
    expect(change((p) => (clipIn(p, e.shots[2]!).transitionOut = makeTransition('dissolve', 10)))).toEqual(['105-135']);
    expect(after(e, () => e.run('add_clip', { assetId: 'ast_still', mode: 'append', role: 'main', duration: 1 }))).toEqual(['105-135', '135-165']);
    // Another version of the app may draw the same thing differently.
    expect(old(now(e), sectionsOf(e.project, e.seq, 'the next one'))).toHaveLength(4);
  });

  it('follow what is in a nested timeline, as far as it is seen', () => {
    const e = film();
    const outer = e.seq.id;
    e.run('nest_clips', { clipIds: [...e.shots, e.title] });
    const sequenceId = e.seq.tracks.flatMap((t) => t.clips).find((c) => c.kind === 'sequence')!.sequenceId!;
    expect(spans(now(e))).toEqual(['0-60', '60-120', '120-135']);
    const inside = (name: string, input: unknown) => after(e, () => {
      e.run('activate_sequence', { sequenceId });
      e.run(name, input);
      e.run('activate_sequence', { sequenceId: outer });
    });
    expect(inside('set_clip', { clipIds: [e.shots[0]], opacity: 0.5 })).toEqual(['0-60']);
    expect(inside('set_clip', { clipIds: [e.shots[1]], opacity: 0.5 })).toEqual(['60-120']);
    expect(inside('set_audio', { clipIds: [e.shots[2]], volume: -6 })).toEqual([]);
  });

  it('know who speaks when captions have a colour for everyone', () => {
    const e = new Editor();
    e.run('add_clip', { assetId: 'ast_wide', mode: 'append', role: 'main', from: 0, to: 2 });
    e.project = clone(e.project);
    const [track] = e.seq.tracks.filter((t) => t.role === 'main');
    e.seq.tracks.push({ ...clone(track!), id: 'trk_words', role: 'captions', clips: [makeClip('caption', { id: 'clp_words', start: 0, duration: 30, caption: { words: [{ text: 'Hello', start: 0, end: 0.5 }], style: {}, speaker: 'prs_a' } })] });
    const paint = (color: string) => after(e, () => (e.project = { ...e.project, people: { prs_a: { id: 'prs_a', name: 'Ada', color } } }));
    paint('#ff0000');
    expect(paint('#00ff00')).toEqual(['0-60']);
  });

  it('hear along where a sound wave is seen', () => {
    const e = film();
    e.run('add_card', { template: 'wave', at: 0, duration: 2 });
    expect(after(e, () => e.run('set_audio', { clipIds: [e.shots[0]], volume: -12 }))).toEqual(['0-60']);
    // The voice begins a moment later, which the wave shows already.
    expect(after(e, () => e.run('add_clip', { assetId: 'ast_voice', role: 'voice', at: 2.5 }))).toEqual(['0-60']);
    expect(after(e, () => e.run('add_text', { text: 'Later', at: 4, duration: 0.4 }))).toEqual(['105-135']);
  });

  it('are worth a closer look when there is more in them than one picture with words over it', () => {
    const e = film();
    const rich = () => spans(now(e).filter((s) => s.rich));
    expect(rich()).toEqual([]);
    e.run('add_effect', { clipIds: [e.shots[1]], type: 'glow' });
    expect(rich()).toEqual(['60-105']);
    e.run('add_clip', { assetId: 'ast_tall', role: 'broll', mode: 'overwrite', at: 3.5, duration: 1 });
    expect(rich()).toEqual(['60-105', '105-135']);
  });

  it('never have the same key for two pictures, whatever is done', () => {
    const e = film();
    const random = seeded(5);
    const pick = <T,>(from: readonly T[]): T => from[Math.floor(random() * from.length)]!;
    const told = (layer: Layer | null) => (layer?.clip.effects.some((f) => f.type !== 'glow') ? layer : layer && { ...layer, frame: 0, time: 0 });
    const unseen = ['id', 'clipId', 'sequenceId', 'start', 'duration', 'sourceIn', 'track', 'audio', 'name', 'linkId', 'origin', 'keyframes', 'motionIn', 'motionOut', 'motionLoop', 'transitionIn', 'transitionOut'];
    /** What is drawn at a moment of a section, wherever that lies. */
    const picture = ({ from }: Section, by: number) => JSON.stringify([
      evaluateScene(e.seq, from + by).items.map((item) => (item.type === 'layer' ? told(item.layer) : [item.transition, item.progress, told(item.from), told(item.to)])),
      mediaNeeds(e.project, e.seq, from + by),
    ], (field, value: unknown) => (unseen.includes(field) ? undefined : typeof value === 'number' ? Number(value.toFixed(6)) : value));
    const seen = new Map<string, string>();
    let [kept, done] = [0, 0];
    for (let i = 0; i < 200; i++) {
      const clips = e.seq.tracks.filter((t) => t.kind === 'video').flatMap((t) => t.clips);
      const { id } = pick(clips);
      const at = Math.round(random() * 6);
      const ripple = pick(['none', 'track', 'all']);
      const seconds = pick([0.2, 0.5]);
      const [name, input] = pick<[string, unknown]>([
        ['split_clip', { at }], ['trim_clip', { clipId: id, startBy: pick([-0.3, 0.2]), ripple }], ['trim_clip', { clipId: id, endBy: pick([-0.3, 0.2]), ripple }], ['move_clips', { clipIds: [id], by: pick([-1, 1, 2]) }],
        ['set_clip', { clipIds: [id], x: random() / 4 }], ['set_clip', { clipIds: [id], enabled: random() > 0.3 }], ['add_effect', { clipIds: [id], type: pick(['glow', 'grain', 'vhs']) }], ['set_transition', { clipIds: [id], type: pick(['dissolve', 'none']), seconds: 0.3 }],
        ['set_speed', { clipId: id, speed: pick([0.5, 2]), reversed: random() > 0.5, ripple }], ['set_speed', { clipId: id, ramp: pick([[{ t: 0, speed: 1 }, { t: 1, speed: 2 }], null]), ripple }],
        ['add_text', { text: `Line ${i}`, at, duration: 1 }], ['add_clip', { assetId: pick(['ast_tall', 'ast_still']), role: 'broll', mode: 'overwrite', at, duration: 1 }], ['delete_clips', { clipIds: [id], ripple }],
        ['set_motion', { clipIds: [id], in: pick([{ id: 'zoom', seconds }, null]), out: pick([{ id: 'fade', seconds }, null]), loop: pick([{ id: 'push-in' }, null, null]) }],
        ['set_keyframes', { clipId: id, path: pick(['transform.scale', 'opacity']), keys: [{ t: random(), v: random() }, { t: 1 + random() * 3, v: random(), ease: 'out' }] }],
      ]);
      if (name === 'delete_clips' && clips.length < 4) continue;
      try {
        e.run(name, input);
        done++;
      } catch {
        continue;
      }
      const sections = now(e);
      // Whatever is seen lies in one of them.
      for (const clip of e.seq.tracks.filter((t) => t.kind === 'video').flatMap((t) => t.clips).filter((c) => c.enabled)) for (const frame of [clip.start, clipEnd(clip) - 1]) expect(sections.filter((s) => s.from <= frame && frame < s.to), name).toHaveLength(1);
      for (const section of sections) {
        const shown = Array.from({ length: 5 }, (_, i) => picture(section, Math.round(((section.to - section.from - 1) * i) / 4))).join('\n');
        if (seen.has(section.key)) kept++;
        expect(shown === (seen.get(section.key) ?? shown), `${name} at ${section.from}`).toBe(true);
        seen.set(section.key, shown);
      }
    }
    expect(done).toBeGreaterThan(100);
    // More of the timeline stays than has to be drawn again.
    expect(kept).toBeGreaterThan(seen.size);
  });
});
