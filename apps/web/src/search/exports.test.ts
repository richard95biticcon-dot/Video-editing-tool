import { describe, expect, it, vi } from 'vitest';
import { PRESETS } from '../export/presets';
import type { Row } from './entries';
import { ranked } from './rank';

const { pickPreset, openExport } = vi.hoisted(() => ({ pickPreset: vi.fn(), openExport: vi.fn() }));
vi.mock('../export/form', () => ({ pickPreset }));
vi.mock('../export/queue', () => ({ showFiles() {}, unfinished: () => [] }));
vi.mock('../export/deleting', () => ({ openDeleting() {} }));
vi.mock('../state/app', () => ({ showError() {} }));
vi.mock('../state/view', () => ({ openExport }));
const { exportRows } = await import('./exports');

const first = (typed: string): string | undefined => ranked(typed, exportRows().map((row: Row) => ({ ...row, group: 'Project', blocked: row.blocked || undefined })))[0]?.id;

describe('kinds of files', () => {
  it('are found by what people call them', () => {
    const typed = { mp3: 'sound', 'export audio only': 'sound', 'podcast feed': 'podcast', 'show notes': 'podcast', 'export as wav': 'sound', gif: 'gif', prores: 'master', 'transparent background': 'clear', 'export for tiktok': 'tiktok', subtitles: 'captions', 'save a frame': 'still', stems: 'stems' };
    expect(Object.fromEntries(Object.keys(typed).map((words) => [words, first(words)]))).toEqual(Object.fromEntries(Object.entries(typed).map(([words, id]) => [words, `export.${id}`])));
    expect(first('exported files')).toBe('project.exports');
  });

  it('open the window with that kind chosen, all but the one that has a row of its own', () => {
    const rows = exportRows();
    expect(rows.filter((row) => row.id.startsWith('export.'))).toHaveLength(PRESETS.length - 1);
    rows.find((row) => row.id === 'export.sound')!.run();
    expect(pickPreset).toHaveBeenCalledWith('sound');
    expect(openExport).toHaveBeenCalledOnce();
  });
});
