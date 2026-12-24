import { chapterList, chaptersOf, makeAsset, makeProject, runCommand, type CommandInput, type CommandName, type Project, type Transcript } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { AD_PLACES } from '../studios/ads/craft/post';
import { chaptersIn, draftAd, draftPosts, PLACES, readPosts, withChapters } from './drafts';
import { othersLike, subjectOf } from './subject';

const asset = makeAsset({ id: 'ast_talk', kind: 'video', name: 'Talk.mp4', status: 'ready', duration: 600, width: 1920, height: 1080, hasAudio: true, hasTranscript: true });
const spoken = (text: string, from = 0): Transcript['words'] => text.split(' ').map((word, i) => ({ text: word, start: from + i * 0.4, end: from + i * 0.4 + 0.35 }));
const words = [...spoken('Welcome to the bakery show everybody.', 1), ...spoken('I nearly closed the bakery after eleven bad months in a row.', 10), ...spoken('The sourdough was three pounds eighty.', 20), ...spoken('Would you pay five pounds for sourdough?', 30)];
const transcripts = { [asset.id]: { assetId: asset.id, language: 'en', provider: 'test', words } satisfies Transcript };
const edit = <N extends CommandName>(project: Project, name: N, input: CommandInput<N>): Project => runCommand(project, name, input, { transcripts }).project;
const open = (project: Project) => project.sequences[project.activeSequenceId]!;

function talk(): Project {
  const project = edit(makeProject('Show', 'edit'), 'add_assets', { assets: [asset] });
  return edit(project, 'add_clip', { assetId: asset.id, at: 0, to: 40 });
}

describe('what a video says and shows', () => {
  it('takes the words over it, without its button and its address', () => {
    let project = talk();
    const plain = subjectOf(project, open(project), transcripts);
    expect(plain.lines).toHaveLength(4);
    // Nothing is written over it, so its strongest line has to do, never the name of the timeline.
    expect(plain.headline).toBeTruthy();
    expect(plain.lines.some((l) => l.toLowerCase().startsWith(plain.headline.toLowerCase().slice(0, 12)))).toBe(true);
    for (const [text, at] of [['Fresh every *morning*', 2], ['Shop now', 3], ['bakery.example', 3], ['Free delivery until 31 January', 4], ['Fresh every morning', 6]] as const) project = edit(project, 'add_text', { text, at, duration: 2 });
    expect(subjectOf(project, open(project), transcripts).shown).toEqual(['Fresh every morning', 'Free delivery until 31 January']);
  });

  it('tells small print from what is said for it, and keeps two prices below each other apart', () => {
    let project = edit(makeProject('Cans', 'ad'), 'set_brand', { name: 'Brisk' });
    project = edit(project, 'set_learned', { learned: [{ id: 'les_1', text: 'Every ad must show "Steeped in small batches here" for two seconds.', at: 1 }] });
    const lines = ['Coffee that *waits*\nfor you', '$3.49 a can\n$13.50 for a pack of four', 'Pack of 4 for\n$13.50', 'Contains 180 mg caffeine per can', 'Contains real vanilla', 'Results may vary.', 'Steeped in small batches here'];
    for (const [i, text] of lines.entries()) project = edit(project, 'add_text', { text, at: i * 2, duration: 2 });
    expect(subjectOf(project, open(project), {})).toMatchObject({
      headline: 'Coffee that waits for you', shown: ['$3.49 a can, $13.50 for a pack of four', 'Pack of 4 for $13.50', 'Contains real vanilla'],
      small: ['Contains 180 mg caffeine per can', 'Results may vary.', 'Steeped in small batches here'],
    });
  });

  it('finds the other shapes of the same video, and not what was cut out of it', () => {
    let project = talk();
    const first = open(project).id;
    project = edit(project, 'duplicate_sequence', { sequenceId: first, name: 'Square', aspect: '1:1' });
    project = edit(project, 'duplicate_sequence', { sequenceId: first, name: 'Short' });
    const [square, short] = ['Square', 'Short'].map((name) => Object.values(project.sequences).find((s) => s.name === name)!);
    project = edit(edit(project, 'activate_sequence', { sequenceId: short!.id }), 'delete_ranges', { ranges: [{ start: 9, end: 40 }] });
    expect(othersLike(project, project.sequences[first]!, Object.values(project.sequences), transcripts).map((s) => s.id)).toEqual([square!.id]);
  });
});

