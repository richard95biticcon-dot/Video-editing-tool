import { readCells } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { Film } from '../review/testing';
import { sheetOf } from './sheet';

/** The first row that is read back, by the names of its columns. */
function read(text: string): Record<string, string>[] {
  const [names = [], ...rows] = readCells(text);
  return rows.map((row) => Object.fromEntries(names.map((name, i) => [name, row[i] ?? ''])));
}

describe('a table of finished videos', () => {
  it('has a row for each file, with what was measured in it before what the timeline says', () => {
    const { project, seq } = Film.finished('clip');
    const rows = read(sheetOf(project, [{ fileName: 'one.mp4', seq }, { fileName: 'one square.mp4', seq, width: 1080, height: 1080, seconds: 12.34 }, { fileName: 'gone.mp4', seq: undefined }]));
    expect(rows.map((r) => [r.File, r.Shape, r.Seconds])).toEqual([['one.mp4', '9:16', expect.stringMatching(/^\d+\.\d$/)], ['one square.mp4', '1:1', '12.3'], ['gone.mp4', '', '']]);
    expect(rows[0]).not.toHaveProperty('Hook');
    expect(rows[0]).not.toHaveProperty('Credits');
  });

  it('names hook, angle, script and button of an ad', () => {
    const f = Film.finished('ad');
    f.run('set_product', { name: 'Halden bottle' });
    f.run('add_angles', { angles: [{ title: 'Cold all day', premise: 'It stays cold.', patternId: 'pain-relief' }] });
    const [angle] = f.project.ad.angles;
    f.run('add_hooks', { hooks: [{ verbal: 'Your water is warm by lunch', onScreen: 'warm by 12:00', visual: 'A glass', angleId: angle!.id }] });
    const [hook] = f.project.ad.hooks;
    f.run('add_script', { title: 'Us versus them', structureId: 'pas', angleId: angle!.id, beats: [{ role: 'hook', vo: 'Warm?', overlay: '', visual: '', seconds: 3 }, { role: 'cta', vo: 'Get yours.', overlay: 'Shop now', visual: '', seconds: 3 }] });
    const [script] = f.project.ad.scripts;
    const seq = { ...f.seq, variant: { hookId: hook!.id, scriptId: script!.id, aspect: '9:16', version: 1 }, posts: { tiktok: { title: '', text: 'Cold, still.' }, instagram: { title: '', text: ' ' } } };
    expect(read(sheetOf(f.project, [{ fileName: 'H1.mp4', seq }]))[0]).toMatchObject({ Hook: 'Your water is warm by lunch', Angle: 'Cold all day', Script: 'Us versus them', Button: 'Shop now', 'TikTok, text': 'Cold, still.' });
    expect(sheetOf(f.project, [{ fileName: 'H1.mp4', seq }])).not.toContain('Instagram');
  });

  it('says whom to name and what AI made', () => {
    const f = Film.finished('ad').asset('music', { rights: { source: 'Jamendo', license: 'CC BY 4.0', author: 'Nia Roelofs', url: 'https://example.com/morning' } });
    const [row] = read(sheetOf(f.project, [{ fileName: 'one.mp4', seq: f.seq }]));
    expect(row!.Credits).toBe('Music: music by Nia Roelofs, CC BY 4.0 (edited), https://example.com/morning');
  });
});
