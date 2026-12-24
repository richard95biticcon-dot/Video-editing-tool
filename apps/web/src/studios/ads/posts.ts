/** Writes the texts beside the ads and hands them on from one ad to the others. */
import { fieldKey, isSilent, readRow, sentences, timelineWords, unstarred } from '@cutroom/core';
import { plural } from '../../lib/format';
import { toast } from '../../state/app';
import { getProject, run, runTogether, useProjectStore } from '../../state/project';
import type { Facts } from './craft/facts';
import { batchesOf, draftsFor, factsForTable, filledIn, keepOpen, nextDraft, placesFor, sharedWith, type Batch, type Post } from './craft/post';
import { angleOf, bestWriter, doing, factsFor, goTo, oneStep, type By } from './state';
import { askForPosts, postsCost, type PostWish } from './writer/post';

const knownFor = ({ scriptId }: Batch): Facts => {
  const { ad } = getProject();
  return factsFor(ad, angleOf(ad, ad.scripts.find((s) => s.id === scriptId)?.angleId ?? null));
};

function fromFacts(batch: Batch): Record<string, Post> {
  const { ad, brand } = getProject();
  const { columns, hooks, ads } = batch;
  const facts = columns.length ? factsForTable(knownFor(batch), columns) : knownFor(batch);
  return Object.fromEntries(placesFor(ad.platforms).flatMap((place) => {
    const draft = nextDraft(draftsFor(place, facts, { hooks, brand: brand.name, platforms: ad.platforms }), ads[0]!.posts?.[place.id], (post) => filledIn(post, ads[0]!));
    return draft ? [[place.id, draft]] : [];
  }));
}

/** What the ads say after their first line: the script, or what is heard when that is gone. */
function saidIn({ scriptId, ads }: Batch): string {
  const project = getProject();
  const script = project.ad.scripts.find((s) => s.id === scriptId);
  if (script) return script.beats.slice(1).map((b) => b.vo.trim() || (isSilent(script) ? unstarred(b.overlay).trim() : '')).filter(Boolean).join('\n');
  return sentences(timelineWords(project, ads[0]!, useProjectStore.getState().transcripts)).map((s) => s.text).join(' ');
}

function wishFor(batch: Batch): PostWish {
  const project = getProject();
  const row = readRow(batch.ads.find((s) => s.row)?.row ?? {});
  return {
    project, places: placesFor(project.ad.platforms), hooks: batch.hooks, said: saidIn(batch), before: batch.ads[0]!.posts ?? {},
    fields: batch.columns.map((name) => ({ name, value: row.get(fieldKey(name)) || 'not known yet' })),
  };
}

/** What Claude costs for the texts of these ads, roughly, in dollars. */
export const postsPrice = (sequenceIds: readonly string[]): number => postsCost(batchesOf(getProject(), sequenceIds).map(wishFor));

async function byClaude(batch: Batch, signal: AbortSignal): Promise<Record<string, Post>> {
  const posts = await askForPosts(wishFor(batch), signal);
  return Object.fromEntries(Object.entries(posts).map(([place, post]) => [place, keepOpen(post, knownFor(batch), batch.columns)]));
}

/** Writes the texts for these ads, for every place they run, in one undo step. */
export async function writePosts(sequenceIds: readonly string[], by: By = bestWriter()): Promise<void> {
  const step = oneStep('Write post texts', by);
  const batches = batchesOf(getProject(), sequenceIds);
  let written = 0;
  const keep = ({ ads }: Batch, posts: Record<string, Post>) => {
    if (!Object.keys(posts).length) return;
    for (const { id } of ads) {
      const seq = getProject().sequences[id];
      if (seq && run('set_sequence', { sequenceId: id, posts: Object.fromEntries(Object.entries(posts).map(([place, post]) => [place, filledIn(post, seq)])) }, step)) written++;
    }
  };
  if (by === 'library') for (const batch of batches) keep(batch, fromFacts(batch));
  else if (!await doing('posts', 'Claude is writing post texts', async ({ signal }) => { for (const batch of batches) keep(batch, await byClaude(batch, signal)); })) return;
  if (!written) toast('There is too little to write from.', { tone: 'error', detail: 'Say what the product does for people, or what it costs, in the first step.', action: { label: 'Open the product', run: () => goTo('product') } });
  else if (sequenceIds.length > 1) toast(`Post texts written for ${plural(written, 'ad')}.`, { tone: by === 'claude' ? 'ai' : 'ok' });
}

/** Gives the other ads of the same script the texts of this one. */
export function sharePosts(sequenceId: string): void {
  const others = sharedWith(getProject(), getProject().sequences[sequenceId]!);
  if (runTogether('Use the same post texts', (how) => { for (const edit of others) run('set_sequence', edit, how); })) toast(`${plural(others.length, 'ad')} got the same text.`, { tone: 'ok' });
}
