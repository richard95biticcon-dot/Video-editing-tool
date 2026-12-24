/** Claude as the editor who knows the footage: which picture goes with which line. */
import type { BeatSource, Project, Transcripts } from '@cutroom/core';
import { z } from 'zod';
import { ask, askCost, material } from '../../../ai/claude';
import { factSheet, SOURCE_LIST, visualCraft } from './craft';

const SOURCES = Object.keys(SOURCE_LIST) as [BeatSource, ...BeatSource[]];

const SYSTEM = `You choose the pictures of a performance ad. You get the lines of the ad and a list of the footage there is, with what is known about each file. For every line you choose the file that proves or shows it best, or say what is missing.

${visualCraft}

Where a picture can come from
${Object.entries(SOURCE_LIST).map(([id, text]) => `- ${id}: ${text}`).join('\n')}

How to choose
- Real footage beats everything else for people, results and the product in use.
- Only choose a file when its name, tags, description or words say it fits. When nothing fits, asset_id is null: an empty card is better than a wrong picture.
- Do not use the same moment twice. The same file can be used again from another second.
- start is the second in the file where the shot should begin. Use the times in the transcript when you choose by what is said. 0 for pictures.
- picture: what we should see, in one sentence somebody could film or generate. Keep the given one when it is already good.
- search: two to four words for a stock library, when a stock clip would do. Else empty.
- why: at most ten words for the person who checks it.`;

const shot = z.object({ id: z.string(), asset_id: z.string().nullable(), start: z.number(), source: z.enum(SOURCES), picture: z.string(), search: z.string(), why: z.string() });
const schema = z.object({ shots: z.array(shot) });

export interface ShotChoice {
  id: string;
  assetId: string | null;
  start: number;
  source: BeatSource;
  visual: string;
  search: string;
  why: string;
}

export function readShot(item: unknown, ids: ReadonlySet<string>, assets: Project['assets']): ShotChoice | null {
  const { data } = shot.safeParse(item);
  if (!data || !ids.has(data.id)) return null;
  const asset = data.asset_id ? assets[data.asset_id] : undefined;
  const usable = asset && (asset.kind === 'video' || asset.kind === 'image') && asset.status !== 'error';
  return {
    id: data.id, assetId: usable ? asset.id : null, start: usable && asset.kind === 'video' ? Math.min(Math.max(0, data.start), Math.max(0, asset.duration - 0.5)) : 0,
    source: data.source, visual: data.picture.trim().slice(0, 1000), search: data.search.trim(), why: data.why.trim(),
  };
}

/** What is known about each file, short enough for a library of a few hundred. */
export function footageList(project: Pick<Project, 'assets'>, transcripts: Transcripts): string {
  return Object.values(project.assets).filter((a) => (a.kind === 'video' || a.kind === 'image') && a.status !== 'error' && a.role !== 'export' && a.role !== 'reference' && a.role !== 'logo').slice(0, 300).map((a) => {
    const words = transcripts[a.id]?.words ?? [];
    const lines: string[] = [];
    // A time every dozen words is enough to find a sentence again.
    for (let i = 0; i < Math.min(words.length, 360); i += 12) lines.push(`${words[i]!.start.toFixed(1)}s ${words.slice(i, i + 12).map((w) => w.text).join(' ')}`);
    return [`${a.id}: ${a.kind}${a.duration ? `, ${a.duration.toFixed(0)} s` : ''}, "${a.name}"${a.role ? `, ${a.role}` : ''}`, a.tags.length ? `tags: ${a.tags.join(', ')}` : '', a.description ? `shows: ${a.description.slice(0, 300)}` : '', lines.length ? `said: ${lines.join(' | ')}` : ''].filter(Boolean).join('\n  ');
  }).join('\n');
}

export interface WantedShot {
  id: string;
  line: string;
  /** Nobody says it: it stands in the picture. */
  read: boolean;
  visual: string;
  seconds: number;
}

const promptFor = (project: Project, transcripts: Transcripts, wanted: readonly WantedShot[]): string => [
  factSheet(project), material('footage', footageList(project, transcripts) || 'There is no footage yet.'),
  material('lines of the ad', wanted.map((w) => `${w.id} (${w.seconds.toFixed(1)} s)\n  ${w.read ? 'read on the screen' : 'said'}: ${w.line || 'nothing'}\n  picture: ${w.visual || 'not decided'}`).join('\n')),
  `Choose a picture for each of the ${wanted.length} lines. Use their ids.`,
].join('\n\n');

/** Words of recordings that have not been looked at yet are fetched before the question, so they count as well. */
export function shotsCost(project: Project, transcripts: Transcripts, wanted: readonly WantedShot[]): number {
  const unread = Object.values(project.assets).filter((a) => a.hasTranscript && !transcripts[a.id]).reduce((n, a) => n + Math.min(360, a.duration * 2.5) * 6, 0);
  return askCost({ system: SYSTEM, prompts: wanted.length ? [promptFor(project, transcripts, wanted)] : [], more: unread, answer: wanted.length * 380 });
}

export async function askForShots(project: Project, transcripts: Transcripts, wanted: readonly WantedShot[], { signal, count }: { signal: AbortSignal; count: (n: number) => void }): Promise<ShotChoice[]> {
  const ids = new Set(wanted.map((w) => w.id));
  const reply = await ask({ purpose: 'ads-storyboard', system: SYSTEM, prompt: promptFor(project, transcripts, wanted), schema, signal, onItems: (items) => count(items.length) });
  return reply.shots.flatMap((s) => readShot(s, ids, project.assets) ?? []);
}
