import { makeAsset, mediaNeeds, sequenceDuration, type CommandInput, type Project } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { Film } from '../review/testing';
import { onlyFor, readOrder } from './order';
import { DEFAULTS, planOf, type ExportSettings } from './settings';

/** Two videos: a finished one, and one that shows the first inside a frame of its own. */
function nested(): { f: Film; first: string; outer: string } {
  const f = Film.finished('clip');
  const first = f.seq.id;
  f.run('create_sequence', { name: 'Outer', aspect: '1:1' });
  f.run('add_sequence', { sequenceId: first });
  f.run('add_clip', { assetId: 'still', at: 2, duration: 3, role: 'overlay' });
  return { f, first, outer: f.seq.id };
}

/** Without the file "broll" of the test film: a lane is called the same, which looks like a mention of it. */
const names = (project: Project) => ({ sequences: Object.keys(project.sequences).sort(), media: Object.keys(project.assets).filter((id) => id !== 'broll').sort() });

describe('what is left with the server for an export', () => {
  it('is the video with everything inside it, and nothing of the others', () => {
    const { f, first, outer } = nested();
    expect(names(onlyFor(f.project, outer))).toEqual({ sequences: [first, outer].sort(), media: ['music', 'still', 'talk'] });
    expect(names(onlyFor(f.project, first))).toEqual({ sequences: [first], media: ['music', 'talk'] });
    expect(onlyFor(f.project, first).activeSequenceId).toBe(first);
  });

  it('keeps fonts, the brand, and what a picture was made from', () => {
    const { f, outer } = nested();
    f.asset('still', { ai: { provider: 'local', model: 'm', capability: 'edit-image', sourceAssetIds: ['logo'] } });
    f.run('add_assets', { assets: [makeAsset({ id: 'letters', name: 'Our own.ttf', kind: 'font', font: { family: 'Our own' } as never }), makeAsset({ id: 'spare', name: 'spare.mp4', kind: 'video' })] });
    expect(names(onlyFor(f.project, outer)).media).toEqual(['letters', 'logo', 'music', 'still', 'talk']);
    const { f: other, first } = nested();
    other.project = { ...other.project, brand: { ...other.project.brand, logoAssetId: 'logo' } };
    expect(names(onlyFor(other.project, first)).media).toContain('logo');
  });

  it('leaves out the history of the project and the pages made from it', () => {
    const { f, first } = nested();
    f.project = { ...f.project, log: [{ id: 'one' }] as never, pages: { pag: {} } as never };
    const kept = onlyFor(f.project, first);
    expect(kept).not.toHaveProperty('log');
    expect(kept).not.toHaveProperty('pages');
  });

  it('gives the same file as the whole project', () => {
    const { f, outer, first } = nested();
    f.run('set_range', { in: 1, out: 6 });
    const settings: Partial<ExportSettings>[] = [{}, { captions: 'both' }, { fps: 60, captions: 'none' }, { format: 'gif', every: 2 }, { range: 'marked', side: 360 }, { format: 'mp3', sound: 'voice' }];
    for (const id of [outer, first]) {
      for (const some of settings) {
        const [whole, kept] = [f.project, onlyFor(f.project, id)].map((project) => planOf(project, id, 'Test', { ...DEFAULTS, ...some }));
        expect(kept!.request).toEqual(whole!.request);
        expect([kept!.stretch, kept!.every]).toEqual([whole!.stretch, whole!.every]);
        const needs = ({ project }: typeof kept & {}) => Array.from({ length: Math.ceil(sequenceDuration(project.sequences[id]!) / 20) }, (_, i) => mediaNeeds(project, project.sequences[id]!, i * 20));
        expect(needs(kept!)).toEqual(needs(whole!));
      }
    }
  });

  it('does not change with what is edited afterwards', () => {
    const { f, first } = nested();
    const kept = JSON.stringify(onlyFor(f.project, first));
    const before = f.project;
    f.run('activate_sequence', { sequenceId: first } satisfies CommandInput<'activate_sequence'>);
    f.run('delete_clips', { clipIds: f.seq.tracks.flatMap((t) => t.clips.map((c) => c.id)) });
    expect(JSON.stringify(onlyFor(before, first))).toBe(kept);
  });
});

it('an order that an earlier version of the app has left gets the usual settings where it says nothing', () => {
  const { f, first } = nested();
  const order = { project: f.project, sequenceId: first, name: 'Test', settings: { format: 'webm', quality: 'draft' } };
  expect(readOrder(JSON.parse(JSON.stringify(order))).settings).toEqual({ ...DEFAULTS, format: 'webm', quality: 'draft' });
});
