import { describe, expect, it } from 'vitest';
import { undo } from '../history';
import { adNamed } from '../results';
import { Editor } from './testing';

/** Two scripts, two hooks, two shapes. */
function ads() {
  const e = new Editor();
  e.run('set_product', { name: 'Halden pan' });
  const script = (title: string) => e.run<{ scriptId: string }>('add_script', { title, beats: [{ role: 'hook', vo: 'Stop.', seconds: 2 }, { role: 'cta', overlay: 'Shop now', seconds: 3 }] }).scriptId;
  const { hooks } = e.run<{ hooks: { id: string }[] }>('add_hooks', { hooks: [{ verbal: 'Your pan is lying to you.', onScreen: 'Lying pan' }, { verbal: 'I threw out four pans.', onScreen: 'Four pans' }] });
  const build = (scriptId: string) => e.run<{ sequences: { sequenceId: string; name: string }[] }>('build_ads', { scriptIds: [scriptId], hookIds: hooks.map((h) => h.id), aspects: ['9:16', '1:1'] }).sequences;
  return { e, build, script };
}
const nameOf = (e: Editor) => (row: string) => {
  const id = adNamed(e.project, row);
  return id && e.project.sequences[id]!.name;
};

describe('names in an ad account', () => {
  const { e, build, script } = ads();
  build(script('PAS'));
  const find = nameOf(e);

  it('are found as they are, as file names, and with what the account adds to them', () => {
    expect(find('Halden pan · PAS · H2 · 1:1')).toBe('Halden pan · PAS · H2 · 1:1');
    expect(find('Halden pan - PAS - H2 - 1x1.mp4')).toBe('Halden pan · PAS · H2 · 1:1');
    expect(find('halden_pan_PAS_H2_9x16 – Copy 2')).toBe('Halden pan · PAS · H2 · 9:16');
  });

  it('are found by what tells them apart', () => {
    expect(find('2026-12 H1 9:16 reels')).toBe('Halden pan · PAS · H1 · 9:16');
    expect(find('H2')).toBe('Halden pan · PAS · H2 · 9:16');
    expect(find('Broad | your pan is lying to you | v3')).toBe('Halden pan · PAS · H1 · 9:16');
  });

  it('stay open when they could be more than one ad', () => {
    expect(find('9:16 video')).toBeNull();
    expect(find('H11 9:16')).toBeNull();
    expect(find('Halden pan')).toBeNull();
    expect(find('Winter sale')).toBeNull();
    expect(find('')).toBeNull();
    build(script('Story'));
    expect(nameOf(e)('H1 9:16')).toBeNull();
    expect(nameOf(e)('Story H1 9:16')).toBe('Halden pan · Story · H1 · 9:16');
  });
});

describe('the edit', () => {
  it('keeps every row with the ad it belongs to, and can be undone', () => {
    const { e, build, script } = ads();
    const made = build(script('PAS'));
    e.run('set_ad_results', { source: 'Meta', rows: [{ name: 'H1 9:16', impressions: 4000, stopped: 1200 }, { name: 'Old ad', sales: 3 }, { name: 'Mystery', sequenceId: made[2]!.sequenceId }, { name: 'H2', sequenceId: null }] });
    expect(e.project.ad.results).toMatchObject({ source: 'Meta', rows: [
      { sequenceId: made[0]!.sequenceId, impressions: 4000, stopped: 1200, clicks: null, sales: null }, { sequenceId: null, sales: 3 }, { sequenceId: made[2]!.sequenceId }, { sequenceId: null },
    ] });
    expect(() => e.run('set_ad_results', { rows: [{ name: 'H1', sequenceId: 'seq_gone' }] })).toThrow('seq_gone');
    expect(undo(e.project, e.history)!.project.ad.results).toBeUndefined();
    e.run('set_ad_results', { rows: [] });
    expect(e.project.ad.results).toBeUndefined();
  });

  it('can be told which ad a row is about, for every row of that name', () => {
    const { e, build, script } = ads();
    const made = build(script('PAS'));
    expect(() => e.run('match_ad_result', { name: 'Old ad', sequenceId: null })).toThrow('No row of the results');
    e.run('set_ad_results', { rows: [{ name: 'Spring 7', sales: 1 }, { name: 'Spring 7', impressions: 900 }, { name: 'Spring 8' }] });
    e.run('match_ad_result', { name: 'Spring 7', sequenceId: made[3]!.sequenceId });
    expect(e.project.ad.results!.rows.map((r) => r.sequenceId)).toEqual([made[3]!.sequenceId, made[3]!.sequenceId, null]);
  });
});
