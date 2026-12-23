import { expect, it } from 'vitest';
import { endingOf, isFootage } from './alternates';
import { describeLibrary } from './describe';
import { makeAsset } from './defaults';
import { Editor } from './commands/testing';

const brief = makeAsset({ id: 'ast_brief', kind: 'document', name: 'Winter brief', files: { original: '/media/p/ast_brief/original.docx' } });

it('knows what can be on a timeline, and what a file was when it came', () => {
  expect((['video', 'audio', 'image', 'document', 'font', 'lut'] as const).filter((kind) => isFootage(makeAsset({ id: 'a', kind, name: 'x' })))).toEqual(['video', 'audio', 'image']);
  expect(endingOf(brief)).toBe('docx');
  expect(endingOf({ files: {} })).toBe('');
});

it('keeps a document in the library and off the timeline', () => {
  const e = new Editor();
  e.run('add_assets', { assets: [brief] });
  expect(() => e.run('add_clip', { assetId: 'ast_brief' })).toThrow('"Winter brief" is a document, not footage.');
  expect(describeLibrary(e.project)).toContain('ast_brief');
});
