import { fieldsOf, findClip, makeAsset, makeProject, READY_SCENES, runCommand, type Project } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { bestFrame, colorColumns, columnsOf, fillRow, isAbout, matchFields, missingPictures, rowNames, uncutPictures, usualName } from './rows';

/** An ad with "Only {price}", the name of the product from 1 to 3 s, and a picture that comes from the column "Photo". */
function ad(): Project {
  let project = makeProject('Pans', 'ad');
  project = { ...project, assets: { ast_pan: makeAsset({ id: 'ast_pan', kind: 'image', name: 'pan.png', width: 800, height: 800 }), ast_24: makeAsset({ id: 'ast_24', kind: 'image', name: 'halden-24.jpg', width: 800, height: 800 }) } };
  const run = (name: string, input: unknown) => {
    const result = runCommand(project, name, input);
    project = result.project;
    return result.output as { clipId: string };
  };
  const { clipId } = run('add_clip', { assetId: 'ast_pan', at: 0, duration: 6 });
  run('set_column', { clipIds: [clipId], column: 'Photo' });
  run('add_text', { text: '{name}', at: 1, duration: 2 });
  run('add_text', { text: 'Only {price}', at: 2, duration: 4 });
  return project;
}
const seqOf = (project: Project) => project.sequences[project.activeSequenceId]!;

describe('columns', () => {
  const fields = fieldsOf(seqOf(ad()));
  const found = (columns: string[], byHand = {}) => Object.fromEntries(matchFields(fields, columns, byHand).map((m) => [m.field.name, m.column]));

  it('are found by their name, however it is written, or by the only one that holds it', () => {
    expect(found(['PHOTO', 'Name', 'Price (USD)'])).toEqual({ Photo: 'PHOTO', name: 'Name', price: 'Price (USD)' });
    // Two prices: that is for the person to say.
    expect(found(['Photo', 'Name', 'Old price', 'New price'])).toEqual({ Photo: 'Photo', name: 'Name', price: null });
    expect(found(['Photo', 'Name', 'Old price', 'New price'], { price: 'New price' }).price).toBe('New price');
    expect(found(['Photo', 'Name', 'Price'], { price: '' }).price).toBe('');
    // A choice from another table does not count when its column is gone.
    expect(found(['Photo', 'Name', 'Price'], { price: 'New price' }).price).toBe('Price');
  });

  it('are handed over by field, and only those that are known', () => {
    expect(columnsOf(matchFields(fields, ['Name', 'Price (USD)'], { photo: '' }))).toEqual({ Photo: '', name: 'Name', price: 'Price (USD)' });
    expect(columnsOf(matchFields(fields, ['Name'], {}))).toEqual({ name: 'Name' });
  });

  it('of another table say nothing about this one', () => {
    expect(isAbout(fields, ['Name', 'What it is'])).toBe(true);
    expect(isAbout(fields, ['Candle', 'On the shelf'])).toBe(false);
    expect(isAbout([], ['Name'])).toBe(false);
  });
});

describe('the names of the versions', () => {
  const rows = [{ Candle: 'Fig', Price: '£28', Photo: 'fig.jpg', Shop: 'amber' }, { Candle: 'Sage', Price: '£28', Photo: 'sage.jpg', Shop: 'amber' }];
  const table = { columns: ['Shop', 'Price', 'Candle', 'Photo'], rows };
  const field = (name: string, column: string | null, kind: 'text' | 'picture' = 'text') => ({ field: { name, kind, clipIds: [] }, column });

  it('say what tells the rows apart, also where only the price is in the picture', () => {
    expect(usualName('Square', [field('Price', 'Price')], table)).toBe('Square · {Candle}');
    expect(usualName('Square', [field('photo', 'Photo', 'picture'), field('name', 'Candle')], table)).toBe('Square · {Candle}');
  });

  it('are left to the edit where nothing does, or the pattern says it itself', () => {
    expect(usualName('Square', [field('Price', 'Price')], { ...table, columns: ['Shop', 'Price'] })).toBeNull();
    expect(usualName('{Candle} square', [field('Price', 'Price')], table)).toBeNull();
  });
});

