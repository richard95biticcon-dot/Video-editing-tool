/** Makes finished clips again from their moments, each in its place, and says before what of somebody's work that would cost. */
import { z } from 'zod';
import { momentMark, recordingIn } from '../clipWork';
import { headlineOf } from '../headlines';
import { exactFps } from '../time';
import { allClips, sequenceDuration } from '../timeline';
import type { Clip, ClipCandidate, ClipWork, Project, Sequence, Track } from '../types';
import { clone } from '../util';
import { buildCommands } from './build';
import { lacks, usualLook } from './clipLook';
import { command, invoke } from './define';
import { addEnding, endingsOf } from './headline';
import { named } from './pile';
import { dropScenes, within } from './scenes';

const buildClips = named(buildCommands, 'build_clips');

/** The moment that a clip was made from, as long as no newer clip has taken its place. */
export const momentOf = ({ clip }: Pick<Project, 'clip'>, sequenceId: string): ClipCandidate | undefined => clip.candidates.find((c) => c.sequenceId === sequenceId);

/** Whether the start, the end or the opening of a moment is another one by now than in its clip. Null when nobody knows. */
export function movedSince({ sequences }: Pick<Project, 'sequences'>, moment: ClipCandidate): boolean | null {
  const from = sequences[moment.sequenceId ?? '']?.built?.clip;
  return from ? from.moment !== momentMark(moment) : null;
}

const ADDED = {
  picture: ['picture or video', 'pictures or videos'], title: ['title', 'titles'], graphic: ['shape or graphic', 'shapes or graphics'],
  music: ['piece of music', 'pieces of music'], voice: ['voice recording', 'voice recordings'], sound: ['sound effect', 'sound effects'],
} as const;
const sortOf = (clip: Clip, { kind, role }: Track): keyof typeof ADDED =>
  (kind === 'audio' ? (role === 'music' || role === 'voice' ? role : 'sound') : clip.text ? 'title' : clip.assetId || clip.sequenceId ? 'picture' : 'graphic');

/** What lies on a clip that the app never puts there by itself, such as music, counted by kind and with the first names. */
function addedTo({ clip: { recipe } }: Project, seq: Sequence, { assetId }: ClipCandidate): string[] {
  const own = new Set([headlineOf(seq), ...endingsOf(seq), ...recordingIn(seq, assetId)]);
  // A recording that is only sound has a background and a wave.
  const onlySound = seq.tracks.some((t) => t.role === 'voice' && t.clips.some((c) => c.assetId === assetId));
  const made = (clip: Clip, track: Track) => own.has(clip) || clip.caption || clip.shape?.shape === 'progress' || (onlySound && (clip.card?.template === 'wave' || (track.role === 'main' && (!clip.assetId || clip.assetId === recipe.backdropAssetId))));
  const found = allClips(seq).flatMap(({ clip, track }) => (made(clip, track) ? [] : [{ sort: sortOf(clip, track), name: (clip.text?.text ?? clip.name).replace(/\*/g, '').replace(/\s+/g, ' ').trim() }]));
  const markers = seq.markers.filter((m) => !m.feedback).length;
  return [
    ...(Object.keys(ADDED) as (keyof typeof ADDED)[]).flatMap((sort) => {
      const [these, [one, many]] = [found.filter((f) => f.sort === sort), ADDED[sort]];
      const names = [...new Set(these.map((f) => f.name))];
      return these.length ? [`${these.length} ${these.length === 1 ? one : many} (${names.slice(0, 2).map((n) => `"${n.length > 40 ? `${n.slice(0, 39)}…` : n}"`).join(', ')}${names.length > 2 ? ' and others' : ''})`] : [];
    }),
    ...(markers ? [`${markers} ${markers === 1 ? 'marker' : 'markers'}`] : []),
  ];
}

const CHANGED: Record<Exclude<ClipWork, 'headline' | 'captions'>, string> = {
  cuts: 'Cuts that were made on its timeline', framing: 'How its picture was framed', colour: 'Its colours, effects and transitions', sound: 'Its volumes and other settings of the sound', words: 'Words that were picked out, moved or taken off in its captions',
};

export interface Losses {
  /** Whether the app has noted what was changed. On clips from before that, `lost` only holds what can be seen to have been added. */
  known: boolean;
  /** One line for each thing. */
  lost: string[];
}