describe('drafts for a post', () => {
  const lines = ['I nearly closed the bakery.', 'The sourdough was three pounds eighty.', 'Would you pay five pounds for sourdough?', 'One man complained about the sourdough prices.'];

  it('are put together for every place from what is said', () => {
    const posts = draftPosts({ headline: 'I nearly closed the bakery', lines, shown: [] });
    expect(posts.tiktok!.text).toMatch(/^I nearly closed the bakery\. #sourdough/);
    expect(posts.youtube!.title).toBe('I nearly closed the bakery');
    expect(posts.facebook!.text).toBe('I nearly closed the bakery. Would you pay five pounds for sourdough?');
    expect(posts.linkedin!.text.match(/nearly closed/g)).toHaveLength(1);
    expect(posts.x!.text.length).toBeLessThanOrEqual(280);
  });

  it('never end in the middle of a word', () => {
    const long = `You learn every regular by name and ${'they tell you before they tell anybody else '.repeat(8)}at home.`;
    const { youtube, instagram, x } = draftPosts({ headline: 'Night shift', lines: ['Hello.', long], shown: [] });
    for (const text of [youtube!.text, instagram!.text.split('\n\n')[1]!, x!.text]) for (const word of text.replace(/…$/, '').split(/\s+/)) expect(`Night shift. ${long}`.split(/\s+/).some((w) => w.replace(/\W/g, '') === word.replace(/\W/g, ''))).toBe(true);
    expect(youtube!.text).toMatch(/…$/);
  });

  it('list the chapters where a list makes them: under a video on YouTube, and in the show notes of a podcast', () => {
    const chapters = '0:00 Hello\n1:05 The first oven';
    const posts = draftPosts({ headline: 'Night shift', lines: ['Hello.', 'We bake from two in the morning.'], shown: [] }, { chapters });
    expect(posts.podcast).toEqual({ title: 'Night shift', text: `We bake from two in the morning.\n\n${chapters}` });
    expect(Object.keys(posts).filter((id) => posts[id]!.text.includes(chapters))).toEqual(['youtube', 'podcast']);
  });

  it('still have something when nothing is said', () => {
    expect(draftPosts({ headline: 'Look at this', lines: [], shown: [] }).instagram!.text).toBe('Look at this.');
    expect(draftPosts({ headline: 'Look at this', lines: [], shown: [] }).facebook!.text).toBe('Look at this. What would you have done?');
  });

  it('keep of an answer what has a place, a text and room for it', () => {
    const places = PLACES.filter((p) => ['x', 'youtube', 'tiktok'].includes(p.id));
    const posts = readPosts({ youtube: { title: `  ${'a'.repeat(140)}`, text: ' On bread. ' }, x: { title: 'Not asked for', text: 'b'.repeat(400) }, tiktok: { title: '', text: '   ' }, linkedin: { title: '', text: 'Not chosen' } }, places);
    expect(posts).toEqual({ youtube: { title: 'a'.repeat(100), text: 'On bread.' }, x: { title: '', text: 'b'.repeat(280) } });
    expect(readPosts({}, places)).toEqual({});
  });
});

describe('drafts for an ad made by hand', () => {
  const place = (id: string) => AD_PLACES.find((p) => p.id === id)!;
  const ad = { headline: 'Stop paying $5 for iced coffee', lines: ['Stop paying five dollars for iced coffee.', 'This can has 180 milligrams of caffeine and no sugar.', 'I keep a pack in the fridge at work.', 'Tap below and try it.'], shown: ['180 mg of caffeine', '$3.49 a can', 'Free shipping on the first pack until 31 January'] };

  it('say what the ad says, its offer included, and not its first line again', () => {
    const meta = draftAd(place('facebook'), ad)!;
    expect(meta.text).toBe('This can has 180 milligrams of caffeine and no sugar. I keep a pack in the fridge at work.\n\n$3.49 a can. Free shipping on the first pack until 31 January.');
    expect(meta.title).toBe('$3.49 a can');
    expect(draftAd(place('tiktok'), ad)!.text.length).toBeLessThanOrEqual(100);
    expect(draftAd(place('snapchat'), ad, 'Brisk')).toEqual({ title: 'Brisk', text: '$3.49 a can' });
  });

  it('need no voice, and nothing is made up for an empty one', () => {
    expect(draftAd(place('facebook'), { headline: 'Cold brew, ready', lines: [], shown: ['Steeped for 18 hours'] })).toEqual({ title: 'Steeped for 18 hours', text: 'Cold brew, ready. Steeped for 18 hours.' });
    expect(draftAd(place('tiktok'), { headline: 'Cold brew, ready', lines: [], shown: ['$3.49 a can'] })!.text).toBe('Cold brew, ready. $3.49 a can.');
    expect(draftAd(place('facebook'), { headline: 'Cold brew, ready', lines: [], shown: [] })).toEqual({ title: 'Cold brew, ready', text: 'Cold brew, ready.' });
    expect(draftAd(place('facebook'), { headline: '', lines: [], shown: [] })).toBeNull();
  });
});

it('puts the chapters under a text, and brings them up to date where they stand', () => {
  let project = talk();
  for (const [at, name] of [[0, 'Hello'], [10, 'Eleven bad months'], [20, 'The price']] as const) project = edit(project, 'add_marker', { at, name, kind: 'chapter' });
  const list = chapterList(chaptersOf(open(project)));
  const text = withChapters('A baker tells.', list);
  expect(text).toBe('A baker tells.\n\n0:00 Hello\n0:10 Eleven bad months\n0:20 The price');
  expect(chaptersIn(text)).toBe(list);
  expect(withChapters(`${text}\n\n#bakery`, '0:00 Hello\n0:07 The price')).toBe('A baker tells.\n\n0:00 Hello\n0:07 The price\n\n#bakery');
});
