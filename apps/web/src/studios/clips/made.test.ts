import { makeAsset, makeProject, runCommand, type CommandInput, type CommandName, type Project, type Transcript } from '@cutroom/core';
import { expect, it } from 'vitest';
import { madeClips } from './made';
import { draftPosts, heardOn, PLACES, readPosts } from './posts';

const asset = makeAsset({ id: 'ast_talk', kind: 'video', name: 'Talk.mp4', status: 'ready', duration: 600, width: 1920, height: 1080, hasAudio: true, hasTranscript: true });
const soundOnly = makeAsset({ ...asset, kind: 'audio', name: 'Talk.mp3', width: 0, height: 0, hasVideo: false });
const words = Array.from({ length: 1200 }, (_, i) => ({ text: i % 8 === 7 ? `word${i}.` : `word${i}`, start: i * 0.5, end: i * 0.5 + 0.42 }));
const transcripts = { [asset.id]: { assetId: asset.id, language: 'en', provider: 'test', words } satisfies Transcript };
const edit = <N extends CommandName>(project: Project, name: N, input: CommandInput<N>): Project => runCommand(project, name, input, { transcripts }).project;
const moment = (start: number, end: number, opening: { start: number; end: number } | null = null) => ({ start, end, title: `At ${start}`, headline: 'H', hookLine: 'L', why: '', score: 50, scores: {}, warnings: [], opening });

function show(recording = asset): Project {
  let project = edit(makeProject('Show', 'clip'), 'add_assets', { assets: [recording] });
  project = edit(project, 'add_candidates', { assetId: asset.id, candidates: [moment(100, 132), moment(300, 340, { start: 320, end: 323.9 })], replace: false });
  return edit(project, 'build_clips', { candidateIds: project.clip.candidates.map((c) => c.id) });
}

it.each([['filmed', asset], ['only sound', soundOnly]])('puts copies of a clip with the clip they were made from, whatever they are called: %s', (_, recording) => {
  const project = show(recording);
  const [first, second] = project.clip.candidates;
  let next = edit(project, 'duplicate_sequence', { sequenceId: second!.sequenceId!, name: 'Para LinkedIn', aspect: '1:1' });
  // The whole talk, with every clip in it, is not a version of any of them.
  next = edit(next, 'create_sequence', { name: 'Everything' });
  next = edit(next, 'add_clip', { assetId: asset.id, at: 0, role: recording === asset ? 'main' : 'voice' });
  const made = madeClips(next);
  expect(made.map((m) => m.moment.id)).toEqual([first!.id, second!.id]);
  expect(made.map((m) => m.versions.map((v) => v.name))).toEqual([[], ['Para LinkedIn']]);
});

it('keeps the versions of a clip when its moment is trimmed afterwards', () => {
  const project = show();
  const [first] = project.clip.candidates;
  const copied = edit(project, 'duplicate_sequence', { sequenceId: first!.sequenceId!, name: 'Square', aspect: '1:1' });
  const trimmed = edit(copied, 'set_candidate', { candidateId: first!.id, start: 118 });
  expect(madeClips(trimmed)[0]!.versions.map((v) => v.name)).toEqual(['Square']);
});

it('forgets a clip whose sequence is gone', () => {
  const project = show();
  expect(madeClips(edit(project, 'delete_sequence', { sequenceId: project.clip.candidates[0]!.sequenceId! })).length).toBe(1);
});

it('reads a clip without the line its teaser repeats', () => {
  const project = show();
  const heard = heardOn(project, project.sequences[project.clip.candidates[1]!.sequenceId!]!, transcripts).join(' ');
  expect(heard.match(/word641\b/g)).toHaveLength(1);
  expect(heard.indexOf('word600')).toBeLessThan(heard.indexOf('word641'));
});

it('drafts a post for every place from what is said', () => {
  const posts = draftPosts('I nearly closed the bakery', ['I nearly closed the bakery.', 'The sourdough was three pounds eighty.', 'Would you pay five pounds for sourdough?', 'One man complained about the sourdough prices.']);
  expect(posts.tiktok!.text).toMatch(/^I nearly closed the bakery\. #sourdough/);
  expect(posts.youtube!.title).toBe('I nearly closed the bakery');
  expect(posts.facebook!.text).toBe('I nearly closed the bakery. Would you pay five pounds for sourdough?');
  expect(posts.linkedin!.text.match(/nearly closed/g)).toHaveLength(1);
  expect(posts.x!.text.length).toBeLessThanOrEqual(280);
});

it('keeps of an answer what has a place, a text and room for it', () => {
  const places = PLACES.filter((p) => ['x', 'youtube', 'tiktok'].includes(p.id));
  const posts = readPosts({ youtube: { title: `  ${'a'.repeat(140)}`, text: ' On bread. ' }, x: { title: 'Not asked for', text: 'b'.repeat(400) }, tiktok: { title: '', text: '   ' }, linkedin: { title: '', text: 'Not chosen' } }, places);
  expect(posts).toEqual({ youtube: { title: 'a'.repeat(100), text: 'On bread.' }, x: { title: '', text: 'b'.repeat(280) } });
  expect(readPosts({}, places)).toEqual({});
});

it('still has something to post when nothing is said', () => {
  expect(draftPosts('Look at this', []).instagram!.text).toBe('Look at this.');
  expect(draftPosts('Look at this', []).facebook!.text).toBe('Look at this. What would you have done?');
});
