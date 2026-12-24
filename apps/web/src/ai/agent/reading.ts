/** Tools that look things up: the timeline, single clips, the library, what was said, the studios and the marketing library. */
import {
  LABEL_COLORS, audibleClips, briefly, changesIn, correctedWords, cutInUse, derivedFrom, describeAsset, describeBrand, describeClip, describeLibrary, describeProduct, describeSequence, describeSpoken, describeTranscript, exactFps, findClip,
  holdsWork, quote,
  type ClipCandidate, type Project,
} from '@cutroom/core';
import {
  ANGLES, BENCHMARKS, checkCompliance, CLIP_CRITERIA, CLIP_CTAS, CLIP_EDITING_RULES, CTAS, HOOKS, hooksFor, PLATFORMS, PLAYBOOK, SHOTS, STRUCTURES,
} from '@cutroom/core/marketing';
import { z } from 'zod';
import { ApiFailure } from '../../lib/api';
import { clock } from '../../lib/format';
import { getProject, getSequence, useProjectStore } from '../../state/project';
import type { Need } from '../../studios/ads/craft/makeable';
import { needsNow, speakerNow, voiceOrders } from '../../studios/ads/flow';
import { openScript } from '../../studios/ads/state';
import { awaitTranscripts } from '../actions';
import { material } from '../claude';
import { anyClip, id, inSentences, sequenceCalled, short, tool } from './tool';

const awareness = z.enum(['unaware', 'problem', 'solution', 'product', 'most']);

const nothing = (what: string, hint?: string): never => {
  throw new ApiFailure('not_found', what, hint, 404);
};

function candidateLine(c: ClipCandidate): string {
  const opening = c.opening ? ` opens with ${c.opening.start.toFixed(1)}-${c.opening.end.toFixed(1)}` : '';
  return `${c.id} ${c.status.toUpperCase()} ${c.score}/100 [${c.start.toFixed(1)}-${c.end.toFixed(1)}] ${c.assetId} "${c.title}" headline "${c.headline}"${opening}${c.warnings.length ? ` CHECK: ${c.warnings.join('; ')}` : ''}${c.sequenceId ? ` made as ${c.sequenceId}` : ''}`;
}

/** What stands beside the videos. The ads of a script mostly share it, so every text is given once. */
function describePosts({ sequences }: Project): string[] {
  const groups = new Map<string, string[]>();
  for (const { id, posts = {} } of Object.values(sequences)) {
    const texts = Object.entries(posts).flatMap(([place, { title, text }]) => ((title + text).trim() ? [`  ${place}: ${[title, text].filter(Boolean).map((t) => JSON.stringify(t)).join(' / ')}`] : [])).join('\n');
    if (texts) groups.set(texts, [...(groups.get(texts) ?? []), id]);
  }
  return [...groups].map(([texts, ids]) => `Post texts of ${ids.join(', ')}:\n${texts}`);
}

/** What was changed in the studio since an ad was built, and whether building it again would cost somebody their work. One that was made from another ad is measured by that. */
function builtState(project: Project, sequenceId: string): string {
  const seq = project.sequences[sequenceId];
  if (!seq) return '';
  const [changed, derived] = [changesIn(project, seq), derivedFrom(project, seq)];
  const from = derived && ` ${derived.way === 'translate' ? 'TRANSLATION' : seq.row ? 'FROM A TABLE' : 'COPY OF A TRANSLATION'}, made from ${derived.original ? seq.madeFrom : 'an ad that is gone'}`;
  const how = !derived ? '' : derived.way === 'translate' ? ' (translate_timeline on that again)' : ' (update_versions from that)';
  return `${from ?? ''}${changed.length ? ` OUT OF DATE, different by now: ${changed.join(', ')}${how}` : ''}${holdsWork(seq, 'plan') ? ' WORKED ON since it was built' : ''}`;
}

const NEEDS: Record<Need, string> = {
  nothing: 'can be made from the files there are', frame: 'anybody can say it, only its first frame is not among the files (give it one of them with set_hook: assetId, sourceIn, visual)',
  filming: 'has to be filmed for real', somebody: 'needs somebody who has lived it, or has to be true of the business',
};