/** What of somebody's work is gone when a clip is made again. Its name, headline, ending and post texts, its cover and the notes on it stay. */
export function lossesOf(project: Project, seq: Sequence, moment: ClipCandidate): Losses {
  const { recipe } = project.clip;
  const work = seq.built?.clip?.work ?? [];
  const now = lacks(project, seq, usualLook(project));
  const captions = seq.tracks.find((t) => t.role === 'captions' && t.captionStyle && t.clips.length);
  const looks = [
    work.includes('headline') && (headlineOf(seq) ? now.title && 'The look of its headline' : recipe.headline && moment.headline.trim() && 'That its headline was taken off'),
    work.includes('captions') && (captions ? (now.track || captions.captionStyle!.speakerColors) && 'The look of its captions' : recipe.captions && 'That its captions were taken off'),
  ].filter((line) => typeof line === 'string' && line !== '') as string[];
  const changed = (Object.keys(CHANGED) as (keyof typeof CHANGED)[]).filter((kind) => work.includes(kind) && (kind !== 'words' || captions)).map((kind) => CHANGED[kind]);
  return { known: Boolean(seq.built?.clip), lost: [...changed, ...looks, ...addedTo(project, seq, moment)] };
}

export const renewClipCommands = [
  command({
    name: 'renew_clips', title: 'Make clips again', group: 'clips',
    description: 'Makes finished clips again from their moments and the recipe as these are now, each in its place: after the start, end or opening of a moment was moved, or another framing, pace or way of cutting pauses was chosen. They keep their name, their headline, the words at their end, the texts for the post, their cover and the notes on them. Leaves out clips that somebody has worked on, unless "anyway" is set, and says what would be lost. Not needed for corrected words and headlines, which finished clips get at once, or for another look of captions and headline (hand_on_look). build_clips makes a second clip beside the first one instead.',
    input: z.object({
      sequenceIds: z.array(z.string()).min(1).max(40),
      anyway: z.boolean().default(false).describe('Also clips that somebody has worked on. What the answer lists as lost is gone then, so ask the person first.'),
    }),
    run(ctx, input) {
      const { project } = ctx;
      const { activeSequenceId } = project;
      const renewed: { sequenceId: string; name: string; seconds: number }[] = [];
      const left: { sequenceId: string; name: string; reason: string; lost?: string[] }[] = [];
      for (const id of new Set(input.sequenceIds)) {
        const old = ctx.sequence(id);
        const moment = momentOf(project, id);
        const shut = old.tracks.find((t) => !ctx.canEdit(t) && (t.role === 'main' || t.clips.length));
        const { known, lost } = moment ? lossesOf(project, old, moment) : { known: false, lost: [] };
        const reason = !moment ? 'It was not made from a moment, or a newer clip of that moment has taken its place.'
          : shut ? `Its track "${shut.name}" is ${shut.locked ? 'locked' : 'protected from AI edits'}.`
          : input.anyway ? null
          : !known ? 'It was made before the app noted who works on a clip, so there may be work in it.'
          : lost.length ? 'Somebody has worked on it, and that would be lost.' : null;
        if (!moment || reason) {
          left.push({ sequenceId: id, name: old.name, reason: reason!, ...(lost.length ? { lost } : {}) });
          continue;
        }
        const nested = allClips(old).map(({ clip }) => clip.sequenceId);
        const { name, createdAt, madeFrom, placement, runsAs, posts, verdicts, cover } = clone(old);
        const notes = clone(old.markers.filter((m) => m.feedback));
        const [headline, ending] = [headlineOf(old)?.text?.text, endingsOf(old).at(-1)?.text?.text];
        // The words on the clip count, also when they were changed on its timeline.
        if (known && headline) moment.headline = headline;
        const made = invoke(ctx, buildClips, { candidateIds: [moment.id] }).sequences[0]!.sequenceId;
        const next = project.sequences[made]!;
        delete project.sequences[made];
        project.sequences[id] = {
          ...next, id, name, createdAt, markers: notes, ...(madeFrom ? { madeFrom } : {}), ...(placement ? { placement } : {}), ...(runsAs ? { runsAs } : {}), ...(posts ? { posts } : {}), ...(verdicts ? { verdicts } : {}), ...(cover ? { cover } : {}),
        };
        moment.sequenceId = id;
        ctx.copied.add(id);
        const seq = project.sequences[id]!;
        if (ending) within(ctx, id, () => addEnding(ctx, ending));
        dropScenes(ctx, nested);
        renewed.push({ sequenceId: id, name, seconds: Math.round((sequenceDuration(seq) / exactFps(seq.fps)) * 100) / 100 });
      }
      project.activeSequenceId = activeSequenceId;
      return { renewed, left };
    },
  }),
];
