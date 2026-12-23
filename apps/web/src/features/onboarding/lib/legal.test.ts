import { describe, expect, it } from 'vitest';
import { demoteHeadings } from './legal.ts';

describe('demoteHeadings', () => {
  it('moves every heading one level down and leaves the rest alone', () => {
    expect(demoteHeadings('# Terms\n\nText with a #hashtag.\n\n## Refunds\n###### Deepest\n#NotAHeading')).toBe(
      '## Terms\n\nText with a #hashtag.\n\n### Refunds\n###### Deepest\n#NotAHeading',
    );
  });

  it('turns an underlined level-one heading into level two', () => {
    expect(demoteHeadings('Terms\n=====\n\nBody')).toBe('Terms\n-----\n\nBody');
  });

  it('does not touch fenced code', () => {
    const source = '```sh\n# a comment\n```\n\n~~~\n# another\n~~~\n# Real';
    expect(demoteHeadings(source)).toBe('```sh\n# a comment\n```\n\n~~~\n# another\n~~~\n## Real');
  });
});