/** What each hook would take to make, so that a test can be put together from what somebody has. */
function describeNeeds(project: Project): string[] {
  const needs = [...needsNow(project)];
  return needs.length ? [`What the hooks need:\n${(Object.keys(NEEDS) as Need[]).flatMap((need) => {
    const ids = needs.filter(([, n]) => n === need).map(([id]) => id);
    return ids.length ? [`- ${NEEDS[need]}: ${ids.join(', ')}`] : [];
  }).join('\n')}`] : [];
}

export function describeStudio(project: Project): string {
  const { ad, clip } = project;
  if (project.kind === 'clip') {
    const cut = cutInUse(project);
    return [
      `Step: ${clip.step}. Source: ${cut?.assetId ?? clip.sourceAssetId ?? 'none yet'}.${clip.topic ? ` Looking for: ${clip.topic}.` : ''}`,
      ...(cut ? [`Clips are taken from the finished cut ${cut.seq.id} "${cut.seq.name}": with its cameras, sound and titles, and without what was cut out there. To cut them from the recording itself, set fromCut to null.`] : []),
      `Recipe: ${JSON.stringify(clip.recipe)}`,
      ...describeBrand(project),
      clip.candidates.length ? `Moments, best first:\n${clip.candidates.map(candidateLine).join('\n')}` : 'No moments suggested yet.',
      ...describePosts(project),
    ].join('\n');
  }
  const speaker = speakerNow();
  const earlier = speaker ? voiceOrders(ad, openScript(ad, null), speaker, project.assets).old.map(({ card }) => `${card.name} (${card.id})`) : [];
  const variants = ad.variants.map((v) => `${v.id} "${project.sequences[v.sequenceId]?.name ?? v.name}" ${v.aspect} ${v.sequenceId} (script ${v.scriptId}, hook ${v.hookId ?? "the script's own"})${builtState(project, v.sequenceId)}`);
  return [
    `Step: ${ad.step}. Runs on: ${ad.platforms.join(', ') || 'not chosen'}.${ad.aspects?.length ? ` Shapes: ${ad.aspects.join(', ')}.` : ''} Voice: ${ad.voice.voiceId ? `${ad.voice.provider} ${ad.voice.voiceId}, speed ${ad.voice.speed}` : 'not chosen'}. Music: ${ad.musicAssetId ?? 'none'}. Caption style: ${ad.captionStyle ? `a look of its own, which began as ${ad.captionPreset}` : ad.captionPreset}.`,
    describeProduct(project),
    ...describeNeeds(project),
    ...(ad.structures ?? []).map((s) => `Structure ${s.id} "${s.name}", built like an ad of ${s.from?.seconds} s: ${s.beats.map((b) => b.role).join(', ')}. Its directions: get_craft structures.`),
    variants.length ? `Ads built:\n${variants.join('\n')}` : 'No ads built yet.',
    ...(ad.results ? [`Results are in for ${new Set(ad.results.rows.map((row) => row.sequenceId).filter(Boolean)).size} of them: read_ad_results.`] : []),
    ...(earlier.length ? [`Recorded with another voice than the one that is chosen now: ${earlier.join(', ')}. Say so, and offer to generate their voiceover again.`] : []),
    ...describePosts(project),
  ].join('\n');
}

// ---------------------------------------------------------------------------------------------------------------------
// The marketing library

const TOPICS = ['hooks', 'angles', 'structures', 'shots', 'calls-to-action', 'placements', 'finding-clips', 'editing-clips', 'benchmarks', ...Object.keys(PLAYBOOK).filter((k) => k !== 'BENCHMARKS')] as [string, ...string[]];

interface CraftQuery {
  topic: string;
  mode?: 'ad' | 'clip' | undefined;
  awareness?: z.output<typeof awareness> | undefined;
  angle?: string | undefined;
  ids?: string[] | undefined;
  limit: number;
}

const either = (lines: readonly string[]): string => lines.map((line) => `"${line}"`).join(' or ');

