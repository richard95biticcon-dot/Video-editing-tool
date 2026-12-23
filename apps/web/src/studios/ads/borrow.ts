/** Reads how an ad in the library is built and keeps that, so that scripts can be written on the same frame. */
import { beatsOf, readBeats, type Asset, type CommandInput, type Film } from '@cutroom/core';
import { ROLE_CRAFT, type AdStructure, type BeatRole } from '@cutroom/core/marketing';
import { create } from 'zustand';
import { ensureTranscripts, measure } from '../../ai/actions';
import { mayCost, type MakeOptions } from '../../ai/generate';
import { asReference, exampleOf } from '../../ai/like';
import { heardAndCut } from '../../ai/manner';
import { pickAsset } from '../../kit';
import { ApiFailure } from '../../lib/api';
import { clock, money } from '../../lib/format';
import { go, projectPath } from '../../lib/router';
import { toast } from '../../state/app';
import { perProject } from '../../state/perProject';
import { getProject, run, useProjectStore, type RunOptions } from '../../state/project';
import { bestWriter, doing, getAd, goTo, oneStep, openMaker, setOpen, useOpen, type By, type MakerOptions } from './state';
import { askForStructure, structureCost, type ReadStructure } from './writer/structure';

/** Seconds. What is longer is a recording and no ad. */
const LONGEST = 300;
const mayBeAd = ({ duration }: Asset): boolean => duration <= LONGEST;

/** What somebody should look at, by structure. It holds until the project is closed. */
export const useDoubts = create<Record<string, string>>(() => ({}));
perProject(useDoubts);

/** What the reading without Claude cannot know. */
function doubtAbout({ words, english }: Film): string {
  if (!words.length) return 'Nobody speaks in it, so only its cuts could be read. Say what each beat is there for.';
  return english ? 'Read from its cuts and from words that give a beat away. Check that each beat is what it says.' : 'It is not in English, so only its cuts and sentences could be read. Say what each beat is there for.';
}

export interface Borrowed {
  structureId: string;
  doubt: string | null;
}
type BorrowOptions = MakeOptions & { by?: By; run?: RunOptions; count?: (n: number) => void };

/** Null when somebody said no to the price of a transcript, or has opened another project meanwhile. */
export async function borrowStructure(assetId: string, { by = bestWriter(), run: how = oneStep(READING, by), count, ...options }: BorrowOptions = {}): Promise<Borrowed | null> {
  const { id } = getProject();
  const { signal } = options;
  const asset = await exampleOf(assetId, signal);
  if (!mayBeAd(asset)) throw new ApiFailure('too_long', `"${asset.name}" is ${clock(asset.duration)} long. An ad of up to ${LONGEST / 60} minutes can be read.`, 'Export the part you mean as a video of its own, and choose that one.', 422);
  const [measured, heard] = await Promise.all([asset.scenes ? asset : measure(assetId, ['scenes'], signal), ensureTranscripts([assetId], options)]);
  signal?.throwIfAborted();
  if (!heard) return null;

  const said = useProjectStore.getState().transcripts[assetId];
  const film: Film = { seconds: asset.duration, cuts: heardAndCut(measured).cuts, words: said?.words ?? [], english: !said || /^en/i.test(said.language) };
  const read: ReadStructure | null = by === 'claude' ? await askForStructure(measured, film, { signal, ...(count ? { count } : {}) }) : null;
  signal?.throwIfAborted();
  if (getProject().id !== id) return null;
  // One beat is no structure. The guess without Claude is better than nothing then.
  const told = read && read.beats.length > 1 ? read : null;
  asReference(assetId, how);
  const kept = run('keep_structure', { ...(told ?? { beats: beatsOf(readBeats(film), film) }), assetId }, how);
  if (!kept) return null;
  const { structureId } = kept.output;
  const doubt = told ? null : doubtAbout(film);
  if (doubt) useDoubts.setState({ [structureId]: doubt });
  return { structureId, doubt };
}

const READING = 'Read how an ad is built';

/** Reads one and opens what was found in the window with the structures. `agreed`: whoever chose the ad has seen the price. */
async function readAd(assetId: string, agreed = false): Promise<void> {
  const by = bestWriter();
  if (by === 'claude' && !agreed && !(await mayCost(READING, [{ name: 'Claude looks at its pictures and at what is said', usd: structureCost(), explain: 'About. What it comes to is known afterwards.' }]))) return;
  await doing('structure', by === 'claude' ? 'Claude is reading how it is built' : 'Reading how it is built', async ({ signal, count }) => {
    const found = await borrowStructure(assetId, { by, signal, count });
    if (!found) return;
    setOpen({ structureId: found.structureId });
    if (useOpen.getState().maker) return;
    const { name } = getAd().structures!.find((s) => s.id === found.structureId)!;
    toast(`"${name}" is kept`, { detail: 'Scripts can be written on it now.', action: { label: 'Show', run: () => showMaker(found) } });
  });
}

/** Lets somebody choose the ad first. */
export async function chooseAd(): Promise<void> {
  const price = bestWriter() === 'claude' ? ` Claude reads it for about ${money(structureCost())}.` : '';
  const assetId = await pickAsset({ title: 'Which ad is built the way you like?', about: `Only its structure is read: what each part does, how long it takes, and how many shots and words it has. Its pictures, words and music stay out of your ad.${price}`, kinds: ['video'], role: 'reference', fits: mayBeAd });
  if (assetId) await readAd(assetId, true);
}

/** To the window with the structures, from anywhere in the app. */
function showMaker(how: MakerOptions): void {
  go(projectPath(getProject().id, 'ads'));
  goTo('script');
  openMaker(how);
}

/** From elsewhere: with this ad, or with one that is chosen there. */
export function borrowFrom(assetId?: string): void {
  showMaker({ choose: !assetId });
  if (assetId) void readAd(assetId);
}

type Kept = CommandInput<'keep_structure'>;

/** A structure the way it is kept, to keep it again with something put right. */
const again = ({ id, beats, from }: AdStructure): Kept => ({ structureId: id, beats: beats.map(({ share, ...beat }) => ({ ...beat, seconds: share * from!.seconds })) });

export const rename = (structure: AdStructure, name: string): void => void run('keep_structure', { ...again(structure), name });

/** What only came with the role changes along with it. */
export function setRole(structure: AdStructure, index: number, role: BeatRole): void {
  const { beats, ...kept } = again(structure);
  run('keep_structure', {
    ...kept,
    beats: beats.map((beat, i) => {
      if (i !== index) return beat;
      const { shots, ...general } = ROLE_CRAFT[beat.role];
      const own = Object.fromEntries((Object.keys(general) as (keyof typeof general)[]).map((key) => [key, beat[key] === general[key] ? '' : beat[key]]));
      return { ...beat, ...own, role, shots: beat.shots?.every((shot) => shots.includes(shot)) ? [] : beat.shots };
    }),
  });
}
