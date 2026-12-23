/** Tools that put things side by side, the open sequence and an earlier version of the project or another sequence, and takes of one shot; and the list of who did what. */
import { LOG_LIMIT, clipsShowing, compareTimelines, exactFps, findClip, isPictured, whoDid, type Asset, type Clip, type Compared, type Difference, type Moment, type Project, type Sequence } from '@cutroom/core';
import { assetSheet } from '@cutroom/engine';
import { z } from 'zod';
import { carriedIn, lengthsOf, timelineIn } from '../../compare/sides';
import { api, ApiFailure, mediaUrl } from '../../lib/api';
import { plural } from '../../lib/format';
import { dayAndTime } from '../../shelf/versions';
import { stepsSoFar } from '../../shell/who';
import { useApp } from '../../state/app';
import { getProject, getSequence, useProjectStore } from '../../state/project';
import { openTakes } from '../../takes/store';
import { factsOf, firstOf, LEAST, MOST, partsIn, wholeOf, type Part } from '../../takes/which';
import { material } from '../claude';
import { id, short, tool } from './tool';

/** Changes that are listed at once. */
const PAGE = 100;

interface Earlier {
  id: string;
  seq: Sequence;
  /** All of the project it is in, for what stands on its scenes. */
  from: Project;
  /** For the first line of the answer. */
  called: string;
  /** The name of another sequence, which was not an earlier state of this one. */
  other?: string;
}

async function earlierOf(given: string | undefined): Promise<Earlier> {
  const project = getProject();
  const now = getSequence();
  if (given === now.id) throw new ApiFailure('invalid', 'That is the open sequence itself.', 'Give the id of an earlier version from get_versions, or of another sequence.', 422);
  const other = given && project.sequences[given];
  if (other) return { id: other.id, seq: other, from: project, called: `sequence ${other.id} "${short(other.name)}"`, other: short(other.name) };
  const versions = await api.backups(project.id);
  const version = given ? versions.find((v) => v.id === given) : versions.find((v) => v.name) ?? versions[0];
  if (!version) {
    if (given) throw new ApiFailure('not_found', `There is no earlier version and no sequence "${given}".`, 'get_versions lists the versions, get_timeline the sequences.', 404);
    throw new ApiFailure('not_found', 'There is no earlier version yet.', 'One is kept every few minutes while somebody works, or by save_version. Another sequence can be compared by its id.', 404);
  }
  const { project: then } = await api.version(project.id, version.id);
  const seq = then.sequences[timelineIn(then, project, now)]!;
  const from = seq.id === now.id ? '' : ` This sequence was not in it yet, so this is about "${short(seq.name)}" of that time.`;
  return { id: version.id, seq, from: then, called: `version ${version.id} of ${dayAndTime(version.savedAt)}${version.name ? `, "${short(version.name)}"` : ''}.${from}` };
}

const compared = ({ seq, from }: Earlier): Compared => compareTimelines(seq, getSequence(), getProject(), from);

function line({ id, kind, what, how, then, now, along, back }: Difference, fps: number): string {
  const seconds = (frame: number) => (frame / fps).toFixed(1);
  const stretch = ({ at, duration }: Moment) => (duration ? `${seconds(at)} to ${seconds(at + duration)} s` : `not there, its place is ${seconds(at)} s`);
  return [
    `${id}: ${what} ${how}.`,
    kind !== 'frame' && kind !== 'track' && `Now ${stretch(now)}, then ${stretch(then)}.`,
    along.length > 0 && `With it: ${along.slice(0, 6).join(', ')}${along.length > 6 ? ` and ${along.length - 6} more` : ''}.`,
    typeof back === 'string' && `Cannot be taken back alone. ${back}`,
  ].filter(Boolean).join(' ');
}

const WITH = 'The id of an earlier version from get_versions, or of another sequence.';

// ---------------------------------------------------------------------------------------------------------------------
// Takes of a shot

/** What the copilot sees of a video, as parts of its length. */
const MOMENTS = [0.1, 0.37, 0.63, 0.9];
/** The longer side of such a picture. */
const SHEET = 1500;

function fileFor(id: string): Asset {
  const asset = getProject().assets[id];
  if (!asset) throw new ApiFailure('not_found', `There is no media "${id}".`, 'get_library lists it.', 404);
  if (!isPictured(asset)) throw new ApiFailure('invalid', `"${short(asset.name)}" is neither a picture nor a video.`, 'Takes are compared by what they show.', 422);
  if (asset.status !== 'ready') throw new ApiFailure('invalid', `"${short(asset.name)}" is not ready.`, 'Leave it out, or wait until it is.', 409);
  return asset;
}

