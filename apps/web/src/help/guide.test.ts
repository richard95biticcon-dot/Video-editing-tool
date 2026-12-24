import { describe, expect, it } from 'vitest';
import text from '../../../../docs/GUIDE.md?raw';
import { chapterFor, chaptersIn, keysHere } from './guide';

describe('the guide in the app', () => {
  it('names the keys of this computer only', () => {
    expect(keysHere('press Ctrl+K (Cmd+K on a Mac), then Ctrl+Z (Cmd+Z). Six days.', true)).toBe('press Cmd+K, then Cmd+Z. Six days.');
    expect(keysHere('press Ctrl+K (Cmd+K on a Mac)', false)).toBe('press Ctrl+K');
    expect(keysHere(text, true)).not.toMatch(/Ctrl\+/);
    expect(keysHere(text, false)).not.toMatch(/Cmd\+/);
  });

  it('is split into chapters, with whole paragraphs and lists as they are', () => {
    const [first, second] = chaptersIn('# How\n\nFor whoever\nmakes videos.\n\n## Start\n\n| a | b |\n| - | - |\n| c | d |\n\nDrop files\nanywhere.\n\n## Money\n\n- one that\n  goes on\n- two\n1. three\n');
    expect(first).toEqual({ title: 'Start', text: 'For whoever makes videos.\n\n| a | b |\n| - | - |\n| c | d |\n\nDrop files anywhere.' });
    expect(second).toEqual({ title: 'Money', text: '- one that\n  goes on\n- two\n1. three' });
  });

  it('opens where somebody works, and at the start on the start page', () => {
    const guide = chaptersIn(text);
    expect(guide.length).toBeGreaterThan(6);
    expect(['ads', 'clips', 'edit', undefined].map((mode) => chapterFor(mode as 'ads', guide).split(':')[0])).toEqual(['Ads', 'Clips', 'Editing by hand', 'Start']);
  });
});