function craft({ topic, mode = getProject().kind === 'clip' ? 'clip' : 'ad', awareness, angle, ids = [], limit }: CraftQuery): string {
  /** What can be chosen from, in a line each, and everything about those that were chosen. */
  const pick = <T extends { id: string }>(fitting: readonly T[], all: readonly T[], inShort: (entry: T) => string, whole: (entry: T) => string): string => {
    if (!ids.length) return [...fitting.slice(0, limit).map(inShort), `${Math.min(limit, fitting.length)} of ${all.length}. What to say, show and avoid in one of them: this again with its ids.`].join('\n');
    const chosen = all.filter((entry) => ids.includes(entry.id));
    return chosen.length ? chosen.map(whole).join('\n') : nothing(`None of the ${topic} is called ${ids.join(' or ')}.`, `They are: ${all.map((entry) => entry.id).join(', ')}.`);
  };
  switch (topic) {
    case 'hooks':
      return pick(hooksFor({ mode, ...(awareness ? { awareness } : {}), ...(angle ? { angle } : {}) }), HOOKS,
        (h) => `${h.id}: ${h.name} (${h.family}; opening shot ${h.shot}). ${h.why} Says: "${h.verbal[0]}"`,
        (h) => `${h.id}: ${h.name} (${h.family}; for ${h.awareness.join(', ')}; opening shot ${h.shot}). ${h.why} Says: ${either(h.verbal)}. Shows: ${either(h.onScreen)}. First frame: ${h.visual.join(' or ')}. Avoid when: ${h.avoidWhen} Example: ${h.example}`);
    case 'angles':
      return pick(awareness ? ANGLES.filter((a) => a.awareness.includes(awareness)) : ANGLES, ANGLES,
        (a) => `${a.id}: ${a.name}. ${a.idea} When: ${a.when}`,
        (a) => `${a.id}: ${a.name}. ${a.idea} When: ${a.when} Needs: ${a.proof.join('; ')}. Ask first: ${a.questions.join(' ')} Hook families: ${a.hookFamilies.join(', ')}. Structures: ${a.structures.join(', ')}. Example: ${a.example}`);
    case 'structures': {
      const own = getProject().ad.structures ?? [];
      const name = (s: (typeof STRUCTURES)[number]) => `${s.id}: ${s.name}, ${s.seconds.join('-')} s. ${s.from ? `Built like an ad of ${s.from.seconds} s. ` : ''}${s.summary}`;
      return pick([...own, ...(awareness ? STRUCTURES.filter((s) => s.awareness.includes(awareness)) : STRUCTURES)], [...own, ...STRUCTURES],
        (s) => `${name(s)} Beats: ${s.beats.map((b) => b.role).join(', ')}.`,
        (s) => `${name(s)}\n${s.beats.map((b) => `  ${b.role} ${Math.round(b.share * 100)}%: ${b.goal} Voice: ${b.vo} Text: ${b.overlay} Shots: ${b.shots.join(', ')}${b.counted ? `. There: ${b.counted.shots} shots, ${b.counted.words} words` : ''}`).join('\n')}`);
    }
    case 'shots':
      return pick(SHOTS, SHOTS,
        (s) => `${s.id}: ${s.description}`,
        (s) => `${s.id}: ${s.name}, ${s.seconds.join('-')} s. ${s.description} Camera: ${s.camera}. Prompt: ${s.prompt} Stock: ${s.stock.join(', ')}`);
    case 'calls-to-action':
      return pick(mode === 'clip' ? CTAS.filter((c) => CLIP_CTAS.includes(c.id)) : CTAS, CTAS,
        (c) => `${c.id}: ${c.name}. ${c.why} Says: "${c.verbal[0]}"`,
        (c) => `${c.id}: ${c.name}. ${c.why} Says: ${either(c.verbal)}. Shows: ${either(c.onScreen)}`);
    case 'placements':
      return PLATFORMS.map((p) => `${p.id}: ${p.name}, sound usually ${p.sound}\n${p.placements.map((x) => `  ${x.id}: ${x.name} ${x.aspect} ${x.width}x${x.height}, covered by the app: top ${x.safe.top} bottom ${x.safe.bottom} left ${x.safe.left} right ${x.safe.right} px, works best at ${x.sweetSpot.join('-')} s${x.maxSeconds ? `, at most ${x.maxSeconds} s` : ''}. ${x.notes} (${x.confidence})`).join('\n')}`).join('\n');
    case 'finding-clips':
      return CLIP_CRITERIA.map((c) => `${c.id} (${Math.round(c.weight * 100)}%): ${c.name}. ${c.question} High: ${c.high} Low: ${c.low}`).join('\n');
    case 'editing-clips':
      return CLIP_EDITING_RULES.map((rule) => `- ${rule}`).join('\n');
    case 'benchmarks':
      return BENCHMARKS.map((b) => Object.values(b).join(' | ')).join('\n');
    default:
      return String(PLAYBOOK[topic as keyof typeof PLAYBOOK]);
  }
}