/** What was named, or the takes that are known of the only one that was. */
function takesFor(clip: Clip | undefined, assetIds: readonly string[]): Asset[] {
  const named = [...new Set([...(clip?.assetId ? [clip.assetId] : []), ...assetIds])].map(fileFor);
  const takes = named.length === 1 ? firstOf(getProject().assets, named[0]!, clip) : named;
  if (takes.length < LEAST) throw new ApiFailure('not_found', named.length ? 'No other take of this shot was found.' : 'There is nothing to compare.', 'Give the ids of two to four files from get_library.', 404);
  if (takes.length > MOST) throw new ApiFailure('invalid', `${MOST} takes at once are the most.`, 'Compare the best of them with the others afterwards.', 422);
  return takes;
}

/** Moments of one take in one picture. A video that this browser cannot read has none. */
async function sheetOf(asset: Asset, part: Part | undefined, signal: AbortSignal): Promise<Blob | null> {
  const times = part ? MOMENTS.map((share) => part.from + part.length * share) : [0];
  const shape = asset.width / asset.height || 1;
  const columns = shape < 1 ? times.length : Math.ceil(times.length / 2);
  const cellWidth = Math.round(Math.min(1000, SHEET / columns, (SHEET / Math.ceil(times.length / columns)) * shape));
  return assetSheet({ asset, mediaUrl, times, columns, cellWidth, signal }).catch((error: unknown) => {
    if (signal.aborted) throw error;
    return null;
  });
}

function takeLine(take: Asset, i: number): string {
  const seq = getSequence();
  const model = useApp.getState().models?.find((m) => m.id === take.ai?.model)?.name;
  const shown = clipsShowing(seq, new Set([take.id])).map((clip) => `${(clip.start / exactFps(seq.fps)).toFixed(1)} s (${clip.id})`);
  return [
    `${i + 1}. ${take.id} "${short(take.name, 80)}": ${[take.kind === 'image' ? 'picture' : 'video', factsOf(take, model), take.hasAudio && 'has sound', take.favorite && 'a favourite'].filter(Boolean).join(', ')}.`,
    shown.length > 0 && `On the open sequence at ${shown.slice(0, 8).join(', ')}.`,
    take.ai?.prompt && `Made from the words "${short(take.ai.prompt, 400)}".`,
  ].filter(Boolean).join(' ');
}

