import { describe, expect, it } from 'vitest';
import { nearest, ranked, score, type Findable } from './rank';

const item = (label: string, group = 'Actions', words = '', more: Partial<Findable> = {}): Findable => ({ id: label, label, group, words, ...more });
const LIST = [
  item('Split at the playhead', 'Cut', 'cut razor blade add edit slice'),
  item('Split every track', 'Cut', 'cut razor blade all tracks add edit'),
  item('Blade: click to cut; Shift cuts every track', 'Tools', 'razor split cut tool'),
  item('Stretch: drag an end to change the speed', 'Tools', 'rate stretch retime speed tool slow fast'),
  item('Add a dissolve at the nearest cut', 'Cut', 'transition crossfade cross fade blend'),
  item('Dissolve', 'Transitions', 'Soft'),
  item('Gaussian blur', 'Effects', 'even softening'),
  item('Zoom blur', 'Effects', 'rush'),
  item('Main track without gaps, on or off', 'Tools', 'magnetic main track magnet storyline close gaps position'),
  item('Café interview.mp4', 'Files', '', { detail: 'Video, 0:42' }),
];
const found = (query: string, recent?: string[]): string[] => ranked(query, LIST, recent).map((i) => i.label);

describe('finding', () => {
  it('takes the first letters of a name before anything else', () => {
    expect(found('split')[0]).toBe('Split at the playhead');
    expect(found('dis')[0]).toBe('Dissolve');
    expect(found('blur').slice(0, 2)).toEqual(['Gaussian blur', 'Zoom blur']);
  });

  it('knows the words of other editors', () => {
    expect(found('rate str')).toEqual(['Stretch: drag an end to change the speed']);
    expect(found('magnetic')[0]).toBe('Main track without gaps, on or off');
    expect(found('razor')).toHaveLength(3);
    expect(found('crossfade')).toEqual(['Add a dissolve at the nearest cut']);
  });

  it('does not care about the order of the words, capitals and accents', () => {
    expect(found('PLAYHEAD spl')).toEqual(['Split at the playhead']);
    expect(found('cafe')).toEqual(['Café interview.mp4']);
  });

  it('narrows down with every word', () => {
    expect(found('split track')).not.toContain('Split at the playhead');
    expect(found('blur nonsense')).toEqual([]);
  });

  it('does not stumble over small words, but counts them where they are', () => {
    expect(found('how do i blur')).toEqual(['Gaussian blur', 'Zoom blur']);
    expect(found('on the interview')).toEqual(['Café interview.mp4']);
    expect(found('make it slow')).toEqual(['Stretch: drag an end to change the speed']);
    expect(ranked('circle something at the price', [item('Drawn circle', 'Elements', 'ring round price')])).toHaveLength(1);
    expect(ranked('fade in', [item('Fade: goes out'), item('Fade: comes in')]).map((i) => i.label)).toEqual(['Fade: comes in', 'Fade: goes out']);
    expect(ranked('add my logo', [item('Over the film', 'Elements', 'logo at the end add'), item('Logo', 'Elements', 'watermark', { blocked: 'None yet.' })])[0]!.label).toBe('Logo');
    // Alone it does not bring up everything.
    expect(found('the')).toHaveLength(3);
  });

  it('understands a whole sentence about a video', () => {
    const list = [
      item('Show it whole', 'Timeline', 'crop cut off video films'), item('Crop', 'Inspector', 'trim edges'), item('Position and size', 'Inspector', 'rotate flip bigger logo'), item('Colour', 'Inspector', 'color grade'),
      item('Play backwards; again for faster', 'Play', 'reverse'), item('Speed', 'Inspector', 'faster slower reverse'), item('Sticker: Gift', 'Elements', 'present'), item('Export', 'App', 'mp4 gif'), item('Before and after', 'Elements'), item('Lay a still over it', 'View', 'before after'),
    ];
    const first = (query: string) => ranked(query, list)[0]?.label;
    expect(first('crop the video')).toBe('Crop');
    expect(first('rotate this clip')).toBe('Position and size');
    expect(first('make my logo bigger please')).toBe('Position and size');
    expect(first('fix the colors')).toBe('Colour');
    expect(first('make it faster')).toBe('Speed');
    expect(first('make a gif')).toBe('Export');
    expect(first('before after')).toBe('Before and after');
    // The noun counts when it is all there is.
    expect(ranked('add a video', list).map((i) => i.label)).toEqual(['Show it whole']);
    expect(ranked('juggle the video', list)).toEqual([]);
  });

  it('does not let the word clip decide what a sentence is about', () => {
    const list = [item('Split screen: Side by side', 'Clip', '', { detail: 'On "a clip"' }), item('Put another one in here: Split', 'Clip'), item('Split at the playhead', 'Cut', 'razor', { shortcut: 'edit.split', alias: 'Cut here' }), item('Cut out the background', 'Inspector')];
    expect(ranked('split a clip', list)[0]!.label).toBe('Split at the playhead');
    expect(ranked('split this video here', list)[0]!.label).toBe('Split at the playhead');
    expect(ranked('split', list.map((i) => (i.shortcut ? { ...i, blocked: 'Nothing here.' } : i)))[0]!.label).toBe('Split at the playhead');
    expect(ranked('cut', list).map((i) => i.label)).toEqual(['Split at the playhead', 'Cut out the background']);
  });

  it('offers what comes closest when nothing fits all of it, but not after one word of two', () => {
    const list = [item('Split screen: Side by side', 'Frame', 'two'), item('Two columns', 'Elements'), item('Layout for colour', 'Layouts', 'mode')];
    expect(ranked('two people side by side', list)).toEqual([]);
    expect(nearest('two people side by side', list).map((i) => i.label)).toEqual(['Split screen: Side by side']);
    expect(nearest('dark mode', list)).toEqual([]);
    expect(ranked('5 columns', list)).toHaveLength(1);
  });

  it('takes words that belong together for more than their parts', () => {
    const list = [item('Alt picks only the picture', 'Tools', 'select in'), item('Position and size', 'Inspector', 'scale frame pip picture in picture')];
    expect(ranked('picture in picture', list)[0]!.label).toBe('Position and size');
    expect(ranked('too loud', [item('Balance everything', 'Timeline', 'quiet loud')])).toHaveLength(1);
  });

  it('forgives left out letters, but only from the first letter of a word on', () => {
    expect(found('dslv')).toContain('Dissolve');
    expect(found('zb')).toEqual(['Zoom blur']);
    expect(found('xqz')).toEqual([]);
  });

  it('finds everything under a heading, and by what stands beside a name', () => {
    expect(found('effects')).toEqual(['Gaussian blur', 'Zoom blur']);
    expect(found('0:42')).toEqual(['Café interview.mp4']);
  });

  it('puts what was used lately first where both fit, not where another one fits far better', () => {
    expect(found('blur', ['Zoom blur'])[0]).toBe('Zoom blur');
    expect(found('dissolve', ['Add a dissolve at the nearest cut'])[0]).toBe('Dissolve');
  });

  it('keeps what cannot be done now below what can', () => {
    const list = [item('Paste at the playhead', 'Clips', '', { blocked: 'Copy a clip first.' }), item('Paste the look onto the selection', 'Clips')];
    expect(ranked('paste', list).map((i) => i.label)).toEqual(['Paste the look onto the selection', 'Paste at the playhead']);
  });

  it('leaves the order alone while nothing is typed', () => {
    expect(ranked('  ', LIST)).toEqual(LIST);
    expect(score('', LIST[0]!)).toBe(0);
  });
});