describe('a row on paper', () => {
  const project = ad();
  const seq = seqOf(project);
  const columns = ['Name', 'Price', 'Photo'];
  const matches = matchFields(fieldsOf(seq), columns, {});
  const fill = (row: Record<string, string>, on = project, name = '') => fillRow(on, seqOf(on), row, 3, matches, name);

  it('shows the ad as it would be, and changes nothing', () => {
    const before = JSON.stringify(project);
    const row = fill({ Name: 'Halden 24', Price: '$59', Photo: 'halden-24' });
    expect(row).toMatchObject({ index: 3, gaps: [], problem: null, there: false });
    const made = row.paper!.project.sequences[row.paper!.sequenceId]!;
    const clips = made.tracks.flatMap((t) => t.clips);
    expect(clips.flatMap((c) => c.text?.text ?? []).sort()).toEqual(['Halden 24', 'Only $59']);
    expect(clips.find((c) => c.kind === 'image')!.assetId).toBe('ast_24');
    expect(JSON.stringify(project)).toBe(before);
    // Drawn again only when something in it is different.
    expect(JSON.stringify(fill({ Name: 'Halden 24', Price: '$59', Photo: 'halden-24' }).paper!.project.sequences)).toBe(JSON.stringify(row.paper!.project.sequences));
  });

  it('says what is missing', () => {
    expect(fill({ Name: 'Halden 24', Price: '', Photo: '' }).gaps).toEqual(['has no price, so "Only {price}" is left out', 'has no Photo, so the picture of the original stays']);
    expect(fill({ Name: 'Halden 24', Price: '$59', Photo: 'nowhere.jpg' })).toMatchObject({ name: 'Halden 24', paper: null, problem: 'cannot be made. There is no picture "nowhere.jpg" in the library.' });
    expect(fill({ Name: '', Price: '', Photo: '', Stock: '4' })).toMatchObject({ paper: null, problem: 'has nothing that goes into this one' });
  });

  it('is known when it was made before', () => {
    const row = { Name: 'Halden 24', Price: '$59', Photo: 'halden-24' };
    const { project: made } = runCommand(project, 'fill_table', { rows: [row] });
    expect(fill(row, made).there).toBe(true);
    expect(fill({ ...row, Price: '$49' }, made).there).toBe(false);
  });

  it('is called by what is its own, also when it is the only one', () => {
    expect(rowNames('Pan · H1 · 9:16', ['Pan · H1 · 9:16 · Halden 24'])).toEqual(['Halden 24']);
    expect(rowNames('Pan · H1 · 9:16', ['Pan · H1 · 9:16 · Halden 24', 'Pan · H1 · 9:16 · Halden 28'])).toEqual(['Halden 24', 'Halden 28']);
    expect(rowNames('Pan · H1 · 9:16', ['Halden 24, $59'])).toEqual(['Halden 24, $59']);
  });

  it('lists the pictures that have to be loaded first', () => {
    const rows = [{ Photo: 'halden-24.jpg' }, { Photo: 'x.jpg' }, { Photo: 'x.jpg' }, { Photo: '' }, { Photo: 'https://shop.com/28.jpg' }];
    expect(missingPictures(project, rows, matches)).toEqual({ files: ['x.jpg'], addresses: ['https://shop.com/28.jpg'] });
  });

  it('lists the photos that would bring their background along', () => {
    const rows = [{ Photo: 'halden-24.jpg' }, { Photo: 'halden-24' }, { Photo: 'pan.png' }, { Photo: 'x.jpg' }];
    // The pattern shows a photo itself.
    expect(uncutPictures(project, seq, rows, matches)).toEqual([]);
    const made = { provider: 'local', model: 'local/flat-background', capability: 'remove-background', prompt: '', costUsd: 0 };
    const free = (id: string, of: string) => makeAsset({ id, kind: 'image', name: `${id}.png`, width: 800, height: 800, hasAlpha: true, ai: { ...made, sourceAssetIds: [of] } });
    const assets = { ...project.assets, pan_free: free('pan_free', 'ast_pan') };
    const { project: shown } = runCommand({ ...project, assets }, 'replace_media', { clipIds: seq.tracks.flatMap((t) => t.clips).filter((c) => c.kind === 'image').map((c) => c.id), assetId: 'pan_free' });
    expect(uncutPictures(shown, seqOf(shown), rows, matches).map((a) => a.id)).toEqual(['ast_24']);
    const done = { ...shown, assets: { ...assets, free_24: free('free_24', 'ast_24') } };
    expect(uncutPictures(done, seqOf(done), rows, matches)).toEqual([]);
  });

  it('knows a column of colours by all its cells', () => {
    const rows = [{ Colour: '#1F3A34', Code: '123456', Note: '#fff' }, { Colour: '#c93', Code: '', Note: 'white' }, { Colour: '', Code: '', Note: '' }];
    expect(colorColumns(['Colour', 'Code', 'Note', 'Nothing'], rows)).toEqual(['Colour']);
  });

  it('is looked at where most of what the table fills can be seen', () => {
    // Name from 30 to 90, price from 60 to 180, the picture all the time: at 90 the name is gone, at 60 all three are there.
    expect(bestFrame(seq, fieldsOf(seq))).toBe(60);
    expect(bestFrame(seq, [])).toBe(0);
  });

  it('is looked at when everything on a scene has come', () => {
    let project = makeProject('Pans', 'ad');
    for (const { id, name } of READY_SCENES.filter((s) => !s.pictures.length)) {
      const { project: next, output } = runCommand(project, 'add_ready_scene', { scene: id, at: 10 });
      const { clipId, sequenceId } = output as { clipId: string; sequenceId: string };
      const { start } = findClip(seqOf(next), clipId)!.clip;
      const inside = bestFrame(seqOf(next), [{ name: 'price', kind: 'text', clipIds: [clipId] }]) - start;
      const texts = next.sequences[sequenceId]!.tracks.flatMap((t) => t.clips).filter((c) => c.text);
      expect(texts.filter((c) => c.start + (c.motionIn?.duration ?? 0) > inside || c.start + c.duration - (c.motionOut?.duration ?? 0) < inside), name).toEqual([]);
      project = next;
    }
  });
});
