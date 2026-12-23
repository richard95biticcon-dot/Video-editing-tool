import { describe, expect, it } from 'vitest';
import { aboutEpisode, linkOf } from './links';

describe('a line that was pasted', () => {
  it.each([
    ['https://example.com/clip.mp4', 'https://example.com/clip.mp4'],
    ['HTTP://example.com/a(1).mp4', 'HTTP://example.com/a(1).mp4'],
    ['pcast://feeds.example.com/show.xml', 'pcast://feeds.example.com/show.xml'],
    ['www.dropbox.com/scl/fi/ab/clip.mp4?rlkey=k&dl=0', 'https://www.dropbox.com/scl/fi/ab/clip.mp4?rlkey=k&dl=0'],
    ['drive.google.com/file/d/1AbC/view', 'https://drive.google.com/file/d/1AbC/view'],
    ['Footage is here: https://we.tl/t-Ab12.', 'https://we.tl/t-Ab12'],
    ['Shoot day (https://example.com/a.mp4), thanks!', 'https://example.com/a.mp4'],
    ['<https://example.com/a.mp4>', 'https://example.com/a.mp4'],
    ['"https://example.com/a.mp4"', 'https://example.com/a.mp4'],
  ])('%s is an address', (line, address) => expect(linkOf(line)).toBe(address));

  it.each(['/Users/you/Movies/shoot', '~/Movies/a.mp4', 'C:\\Videos\\https', '\\\\nas\\clips', '"/Users/you/My films"', 'clip.mp4', 'clips/one.mp4', 'and/or', 'e.g./i.e.', '/Volumes/web/https://example.com/a.mp4', ''])('%s is no address', (line) => expect(linkOf(line)).toBeNull());
});

it('says when an episode came out, how long it is and how large', () => {
  const now = Date.UTC(2026, 11, 22);
  expect(aboutEpisode({ title: 'One', url: '', at: now - 3 * 86_400_000, seconds: 3723, sizeBytes: 58_400_000 }, now)).toBe('3 days ago · 1:02:03 · 58 MB');
  expect(aboutEpisode({ title: 'One', url: '', seconds: 45 }, now)).toBe('0:45');
  expect(aboutEpisode({ title: 'One', url: '' }, now)).toBe('');
});
