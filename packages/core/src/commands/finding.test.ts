import { describe, expect, it } from 'vitest';
import { describeLibrary } from '../describe';
import { Editor } from './testing';

describe('saved searches', () => {
  it('keeps words, filters and the folder under a name, and drops what asks for nothing', () => {
    const e = new Editor();
    const { binId } = e.run<{ binId: string }>('create_bin', { name: 'Shoot' });
    const { searchId } = e.run<{ searchId: string }>('save_search', { name: ' Free b-roll ', query: 'kitchen', filter: { role: 'broll', use: 'unused', ai: false }, binId });
    expect(e.project.searches).toEqual({ [searchId]: { id: searchId, name: 'Free b-roll', query: 'kitchen', filter: { role: 'broll', use: 'unused' }, binId } });
  });

  it('changes only what is given', () => {
    const e = new Editor();
    const { searchId } = e.run<{ searchId: string }>('save_search', { name: 'Red', query: 'pan', filter: { label: 'red' } });
    e.run('save_search', { searchId, name: 'Red ones' });
    expect(e.project.searches![searchId]).toMatchObject({ name: 'Red ones', query: 'pan', filter: { label: 'red' } });
    e.run('save_search', { searchId, query: '', filter: { favorite: true } });
    expect(e.project.searches![searchId]).toEqual({ id: searchId, name: 'Red ones', query: '', filter: { favorite: true } });
    e.run('remove_search', { searchId });
    expect(e.project.searches).toEqual({});
  });

  it('refuses a search without a question, without a name, or that is not there', () => {
    const e = new Editor();
    expect(() => e.run('save_search', { name: 'All' })).toThrow(/asks for nothing/);
    expect(() => e.run('save_search', { query: 'pan' })).toThrow(/needs a name/);
    expect(() => e.run('save_search', { searchId: 'fnd_nothere', name: 'x' })).toThrow(/No saved search/);
    const { searchId } = e.run<{ searchId: string }>('save_search', { name: 'Pan', query: 'pan' });
    expect(() => e.run('save_search', { searchId, query: '' })).toThrow(/asks for nothing/);
    expect(e.project.searches![searchId]!.query).toBe('pan');
  });
});

describe('labels', () => {
  it('are put on and taken off, and the AI reads them', () => {
    const e = new Editor();
    const [asset] = Object.values(e.project.assets);
    e.run('set_asset', { assetIds: [asset!.id], label: 'teal' });
    expect(e.project.assets[asset!.id]!.label).toBe('teal');
    expect(describeLibrary(e.project)).toContain('teal label');
    expect(describeLibrary(e.project, { label: 'teal' }).split('\n')).toHaveLength(1);
    expect(describeLibrary(e.project, { label: 'red' })).toBe('No media matches.');
    e.run('set_asset', { assetIds: [asset!.id], label: null });
    expect(e.project.assets[asset!.id]).not.toHaveProperty('label');
  });
});
