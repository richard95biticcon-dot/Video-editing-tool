import { describe, expect, it } from 'vitest';
import { childOf, childrenOf, flagOf, numberOf, readXml, textOf } from './xml';

const problem = (source: string, limits?: Parameters<typeof readXml>[1]): string => {
  try {
    readXml(source, limits);
  } catch (error) {
    return (error as Error).message;
  }
  return 'none';
};

describe('XML from anywhere', () => {
  it('reads elements, attributes, text, notes and raw text', () => {
    const root = readXml(`\uFEFF<?xml version="1.0" encoding="UTF-8"?>
      <!DOCTYPE xmeml>
      <!-- a > note < with signs -->
      <xmeml version="5" name='It&apos;s'>
        <clip id="a b"><name>Tom &amp; J&#233;r&#xF4;me &lt;1&gt;</name><on>TRUE</on><at> 12.5 </at><none/></clip>
        <words><![CDATA[a < b && c]]> and on</words>
        <spaces> </spaces>
      </xmeml>`);
    expect(root.name).toBe('xmeml');
    expect({ ...root.attrs }).toEqual({ version: '5', name: "It's" });
    const clip = childOf(root, 'clip');
    expect(clip?.attrs.id).toBe('a b');
    expect(textOf(clip, 'name')).toBe('Tom & Jérôme <1>');
    expect(numberOf(clip, 'at')).toBe(12.5);
    expect(numberOf(clip, 'name')).toBeUndefined();
    expect(flagOf(clip, 'on')).toBe(true);
    expect(textOf(clip, 'none')).toBeUndefined();
    expect(textOf(root, 'words')).toBe('a < b && c and on');
    expect(childOf(root, 'spaces')?.text).toBe(' ');
    expect(root.text).toBe('');
    expect(childrenOf(root, 'clip', 'words')).toHaveLength(2);
  });

  it('follows nothing that a file defines for itself', () => {
    const bomb = `<!DOCTYPE lolz [
      <!ENTITY lol "lol"> <!-- it's ] only > a note -->
      <!ENTITY lol2 "&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;">
      <!ENTITY lol3 "&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;">
      <!ENTITY file SYSTEM "file:///etc/passwd">
    ]><xmeml><name>&lol3; &file; &#0; &#xD800; &#x110000;</name></xmeml>`;
    expect(textOf(readXml(bomb), 'name')).toBe('&lol3; &file; &#0; &#xD800; &#x110000;');
  });

  it('keeps names that mean something to the language apart from it', () => {
    const root = readXml('<a __proto__="1" constructor="2"><__proto__>x</__proto__></a>');
    expect(root.attrs['__proto__']).toBe('1');
    expect(({} as Record<string, unknown>)['1']).toBeUndefined();
    expect(textOf(root, '__proto__')).toBe('x');
  });

  it('says what is broken and where', () => {
    expect(problem('<a>\n<b></a>')).toBe('This file is damaged: "a" is closed where "b" is open in line 2.');
    expect(problem('<a>\n<b>')).toBe('This file is damaged: it ends before "b" is closed, in line 2.');
    expect(problem('</a>')).toMatch(/closed where nothing is open/);
    expect(problem('<a b=1/>')).toMatch(/"a" is not written to its end in line 1/);
    expect(problem('<a>\n\n<!-- never closed')).toMatch(/ends in the middle of something that begins in line 3/);
    expect(problem('<a>1 < 2</a>')).toMatch(/begins nothing/);
    expect(problem('<!DOCTYPE a [ <!ENTITY')).toMatch(/ends in the middle/);
    expect(problem('')).toMatch(/nothing in this file/);
    expect(problem('only words')).toMatch(/nothing in this file/);
  });

  it('gives up on what is too large, too deep or too much', () => {
    expect(problem('<a/>', { letters: 3, depth: 9, nodes: 9 })).toMatch(/larger than any timeline/);
    expect(problem('<a>'.repeat(300))).toMatch(/deeper in each other/);
    expect(problem(`<a>${'<b/>'.repeat(20)}</a>`, { letters: 1e6, depth: 9, nodes: 10 })).toMatch(/more than any timeline/);
  });

  it('does not slow down with what is written to slow it down', () => {
    const long = 300_000;
    const started = Date.now();
    for (const source of [`<a ${' '.repeat(long)}`, `<${'a'.repeat(long)}`, `<a ${'b'.repeat(long)}`, `<a b="${'c'.repeat(long)}`, `<!DOCTYPE ${'<!--'.repeat(long / 4)}`, `<a>${'&#1'.repeat(long / 3)}</a>`, `<a>${'<'.repeat(long)}`, `<a ${'b="1" '.repeat(long / 6)}/>`]) problem(source);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});