export const comparingTools = [
  tool({
    name: 'compare_versions',
    description:
      'Compares the open sequence with an earlier version of the project, or with another sequence: which clips are new, gone, moved, trimmed or look and sound different, and which words changed, each with an id, its time now and its time then. What only moved because something before it changed is counted and not listed. Use it when the person asks what changed, what is different between two versions, what somebody did to it in another program, or wants something back as it was.',
    input: z.object({
      with: id.optional().describe(`${WITH} Left out: the newest version with a name, or else the newest.`),
      skip: z.number().int().min(0).default(0).describe('How many changes to leave out at the top, to go on with a long list.'),
    }),
    title: ({ with: given }) => (given && getProject().sequences[given] ? `Comparing with "${short(getProject().sequences[given]!.name, 36)}"` : 'Comparing with an earlier version'),
    async run({ with: given, skip }) {
      const earlier = await earlierOf(given);
      const { comparison: found, returned } = compared(earlier);
      const all = found.differences;
      const shown = all.slice(skip, skip + PAGE);
      const left = all.length - skip - shown.length;
      return [
        `The open sequence compared with ${earlier.called}`,
        `${all.length ? plural(all.length, 'change') : 'Nothing is different'}. ${lengthsOf(found, earlier.other)} ${carriedIn(found)}`.trim(),
        returned && 'One of the two came from another program. What its file cannot hold of the other one is not listed, because nobody changed it.',
        shown.length > 0 && material('changes', shown.map((d) => line(d, exactFps(getSequence().fps))).join('\n')),
        left > 0 && `${plural(left, 'more change')}: call again with skip: ${skip + shown.length}.`,
        all.some((d) => typeof d.back !== 'string') && 'take_back_changes makes single ones undone. The person can look at both pictures side by side under "What changed" in the menu of the timeline.',
      ].filter(Boolean).join('\n');
    },
  }),

  tool({
    name: 'take_back_changes',
    description:
      'The undo for a single change, or several, from the list of compare_versions: these clips, words or looks are again what they were there, and everything else stays as it is now. What went along with a clip comes back with it. Call compare_versions first and give ids from it. Only for what the person wants back.',
    input: z.object({
      with: id.describe(`${WITH} The same as for compare_versions.`),
      ids: z.array(id).min(1).max(400).describe('The ids of the changes to take back.'),
    }),
    changes: true,
    title: ({ ids }) => `Taking back ${plural(ids.length, 'change')}`,
    async run({ with: given, ids }, { edit }) {
      const earlier = await earlierOf(given);
      const { comparison: { differences: before }, then } = compared(earlier);
      const { output, notes } = edit('take_back', { from: then.seq, sequences: then.sequences, ids });
      const done = new Set((output as { takenBack: string[] }).takenBack);
      const taken = before.filter((d) => done.has(d.id));
      const { differences: left } = compared(earlier).comparison;
      return {
        text: [
          `Taken back: ${done.size} of ${ids.length}.`,
          ...notes.map((note) => `Note: ${note}`),
          left.length ? `${plural(left.length, 'change')} left.` : 'Nothing is different any more.',
        ].join('\n'),
        clipIds: [...new Set(taken.flatMap((d) => d.clipIds))],
        ...(taken[0] ? { at: taken[0].now.at / exactFps(getSequence().fps) } : {}),
      };
    },
  }),

  tool({
    name: 'compare_takes',
    description:
      'Puts two to four takes of one shot next to each other, pictures or videos: one picture of each with moments spread over it, what it was made with and what it cost, and which clips show it. Give the files, or one file or a clip to have the other takes of its shot found. Use it when the person asks which one is better, and before you choose between results of a generation. keep_take keeps one: as the favourite, or in the clips that show another one now, where the others stay as takes to switch between.',
    input: z.object({
      assetIds: z.array(id).max(MOST).default([]).describe('Two to four pictures or videos, or one whose other takes are wanted.'),
      clipId: id.optional().describe('A clip on the open sequence. Its take counts as well, and of every take only what this clip would show.'),
      show: z.boolean().default(false).describe('true: opens the window in which the person sees them play together and keeps one, and gives you no pictures. Only when they want to see or to choose themselves.'),
    }),
    title: ({ assetIds }) => (assetIds.length >= LEAST ? `Comparing ${assetIds.length} takes` : 'Comparing the takes of a shot'),
    async run({ assetIds, clipId, show }, { signal }) {
      const { assets } = getProject();
      const seq = getSequence();
      const clip = clipId ? findClip(seq, clipId)?.clip : undefined;
      if (clipId && !clip) throw new ApiFailure('not_found', `There is no clip "${clipId}" on the open sequence.`, undefined, 404);
      const takes = takesFor(clip, assetIds);
      const list = material('takes', takes.map(takeLine).join('\n'));
      if (show) {
        openTakes(takes.map((take) => take.id), clip?.id ?? null);
        return `${list}\nThey are open in front of the person now. Which one stays is their choice there, so do not keep one yourself.`;
      }
      const videos = takes.filter((take) => take.kind === 'video');
      const parts = clip ? partsIn(clip, videos, assets, seq.fps, useProjectStore.getState().transcripts) : wholeOf(videos);
      const pictures: (Blob | null)[] = [];
      for (const take of takes) pictures.push(await sheetOf(take, parts.get(take.id), signal));
      const missing = takes.flatMap((_, i) => (pictures[i] ? [] : [i + 1]));
      return {
        text: [
          list,
          `One picture of each in this order${videos.length ? `. A video is shown at ${MOMENTS.length} moments, left to right, top to bottom, spread over ${clip ? 'what the clip would show of it' : 'all of it'}` : ''}.`,
          missing.length > 0 && `There is no picture of ${missing.join(' and ')}, because this browser cannot read the file.`,
        ].filter(Boolean).join('\n'),
        pictures: pictures.filter((p) => p !== null),
        ...(clip ? { clipIds: [clip.id], at: clip.start / exactFps(seq.fps) } : {}),
      };
    },
  }),

  tool({
    name: 'get_steps',
    description: 'Lists who did what in this project and when, the newest first: the person by hand, the copilot of the app, another assistant by its name, or an AI function that the person started. It reaches back to earlier days; what was undone is not on it. For questions such as "what did you change yesterday?" or "where was I?". It says what was done, not how things are now, and nothing can be undone with it: compare_versions and take_back_changes do that.',
    input: z.object({ most: z.number().int().min(1).max(LOG_LIMIT).default(60).describe('How many of the newest steps to list.') }),
    title: () => 'Looking at who did what',
    run({ most }) {
      const steps = stepsSoFar();
      if (!steps.length) return 'Nothing was done in this project yet.';
      const shown = steps.slice(-most).reverse();
      return [
        material('steps', shown.map((step) => `${dayAndTime(step.at)}, ${whoDid(step)}: ${step.title}${step.count ? ` (${plural(step.count, 'change')})` : ''}`).join('\n')),
        steps.length > shown.length && `${plural(steps.length - shown.length, 'older step')} left out.`,
        'The person has the same list beside the undo button, where it can be saved as a text.',
      ].filter(Boolean).join('\n');
    },
  }),
];
