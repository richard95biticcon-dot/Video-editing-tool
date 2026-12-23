/** What the AI can do with the whole sequence in one go. */
import { CAPTION_PRESETS, sequenceDuration, type CommandInput, type Sequence } from '@cutroom/core';
import { useState } from 'react';
import { ensureTranscripts, followPeople, measure, spokenAssets } from '../../ai/actions';
import { plural } from '../../lib/format';
import { toast } from '../../state/app';
import { getProject, getSequence, run, undo, useProject, useProjectStore, useSequence } from '../../state/project';
import { isDubbed, openDub } from '../dub/work';
import { openShorter } from '../shorter/ShorterDialog';
import { ChoiceRow, SelectRow, SliderRow, ToggleRow, plain } from './fields';
import { QuickJob } from './QuickJob';
import { Section } from './section';
import { Follow } from './WithAi';

const still = (): void => {};
/** A setting of a job. It only counts once the job is started, so it is no edit. */
function useSetting<T extends string | number | boolean>(start: T) {
  const [value, set] = useState(start);
  return [value, plain<T>(value, set, still)] as const;
}

const musicOf = (seq: Sequence): string[] => [...new Set(seq.tracks.filter((t) => t.kind === 'audio' && t.role === 'music').flatMap((t) => t.clips.flatMap((c) => c.assetId ?? [])))];

export function SequenceJobs() {
  const empty = useSequence((s) => sequenceDuration(s) === 0);
  const talks = useProject(() => spokenAssets().length > 0);
  const filmed = useSequence((s) => s.tracks.some((t) => t.clips.some((c) => c.kind === 'video' && c.assetId)));
  const nothing = empty ? 'The timeline is still empty.' : undefined;
  const silent = nothing ?? (talks ? undefined : 'Nobody can be heard on this timeline.');
  const unseen = nothing ?? (filmed ? undefined : 'There is no footage on this timeline.');
  return (
    <Section id="seq.jobs" title="Do it with AI" words="automatic copilot" ai open>
      <Pauses why={silent} />
      <Captions why={silent} />
      <Follow why={unseen} />
      <PunchIns why={silent ?? unseen} />
      <Beat why={nothing} />
      <Shorter why={nothing} />
      <Language why={nothing} />
    </Section>
  );
}

/** What has to be listened to first. */
function useUnheard(): string {
  const heard = useProjectStore((s) => s.transcripts);
  const count = useProject(() => spokenAssets().filter((id) => !heard[id]).length);
  return count ? ` Listens to ${count === 1 ? 'the recording' : `${count} recordings`} first.` : '';
}

/** Makes sure that everything spoken is written down. False when the person said no to the price. */
const listen = (): Promise<boolean> => ensureTranscripts(spokenAssets());

function Pauses({ why }: { why: string | undefined }) {
  const [maxPause, longer] = useSetting<number>(0.5);
  const [fillers, words] = useSetting<boolean>(true);
  const work = async () => {
    if (!(await listen())) return;
    const done = run('tighten_speech', { maxPause, fillers });
    if (done?.output.removedSeconds) toast(`${done.output.removedSeconds.toFixed(1)} seconds shorter.`, { tone: 'ai', life: 8000, detail: `${plural(done.output.pauses, 'pause')} and ${plural(done.output.fillers, 'filler word')} are gone.`, action: { label: 'Undo', run: undo } });
  };
  return (
    <QuickJob id="jobs.pauses" title="Cut out the pauses" words="silence filler um uh tighten speech jump cut" why={why} action="Cut them out" work={work} about={`Takes out dead air and filler words and closes the gaps. Music stays whole.${useUnheard()}`}>
      <SliderRow label="Longer than" words="pause length" min={0.2} max={2} limits={[0.1, 5]} step={0.05} digits={2} unit="s" neutral={0.5} property={longer} />
      <ToggleRow label="Filler words" words="um uh" title="Um, uh and the like" property={words} />
    </QuickJob>
  );
}

const STYLES = CAPTION_PRESETS.map(({ id, name, use }) => ({ value: id, label: name, about: use }));

