import { describe, expect, it } from 'vitest';
import { parseSubtitles, parseTranscript } from './subtitles';

const srt = (...lines: string[]): string => lines.map((line, i) => `${i + 1}\r\n00:00:${i * 2},000 --> 00:00:${i * 2 + 2},000\r\n${line}`).join('\r\n\r\n');
const said = (text: string): string[] => parseTranscript(text).map((c) => `${c.speaker ?? '?'}: ${c.text}`);

describe('lines to show', () => {
  it('lose their tags and keep the names in front', () => {
    expect(parseSubtitles('1\n00:01,500 --> 00:03,000 align:start\n<i>Maya:</i> bread &amp;\nbutter\n\nNOTE nothing')).toEqual([{ start: 1.5, end: 3, text: 'Maya: bread & butter' }]);
  });
});

describe('a transcript', () => {
  it('knows who speaks from the names in front of the lines, until the next name', () => {
    const lines = ['Maya: Welcome back.', 'It is about bread today.', 'And about rye.', '- Tom Okafor: Hello.', 'I bake at five.', 'Remember: salt.', 'And water.', '>> Maya: Why at five?', 'Tom Okafor: Because.', 'It takes time.'];
    expect(said(srt(...lines))).toEqual([
      'Maya: Welcome back.', 'Maya: It is about bread today.', 'Maya: And about rye.', 'Tom Okafor: Hello.', 'Tom Okafor: I bake at five.', 'Tom Okafor: Remember: salt.', 'Tom Okafor: And water.', 'Maya: Why at five?', 'Tom Okafor: Because.', 'Tom Okafor: It takes time.',
    ]);
  });

  it('takes a name that stands there once when every line has one', () => {
    expect(said(srt('Maya: Hi.', 'Tom: Hello.'))).toEqual(['Maya: Hi.', 'Tom: Hello.']);
  });

  it('does not take other words with a colon for a name', () => {
    const lines = ['Episode 41: the bakery.', 'It starts at five.', 'With rye.', 'Remember: never hurry.', 'Flour and water.', 'And salt.', 'Remember: salt.'];
    expect(said(srt(...lines))).toEqual(lines.map((line) => `?: ${line}`));
  });

  it('reads the voices of a .vtt file, also two in one line', () => {
    const [first, second, third] = parseTranscript('WEBVTT\n\n00:00.000 --> 00:03.000\n<v Maya Okafor>Hello there you</v>\n<v.loud Tom>Hi</v>\n\n00:03.000 --> 00:04.000\n<v Tom>Bread.</v>');
    expect(first).toEqual({ start: 0, end: expect.closeTo(2.65, 1), text: 'Hello there you', speaker: 'Maya Okafor' });
    expect(second).toEqual({ start: first!.end, end: 3, text: 'Hi', speaker: 'Tom' });
    expect(third).toEqual({ start: 3, end: 4, text: 'Bread.', speaker: 'Tom' });
  });

  it('gives every line the time until the next one, so that words stay in their order', () => {
    expect(parseTranscript('1\n00:00:00,000 --> 00:00:04,000\nhello everyone\n\n2\n00:00:02,500 --> 00:00:06,000\nand welcome').map((c) => [c.start, c.end])).toEqual([[0, 2.5], [2.5, 6]]);
  });

  it('reads captions that roll up the screen once, with the time of each word', () => {
    const rolling = `WEBVTT\n\n00:00:00.160 --> 00:00:02.000 align:start\n \nhello<00:00:00.480><c> everyone</c>\n\n00:00:02.000 --> 00:00:02.010\nhello everyone\n \n\n00:00:02.010 --> 00:00:04.000\nhello everyone\nwelcome<00:00:02.700><c> back</c>`;
    expect(parseTranscript(rolling)).toEqual([
      { start: 0.16, end: 0.48, text: 'hello' }, { start: 0.48, end: 2, text: 'everyone' }, { start: 2.01, end: 2.7, text: 'welcome' }, { start: 2.7, end: 4, text: 'back' },
    ]);
  });

  it('keeps a line that was said twice', () => {
    expect(said(srt('No.', 'No.'))).toEqual(['?: No.', '?: No.']);
  });

  it('is empty without times', () => {
    expect(parseTranscript('Maya: Welcome back.\n\nTom: Hello.')).toEqual([]);
  });
});