// ---------------------------------------------------------------------------------------------------------------------

/** Characters. What was read once is sent along, and paid for, with every later message. */
const LONGEST = 60_000;

export const readingTools = [
  tool({
    name: 'get_timeline',
    description: 'Lists a sequence track by track, front layer first: every clip with its id, times, source range and settings, gaps on the main track, and markers. Read it before editing unless the current timeline is already in front of you.',
    input: z.object({
      sequenceId: id.optional().describe('Leave out for the open one.'),
      captions: z.boolean().default(false).describe('List every caption with its id, to edit single ones.'),
      from: z.number().min(0).optional().describe('Seconds. Only the clips between from and to, for long timelines.'),
      to: z.number().min(0).optional(),
    }),
    title: () => 'Reading the timeline',
    run({ sequenceId, captions, from, to }) {
      const seq = sequenceId ? sequenceCalled(sequenceId) : getSequence();
      const text = briefly(describeSequence(getProject(), seq, { captions, ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }) }));
      return text.length <= LONGEST ? text : `${text.slice(0, text.lastIndexOf('\n', LONGEST))}\n… cut off here. Read the rest in stretches, with from and to.`;
    },
  }),

  tool({
    name: 'get_clip',
    description: 'Every setting of clips, on any sequence, that is not at its starting value: position, crop, colour, effects with their ids, keyframes, sound, text style, caption words. Read it before changing something relative to how it is now.',
    input: z.object({ clipIds: z.array(id).min(1).max(20) }),
    title: ({ clipIds }) => (clipIds.length === 1 ? 'Reading a clip' : `Reading ${clipIds.length} clips`),
    run({ clipIds }) {
      const lines = clipIds.map((clipId) => {
        try {
          const { clip, seq } = anyClip(clipId);
          return `${seq.id === getSequence().id ? '' : `On ${seq.id}: `}${JSON.stringify(describeClip(clip, seq.fps))}`;
        } catch (error) {
          return inSentences(error as ApiFailure);
        }
      });
      return { text: lines.join('\n'), clipIds };
    },
  }),

  tool({
    name: 'get_library',
    description: 'Lists media files with id, kind, role, length, size, when they were filmed, tags and description, newest first or best match first.',
    input: z.object({
      query: z.string().max(200).optional().describe('Words from the name, tags, description or the prompt it was made with.'),
      kind: z.enum(['video', 'audio', 'image', 'lut', 'font', 'document']).optional(),
      role: z.string().optional().describe('product, cutout, logo, talking-head, broll, testimonial, screen-recording, voiceover, music, sfx, reference.'),
      label: z.enum(LABEL_COLORS).optional().describe('The colour somebody marked files with.'),
      order: z.enum(['newest', 'filmed']).optional().describe('filmed: first filmed first, for a day or a trip that is told as it went.'),
      limit: z.number().int().min(1).max(200).default(60),
    }),
    title: ({ query, role, kind, label }) => (query ? `Looking for "${short(query, 30)}" in the library` : `Going through the ${label ? `${label} ` : ''}${role ?? kind ?? 'media'} files`),
    run: ({ query, kind, role, label, order, limit }) => material('media library', describeLibrary(getProject(), { ...(query ? { query } : {}), ...(kind ? { kind } : {}), ...(role ? { role } : {}), ...(label ? { label } : {}), ...(order ? { order } : {}), limit })),
  }),

  tool({
    name: 'get_transcript',
    description: 'What is said, sentence by sentence with times and word numbers. Of a sequence: what is heard there, in timeline seconds. With assetId: the whole file, in seconds of that file. Ask for wordNumbers when you are going to cut, so that you can name the exact words. Waits for words that are being written down.',
    input: z.object({
      assetId: id.optional(),
      sequenceId: id.optional().describe('Leave out for the open one.'),
      from: z.number().min(0).optional().describe('Seconds.'),
      to: z.number().min(0).optional(),
      wordNumbers: z.boolean().default(false).describe('Number every word. Longer, so narrow it with from and to in long files.'),
    }),
    title: ({ assetId }) => (assetId ? `Reading what is said in "${short(getProject().assets[assetId]?.name ?? 'a file', 30)}"` : 'Reading what is said'),
    async run({ assetId, sequenceId, from = 0, to = Infinity, wordNumbers }, { signal }) {
      const project = getProject();
      const heard = () => useProjectStore.getState().transcripts;
      if (assetId) {
        const asset = project.assets[assetId] ?? nothing(`There is no media "${assetId}".`);
        await awaitTranscripts([assetId], signal);
        const transcript = heard()[assetId] ?? nothing(`"${asset.name}" has no transcript yet.`, 'Make one with transcribe first.');
        const inside = (w: { start: number; end: number }) => w.end > from && w.start < to;
        const words = correctedWords(project, assetId, transcript.words).filter(inside);
        return material(`transcript of ${asset.name}`, words.length ? describeTranscript(words, { wordNumbers, reactions: (transcript.reactions ?? []).filter(inside) }) : 'Nothing is said there.');
      }
      const seq = sequenceId ? sequenceCalled(sequenceId) : getSequence();
      await awaitTranscripts(audibleClips(project, seq).map((c) => c.asset.id), signal);
      return material('timeline speech', describeSpoken(project, seq, heard(), { wordNumbers, from, to }));
    },
  }),

  tool({
    name: 'get_studio',
    description: 'The working document behind the timeline. In an ad project: the product, audiences, proof, angles, hooks, scripts with their beats, voice, and the ads built from them. In a clip project: the source, the recipe and the suggested moments. In both the brand: its colours, fonts, logo and tone.',
    input: z.object({}),
    title: () => (getProject().kind === 'clip' ? 'Reading the suggested moments' : 'Reading the product, hooks and scripts'),
    run: () => material('studio', describeStudio(getProject())),
  }),

  tool({
    name: 'get_craft',
    description: `The marketing and editing library: proven hook patterns, angles, ad structures, shots, calls to action, placements with the areas each app covers, how to find and cut clips, and short guides. Read the topic you need before writing or judging: first what there is, in a line each, then all about the few you choose. Topics: ${TOPICS.join(', ')}.`,
    input: z.object({
      topic: z.enum(TOPICS),
      mode: z.enum(['ad', 'clip']).optional(),
      awareness: awareness.optional().describe('What the audience knows so far.'),
      angle: z.string().optional().describe('Angle id, for hooks that fit it.'),
      ids: z.array(z.string()).optional().describe('All about these hooks, angles, structures, shots or calls to action.'),
      limit: z.number().int().min(1).max(80).default(12),
    }),
    title: ({ topic }) => `Looking up ${topic.replace(/([A-Z])/g, ' $1').replaceAll('-', ' ').toLowerCase()}`,
    run: craft,
  }),

  tool({
    name: 'check_copy',
    description: 'Checks lines against the advertising rules of the chosen platforms before they are used: health, money and personal claims, made-up urgency, fake reviews, missing disclosure. It only reads words, so a clean result is no promise of approval.',
    input: z.object({ lines: z.array(z.string().max(2000)).min(1).max(60), platforms: z.array(z.string()).optional().describe('Leave out for the ones this project targets.') }),
    title: ({ lines }) => `Checking ${lines.length === 1 ? 'a line' : `${lines.length} lines`} against ad rules`,
    run({ lines, platforms }) {
      const findings = checkCompliance(lines.map((text, i) => ({ text, where: `line ${i + 1}` })), platforms ?? getProject().ad.platforms);
      return findings.length ? findings.map((f) => `${f.severity.toUpperCase()} ${f.where} "${f.match}": ${f.why} ${f.fix}`).join('\n') : 'Nothing found.';
    },
  }),
];

/** For lines like "3.2 s, clip 4 of 12" in the editor block. */
export function describeSelection(selection: string[]): string {
  const seq = getSequence();
  const s = (frame: number) => (frame / exactFps(seq.fps)).toFixed(2);
  const lines = selection.slice(0, 12).flatMap((clipId) => {
    const found = findClip(seq, clipId);
    return found ? [`${clipId} (${found.clip.kind} ${quote(found.clip.name, 40)} on ${quote(found.track.name, 40)}, ${s(found.clip.start)}-${s(found.clip.start + found.clip.duration)})`] : [];
  });
  return lines.join(', ') + (selection.length > 12 ? `, and ${selection.length - 12} more` : '');
}

export const describeFile = (assetId: string): string => {
  const asset = getProject().assets[assetId];
  return asset ? `${describeAsset(asset)}${asset.duration ? ` (${clock(asset.duration)})` : ''}` : assetId;
};