function Captions({ why }: { why: string | undefined }) {
  const brand = useProject((p) => p.brand.captionPreset);
  const current = useSequence((s) => s.tracks.find((t) => t.role === 'captions')?.captionStyle);
  const written = useSequence((s) => s.tracks.some((t) => t.clips.some((c) => c.kind === 'caption')));
  const [style, setStyle] = useState<string | null>(null);
  const [most, setMost] = useState<number | null>(null);
  const preset = style ?? current?.preset ?? brand;
  const work = async () => {
    if (await listen()) run('add_captions', { ...(style || !current ? { preset } : {}), ...(most ? { maxWords: most } : {}) } as CommandInput<'add_captions'>);
  };
  return (
    <QuickJob id="jobs.captions" title={written ? 'Write the captions again' : 'Add captions'} words="subtitles" why={why} action={written ? 'Write them again' : 'Add captions'} work={work} about={`Writes down everything that is said, in time with each word.${useUnheard()}`}>
      <SelectRow label="Style" words="caption preset" options={STYLES} property={plain<string>(preset, setStyle, still)} />
      <SliderRow label="Words at once" words="per caption" min={1} max={8} limits={[1, 12]} step={1} property={plain<number>(most ?? (style || !current ? CAPTION_PRESETS.find((p) => p.id === preset)?.style.maxWords : current.maxWords) ?? 3, setMost, still)} />
    </QuickJob>
  );
}

function PunchIns({ why }: { why: string | undefined }) {
  const [strength, zoom] = useSetting<number>(1);
  const [splitSentences, split] = useSetting<boolean>(true);
  const work = async () => {
    if (!splitSentences || (await listen())) run('punch_ins', { strength, splitSentences });
  };
  return (
    <QuickJob id="jobs.punch" title="Punch in" words="zoom jump cuts talking head" why={why} action="Punch in" work={work} about="Goes a little closer at every other cut. It hides jump cuts and keeps a still shot alive.">
      <SliderRow label="Strength" words="zoom amount" min={0.2} max={2} scale={100} unit="%" neutral={1} property={zoom} />
      <ToggleRow label="New sentences" words="split cut" title="Also cuts where a sentence begins, to have places to do it" property={split} />
    </QuickJob>
  );
}

const EVERY = [{ value: '1', label: 'Every' }, { value: '2', label: '2nd' }, { value: '4', label: '4th' }];

function Beat({ why }: { why: string | undefined }) {
  const music = useSequence((s) => musicOf(s).length > 0);
  const [every, beats] = useSetting<string>('2');
  const [within, reach] = useSetting<number>(0.4);
  const work = async () => {
    for (const id of musicOf(getSequence())) if (!getProject().assets[id]?.beats) await measure(id, ['beats']);
    const done = run('snap_cuts_to_beat', { every: Number(every), within });
    if (!done) return;
    const { moved } = done.output;
    if (moved) toast(`${plural(moved, 'cut')} moved onto the beat.`, { tone: 'ai', action: { label: 'Undo', run: undo } });
    else toast('No cut had to move.', { detail: `Only places where two clips touch can move, and at most ${within} seconds.` });
  };
  return (
    <QuickJob id="jobs.beat" title="Cut on the beat" words="music rhythm snap cuts" summary="Free" why={why ?? (music ? undefined : 'Put music on the music track first.')} action="Move the cuts" work={work} about="Moves the cuts of the b-roll onto the beat of the music. The voice stays where it is.">
      <ChoiceRow label="Beat" words="every second fourth" options={EVERY} property={beats} />
      <SliderRow label="At most" words="within distance" title="How far a cut may move" min={0.05} max={1} limits={[0.05, 1.5]} step={0.05} digits={2} unit="s" neutral={0.4} property={reach} />
    </QuickJob>
  );
}

const Shorter = ({ why }: { why: string | undefined }) => (
  <QuickJob id="jobs.shorter" title="Make it shorter" words="cut down length seconds version cutdown" why={why} action="Choose what stays" work={async () => openShorter()} about="Makes a copy of 30, 15 or 6 seconds out of the best lines. This one stays as it is." />
);

function Language({ why }: { why: string | undefined }) {
  const dubbed = useSequence(isDubbed);
  return (
    <QuickJob
      id="jobs.language" title={dubbed ? 'Say lines again' : 'Another language'} words="translate translation dub dubbing voices lip sync localise localize foreign" why={why} action={dubbed ? 'Look at the lines' : 'Choose a language'} work={async () => openDub()}
      about={dubbed ? 'This timeline is a translation. Change single lines, and the same voice says them again in the same place.' : 'Makes a copy in which other voices say everything, each line in its own time, with new captions and titles. This one stays as it is.'}
    />
  );
}
