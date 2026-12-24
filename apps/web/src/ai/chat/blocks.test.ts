import { describe, expect, it } from 'vitest';
import { blocks } from './blocks';

describe('what the copilot writes', () => {
  it('splits into paragraphs, titles, lists and code', () => {
    expect(blocks('Done.\nTwo lines.\n\n## Next\n- one\n- two\n  goes on\n\n1. first\n2. second\n```\na b\n```\nEnd')).toEqual([
      { type: 'text', lines: ['Done.', 'Two lines.'] },
      { type: 'title', lines: ['Next'] },
      { type: 'list', ordered: false, from: 1, items: [{ text: 'one', deep: false }, { text: 'two goes on', deep: false }] },
      { type: 'list', ordered: true, from: 1, items: [{ text: 'first', deep: false }, { text: 'second', deep: false }] },
      { type: 'code', lines: ['a b'] },
      { type: 'text', lines: ['End'] },
    ]);
  });

  it('keeps a list together across empty lines and holds deeper points', () => {
    expect(blocks('- one\n\n- two\n    - deeper')).toEqual([{ type: 'list', ordered: false, from: 1, items: [{ text: 'one', deep: false }, { text: 'two', deep: false }, { text: 'deeper', deep: true }] }]);
  });

  it('keeps what is quoted together, such as the text of a post', () => {
    expect(blocks('For TikTok:\n> Eleven pounds in the bank.\n>\n> #bakery\nUpload it there.\n\n>and this')).toEqual([
      { type: 'text', lines: ['For TikTok:'] },
      { type: 'quote', lines: ['Eleven pounds in the bank.', '', '#bakery'] },
      { type: 'text', lines: ['Upload it there.'] },
      { type: 'quote', lines: ['and this'] },
    ]);
  });

  it('reads tables, also while they are still arriving', () => {
    const whole = 'The hooks:\n| Hook | Seconds |\n| :-- | --: |\n| Only at night | 2.1 |\n| A \\| B |\nTest both.';
    expect(blocks(whole)).toEqual([
      { type: 'text', lines: ['The hooks:'] },
      { type: 'table', head: ['Hook', 'Seconds'], rows: [['Only at night', '2.1'], ['A | B']] },
      { type: 'text', lines: ['Test both.'] },
    ]);
    expect(blocks('| Hook | Sec')).toEqual([{ type: 'table', head: [], rows: [['Hook', 'Sec']] }]);
  });

  it('survives text that stops in the middle, as it does while it arrives', () => {
    expect(blocks('Look:\n```\nhalf')).toEqual([{ type: 'text', lines: ['Look:'] }, { type: 'code', lines: ['half'] }]);
  });
});
