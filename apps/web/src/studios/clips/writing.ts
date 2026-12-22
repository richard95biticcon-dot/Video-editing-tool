/** Writes post texts, with Claude or from the clip's own lines. */
import { create } from 'zustand';
import { ask, material } from '../../ai/claude';
import { plural } from '../../lib/format';
import { hasKey, showError, toast } from '../../state/app';
import { getProject, run, useProjectStore } from '../../state/project';
import { madeClips } from './made';
import { draftPosts, heardOn, PLACES, type Posts } from './posts';
import { about, POST_SYSTEM, postSchema } from './prompts';

/** The sequences that are being written about. */
export const useWriting = create<{ ids: string[] }>(() => ({ ids: [] }));

let turn = 0;

/** Writes the texts for these places, one clip after the other, all in one undo step. */
export async function writePosts(sequenceIds: string[], places: string[]): Promise<void> {
  const claude = hasKey('anthropic');
  const options = { actor: claude ? 'ai' as const : 'human' as const, group: `posts ${++turn}`, groupTitle: 'Write post texts' };
  const waiting = sequenceIds.filter((id) => !useWriting.getState().ids.includes(id));
  const projectId = getProject().id;
  useWriting.setState((s) => ({ ids: [...s.ids, ...waiting] }));
  let written = 0;
  try {
    for (const id of waiting) {
      const project = getProject();
      const seq = project.sequences[id];
      if (project.id !== projectId || !seq) continue;
      const moment = madeClips(project).find((m) => m.sequence.id === id || m.versions.some((v) => v.id === id))?.moment;
      const lines = heardOn(project, seq, useProjectStore.getState().transcripts);
      const headline = moment?.headline || seq.name;
      const wanted = PLACES.filter((p) => places.includes(p.id));
      let posts: Posts;
      if (!claude) {
        const { transcripts } = useProjectStore.getState();
        posts = draftPosts(headline, lines, transcripts[moment?.assetId ?? '']?.words.map((w) => w.text).join(' '), project.clip.topic);
      } else {
        const old = wanted.flatMap((p) => (seq.posts?.[p.id]?.text ? `${p.id}: ${seq.posts[p.id]!.text}` : []));
        const { posts: made } = await ask({
          purpose: 'clip-posts', system: POST_SYSTEM, schema: postSchema,
          prompt: [
            about({ name: project.assets[moment?.assetId ?? '']?.name ?? project.name, topic: project.clip.topic, brand: project.brand }),
            `On screen it says: "${headline}".`, material('the clip', lines.join('\n')),
            old.length ? `Written before, so write something different:\n${old.join('\n')}` : '', `Platforms: ${wanted.map((p) => p.id).join(', ')}.`,
          ].filter(Boolean).join('\n\n'),
        });
        posts = Object.fromEntries(made.map(({ platform, title, text }) => [platform.toLowerCase().trim(), { title, text }]));
      }
      if (useProjectStore.getState().project?.id !== projectId) return;
      const kept = wanted.flatMap((p) => (posts[p.id]?.text.trim() ? [[p.id, { title: p.title ? posts[p.id]!.title.trim().slice(0, p.title) : '', text: posts[p.id]!.text.trim().slice(0, p.most) }] as const] : []));
      if (kept.length && getProject().sequences[id]) run('set_sequence', { sequenceId: id, posts: Object.fromEntries(kept) }, options);
      written += +!!kept.length;
      useWriting.setState((s) => ({ ids: s.ids.filter((other) => other !== id) }));
    }
    if (waiting.length > 1) toast(`Post texts written for ${plural(written, 'clip')}.`, { tone: claude ? 'ai' : 'ok' });
  } catch (error) {
    showError(error);
  } finally {
    useWriting.setState((s) => ({ ids: s.ids.filter((id) => !waiting.includes(id)) }));
  }
}
