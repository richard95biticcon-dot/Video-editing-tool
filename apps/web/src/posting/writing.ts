/** Writes the texts beside videos, with Claude or from what a video says and shows itself. */
import { chapterList, chaptersOf, exactFps, runsAsAd, sequenceDuration, type Sequence } from '@cutroom/core';
import { create } from 'zustand';
import { ask, askCost, material } from '../ai/claude';
import { lessonsNow } from '../brandkit/lessons';
import type { PostPlace } from '../kit';
import { clock, money, plural } from '../lib/format';
import { hasKey, showError, toast } from '../state/app';
import { getProject, run, runTogether, useProjectStore } from '../state/project';
import { draftsFor } from '../studios/ads/craft/post';
import { factsFor } from '../studios/ads/state';
import { askForPosts, postsCost, type PostWish } from '../studios/ads/writer/post';
import { about, POST_SYSTEM, postSchema } from '../studios/clips/prompts';
import { chaptersIn, draftAd, draftPosts, LISTS_CHAPTERS, readPosts, withChapters, type Posts } from './drafts';
import { placesFor } from './store';
import { subjectOf, type Subject } from './subject';

/** The timelines that are being written about. */
export const useWriting = create<{ ids: string[] }>(() => ({ ids: [] }));

const wordsKnown = () => useProjectStore.getState().transcripts;
const subjectNow = (seq: Sequence): Subject => subjectOf(getProject(), seq, wordsKnown(), lessonsNow());
const secondsOf = (seq: Sequence): number => sequenceDuration(seq) / exactFps(seq.fps);
/** Longer than this it is no clip but a whole episode, a talk or a lesson. */
const LONG = 180;

/** The chapters as they are listed under a video, when it has any. */
export const chaptersFor = (seq: Sequence): string => chapterList(chaptersOf(seq));

// ---------------------------------------------------------------------------------------------------------------------
// Normal posts

function promptFor(seq: Sequence, places: readonly PostPlace[]): string {
  const { assets, name, clip, brand } = getProject();
  const { recording, headline, lines, shown } = subjectNow(seq);
  const old = places.flatMap((p) => (seq.posts?.[p.id]?.text ? `${p.id}: ${seq.posts[p.id]!.text}` : []));
  const [seconds, chapters] = [secondsOf(seq), chaptersFor(seq)];
  return [
    about({ name: (recording && assets[recording]?.name) || (seconds > LONG ? seq.name : name), topic: clip.topic, brand }),
    seconds > LONG ? `This is not a clip but the whole video, ${clock(seconds)} long. Say what somebody gets who watches all of it. The texts for YouTube and for a podcast may be three to five sentences.${chapters ? ' A list of its chapters is put under it by itself.' : ''}` : '',
    headline ? `What it promises on screen: "${headline}".` : '', material('what is said in the video', lines.join('\n')), shown.length ? material('other words in the picture', shown.join('\n')) : '',
    old.length ? `Written before, so write something different:\n${old.join('\n')}` : '', `Platforms: ${places.map((p) => p.id).join(', ')}.`,
  ].filter(Boolean).join('\n\n');
}

async function postByClaude(seq: Sequence, places: readonly PostPlace[]): Promise<Posts> {
  const { posts } = await ask({ purpose: 'clip-posts', system: POST_SYSTEM, prompt: promptFor(seq, places), schema: postSchema(places.map((p) => p.id)) });
  const chapters = chaptersFor(seq);
  return Object.fromEntries(posts.map(({ platform, title, text }) => [platform, { title, text: LISTS_CHAPTERS.includes(platform) && chapters ? withChapters(text, chapters) : text }]));
}

function postFromItself(seq: Sequence): Posts {
  const subject = subjectNow(seq);
  const recording = subject.recording ? wordsKnown()[subject.recording]?.words.map((w) => w.text).join(' ') : undefined;
  return draftPosts(subject, { recording, topic: getProject().clip.topic, chapters: chaptersFor(seq) });
}

// ---------------------------------------------------------------------------------------------------------------------
// Ads that were put together by hand. Those from the Ads studio are written there, see studios/ads/posts.ts.

function wishFor(seq: Sequence): PostWish {
  const { headline, lines, shown, small } = subjectNow(seq);
  const said = [...lines.slice(1), ...(shown.length ? [`In the picture it also says: ${shown.join(' / ')}`] : []), ...(small.length ? [`The small print in the picture: ${small.join(' / ')}`] : [])];
  return { project: getProject(), places: placesFor(seq), hooks: [lines[0] ?? headline], said: said.join('\n'), fields: [], before: seq.posts ?? {} };
}

