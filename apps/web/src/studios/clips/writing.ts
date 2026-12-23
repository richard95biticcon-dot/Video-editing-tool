/** Writes post texts, with Claude or from the clip's own lines. */
import type { Sequence } from '@cutroom/core';
import { create } from 'zustand';
import { ask, askCost, material } from '../../ai/claude';
import type { PostPlace } from '../../kit';
import { money, plural } from '../../lib/format';
import { hasKey, showError, toast } from '../../state/app';
import { getProject, run, useProjectStore } from '../../state/project';
import { madeClips } from './made';
import { draftPosts, heardOn, PLACES, readPosts, type Posts } from './posts';
import { about, POST_SYSTEM, postSchema } from './prompts';

/** The sequences that are being written about. */
export const useWriting = create<{ ids: string[] }>(() => ({ ids: [] }));

const placesOf = (ids: readonly string[]): PostPlace[] => PLACES.filter((p) => ids.includes(p.id));

/** What a clip is about: the recording it is from, its headline and what is heard on it. */
function subject(seq: Sequence) {
  const project = getProject();
  const moment = madeClips(project).find((m) => m.sequence.id === seq.id || m.versions.some((v) => v.id === seq.id))?.moment;
  return { recording: moment?.assetId ?? '', headline: moment?.headline || seq.name, lines: heardOn(project, seq, useProjectStore.getState().transcripts) };
}

function promptFor(seq: Sequence, places: readonly PostPlace[]): string {
  const { assets, name, clip, brand } = getProject();
  const { recording, headline, lines } = subject(seq);
  const old = places.flatMap((p) => (seq.posts?.[p.id]?.text ? `${p.id}: ${seq.posts[p.id]!.text}` : []));
  return [
    about({ name: assets[recording]?.name ?? name, topic: clip.topic, brand }),
    `On screen it says: "${headline}".`, material('the clip', lines.join('\n')),
    old.length ? `Written before, so write something different:\n${old.join('\n')}` : '', `Platforms: ${places.map((p) => p.id).join(', ')}.`,
  ].filter(Boolean).join('\n\n');
}

/** What Claude costs for the texts of these clips, roughly, in dollars. */
export function postsPrice(sequenceIds: readonly string[], placeIds: readonly string[]): number {
  const places = placesOf(placeIds);
  const { sequences } = getProject();
  return askCost({ system: POST_SYSTEM, prompts: sequenceIds.flatMap((id) => (sequences[id] ? promptFor(sequences[id], places) : [])), answer: places.length * 400 });
}

async function byClaude(seq: Sequence, places: readonly PostPlace[]): Promise<Posts> {
  const { posts } = await ask({ purpose: 'clip-posts', system: POST_SYSTEM, prompt: promptFor(seq, places), schema: postSchema(places.map((p) => p.id)) });
  return Object.fromEntries(posts.map(({ platform, title, text }) => [platform, { title, text }]));
}

function fromLines(seq: Sequence): Posts {
  const { recording, headline, lines } = subject(seq);
  return draftPosts(headline, lines, useProjectStore.getState().transcripts[recording]?.words.map((w) => w.text).join(' '), getProject().clip.topic);
}

let turn = 0;

/** Writes the texts for these places, one clip after the other, all in one undo step. */
export async function writePosts(sequenceIds: readonly string[], placeIds: readonly string[]): Promise<void> {
  const claude = hasKey('anthropic');
  const places = placesOf(placeIds);
  const options = { actor: claude ? 'ai' as const : 'human' as const, group: `posts ${++turn}`, groupTitle: 'Write post texts' };
  const waiting = sequenceIds.filter((id) => !useWriting.getState().ids.includes(id));
  const projectId = getProject().id;
  useWriting.setState((s) => ({ ids: [...s.ids, ...waiting] }));
  const empty: string[] = [];
  try {
    for (const id of waiting) {
      const seq = getProject().sequences[id];
      if (!seq) continue;
      const posts = readPosts(claude ? await byClaude(seq, places) : fromLines(seq), places);
      if (useProjectStore.getState().project?.id !== projectId) return;
      if (!Object.keys(posts).length) empty.push(id);
      else if (getProject().sequences[id]) run('set_sequence', { sequenceId: id, posts }, options);
      useWriting.setState((s) => ({ ids: s.ids.filter((other) => other !== id) }));
    }
    const written = waiting.length - empty.length;
    if (empty.length) {
      toast(written ? `Post texts written for ${written} of ${plural(waiting.length, 'clip')}.` : 'No post text came back.', {
        tone: 'error', detail: `${written ? 'For the others no text came back. ' : ''}What was written before stays.`,
        action: { label: `Try again, about ${money(postsPrice(empty, placeIds))}`, run: () => void writePosts(empty, placeIds) },
      });
    } else if (written > 1) toast(`Post texts written for ${plural(written, 'clip')}.`, { tone: claude ? 'ai' : 'ok' });
  } catch (error) {
    showError(error);
  } finally {
    useWriting.setState((s) => ({ ids: s.ids.filter((id) => !waiting.includes(id)) }));
  }
}
