import { extractMentions, linkMentions, toggleReaction, emptyReactions } from '@guild/shared/community';
import { describe, expect, it } from 'vitest';
import { excerptOf, ftsQuery, likePattern, slugify } from './text.ts';

describe('excerptOf', () => {
  it('strips Markdown down to readable text', () => {
    const markdown = [
      '# A heading',
      '',
      '> A quote with **bold**, _emphasis_ and `code`.',
      '',
      '- a [link](https://example.com/path) and an ![image alt](https://example.com/a.png)',
      '1. numbered <b>html</b>',
      '',
      '```js',
      'const hidden = true;',
      '```',
      '',
      '---',
      'The end.',
    ].join('\n');
    expect(excerptOf(markdown)).toBe('A heading A quote with bold, emphasis and code. a link and an image alt numbered html The end.');
  });

  it('cuts long text at a word and marks the cut', () => {
    const excerpt = excerptOf(`${'word '.repeat(100)}`, 52);
    expect(excerpt).toBe(`${'word '.repeat(10).trim()}…`);
    expect(excerptOf('x'.repeat(400))).toHaveLength(281);
    expect(excerptOf('short')).toBe('short');
    expect(excerptOf('```\nonly code\n```')).toBe('');
  });

  it('keeps underscores inside words, such as a mentioned handle', () => {
    expect(excerptOf('cc @leo_brandt about _this_ and __that__, see utm_source')).toBe('cc @leo_brandt about this and that, see utm_source');
  });

  it('reads tables, task lists and quotes as plain sentences', () => {
    const table = ['Two ways:', '', '| | Fixed scope | Fixed outcome |', '| --- | :---: | ---: |', '| Price | Lower | Higher |'].join('\n');
    expect(excerptOf(table)).toBe('Two ways: Fixed scope Fixed outcome Price Lower Higher');
    expect(excerptOf('- [x] Record the interview\n- [ ] Turn it into a post\n* plain item')).toBe('Record the interview Turn it into a post plain item');
    expect(excerptOf('> **A:** Learn to climb.\n>\n> **B:** Finish a route.\n\nWhich one?')).toBe('A: Learn to climb. B: Finish a route. Which one?');
  });
});

describe('slugify, likePattern and ftsQuery', () => {
  it('builds space addresses', () => {
    expect(slugify('Offers & Pricing')).toBe('offers-and-pricing');
    expect(slugify('  Café Owners!  ')).toBe('cafe-owners');
    expect(slugify('!!!')).toBe('');
    expect(slugify('a'.repeat(60))).toHaveLength(40);
  });

  it('escapes LIKE wildcards', () => {
    expect(likePattern('100%_done\\')).toBe('%100\\%\\_done\\\\%');
  });

  it('quotes every word and prefixes the last once it has three characters', () => {
    expect(ftsQuery('Pricing a work')).toBe('"pricing" "a" "work"*');
    expect(ftsQuery('x" OR "yes')).toBe('"x" "or" "yes"*');
    expect(ftsQuery('  *** ')).toBeNull();
    expect(ftsQuery('a b c d e f g hij k l')).toBe('"a" "b" "c" "d" "e" "f" "g" "hij"*');
    // Two letters start most of the words in the community: they match as a whole word, never as a prefix.
    expect(ftsQuery('ma')).toBe('"ma"');
    expect(ftsQuery('email ad')).toBe('"email" "ad"');
    expect(ftsQuery('mar')).toBe('"mar"*');
  });
});

describe('mentions', () => {
  const text = [
    'Thanks @Grace_H, and @sam (too short for nobody: @ab).',
    'Not mentions: ada@grace_h.example, https://example.com/@grace_h, [@grace_h](/somewhere) and `@grace_h`.',
    '```',
    '@grace_h in a code block',
    '```',
    '@grace_h again at the start of a line.',
  ].join('\n');

  it('finds handles in prose only, once each', () => {
    expect(extractMentions(text)).toEqual(['grace_h', 'sam']);
    expect(extractMentions('no mentions here')).toEqual([]);
    expect(extractMentions('@this_handle_is_far_too_long_to_be_real')).toEqual([]);
  });

  it('links only the handles that belong to members, and leaves code and existing links alone', () => {
    const linked = linkMentions(text, ['grace_h']);
    expect(linked).toContain('Thanks [@grace_h](/u/grace_h), and @sam (too');
    expect(linked).toContain('ada@grace_h.example, https://example.com/@grace_h, [@grace_h](/somewhere) and `@grace_h`.');
    expect(linked).toContain('```\n@grace_h in a code block\n```');
    expect(linked).toContain('\n[@grace_h](/u/grace_h) again at the start');
    expect(linkMentions(text, [])).toBe(text);
  });
});

describe('toggleReaction', () => {
  it('adds and removes the viewer’s reaction without going below zero', () => {
    const liked = toggleReaction(emptyReactions(), 'like', true);
    expect(liked).toEqual({ counts: { like: 1, insightful: 0, celebrate: 0, love: 0 }, total: 1, mine: ['like'] });
    expect(toggleReaction(liked, 'like', true)).toBe(liked);
    expect(toggleReaction(liked, 'like', false)).toEqual(emptyReactions());
    expect(toggleReaction(emptyReactions(), 'love', false)).toEqual(emptyReactions());
  });
});