/** The facts about the product where there are any, or else what the ad itself says. */
function adFromItself(seq: Sequence, places: readonly PostPlace[]): Posts {
  const { ad, brand } = getProject();
  const subject = subjectNow(seq);
  const facts = factsFor(ad);
  return Object.fromEntries(places.flatMap((place) => {
    const known = facts.benefits.length || facts.offer ? draftsFor(place, facts, { hooks: subject.lines.slice(0, 1), brand: brand.name, platforms: ad.platforms }) : [];
    const own = draftAd(place, subject, brand.name);
    // What stands in this very ad comes first: it may be about one product or one offer of several.
    const drafts = [...(own ? [own] : []), ...known];
    const now = seq.posts?.[place.id];
    const next = drafts[(drafts.findIndex((d) => d.text === now?.text && d.title === now.title) + 1) % (drafts.length || 1)];
    return next ? [[place.id, next]] : [];
  }));
}

// ---------------------------------------------------------------------------------------------------------------------

/** What Claude costs for the texts of these videos, roughly, in dollars. */
export function postsPrice(sequenceIds: readonly string[]): number {
  const project = getProject();
  const seqs = sequenceIds.flatMap((id) => project.sequences[id] ?? []).filter((s) => placesFor(s).length);
  const ads = seqs.filter((s) => runsAsAd(project, s));
  const posts = seqs.filter((s) => !ads.includes(s));
  return (ads.length ? postsCost(ads.map(wishFor)) : 0)
    + (posts.length ? askCost({ system: POST_SYSTEM, prompts: posts.map((s) => promptFor(s, placesFor(s))), answer: placesFor(posts[0]!).length * 400 }) : 0);
}

async function textsFor(seq: Sequence, claude: boolean, signal: AbortSignal): Promise<Posts> {
  const places = placesFor(seq);
  if (runsAsAd(getProject(), seq)) return claude ? askForPosts(wishFor(seq), signal) : adFromItself(seq, places);
  return readPosts(claude ? await postByClaude(seq, places) : postFromItself(seq), places);
}

let turn = 0;

/** Writes the texts for the places each of them is posted to, one video after the other, all in one undo step. */
export async function writePosts(sequenceIds: readonly string[]): Promise<void> {
  const claude = hasKey('anthropic');
  const options = { actor: claude ? 'ai' as const : 'human' as const, group: `posts ${++turn}`, groupTitle: 'Write post texts' };
  const waiting = sequenceIds.filter((id) => !useWriting.getState().ids.includes(id));
  const projectId = getProject().id;
  const { signal } = new AbortController();
  useWriting.setState((s) => ({ ids: [...s.ids, ...waiting] }));
  const empty: string[] = [];
  try {
    for (const id of waiting) {
      const seq = getProject().sequences[id];
      if (!seq) continue;
      const posts = await textsFor(seq, claude, signal);
      if (useProjectStore.getState().project?.id !== projectId) return;
      if (!Object.keys(posts).length) empty.push(id);
      else if (getProject().sequences[id]) run('set_sequence', { sequenceId: id, posts }, options);
      useWriting.setState((s) => ({ ids: s.ids.filter((other) => other !== id) }));
    }
    const written = waiting.length - empty.length;
    if (empty.length && !claude) {
      toast(written ? `Texts drafted for ${written} of ${plural(waiting.length, 'video')}.` : 'There is nothing to write from.', { tone: 'error', detail: 'Nobody speaks in it as far as the app knows, and no words are in the picture. Get the words under Script, or write the text yourself.' });
    } else if (empty.length) {
      toast(written ? `Post texts written for ${written} of ${plural(waiting.length, 'video')}.` : 'No post text came back.', {
        tone: 'error', detail: `${written ? 'For the others no text came back. ' : ''}What was written before stays.`,
        action: { label: `Try again, about ${money(postsPrice(empty))}`, run: () => void writePosts(empty) },
      });
    } else if (written > 1) toast(`Post texts written for ${plural(written, 'video')}.`, { tone: claude ? 'ai' : 'ok' });
  } catch (error) {
    showError(error);
  } finally {
    useWriting.setState((s) => ({ ids: s.ids.filter((id) => !waiting.includes(id)) }));
  }
}

/** Where a list of chapters is missing in a text that should have it, or is from before the last edit. */
export function chaptersToAdd(seq: Sequence, { id }: PostPlace): string | null {
  const list = LISTS_CHAPTERS.includes(id) ? chaptersFor(seq) : '';
  return list && chaptersIn(seq.posts?.[id]?.text ?? '') !== list ? list : null;
}

export function addChapters(seq: Sequence, { id }: PostPlace, list: string): void {
  const { title = '', text = '' } = seq.posts?.[id] ?? {};
  run('set_sequence', { sequenceId: seq.id, posts: { [id]: { title, text: withChapters(text, list) } } });
}

/** Gives other videos the texts of this one. */
export function copyPosts(from: Sequence, to: readonly Sequence[]): void {
  const { posts = {} } = from;
  if (runTogether('Use the same post texts', (how) => { for (const { id } of to) run('set_sequence', { sequenceId: id, posts }, how); })) toast(`${plural(to.length, 'video')} got the same texts.`, { tone: 'ok' });
}
