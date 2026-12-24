/** What the AI can do with the whole sequence in one go. */
import { CAPTION_PRESETS, brandedCaptions, captionsFor, jumpsOn, sequenceDuration, smoothable, type CommandInput, type Sequence } from '@cutroom/core';
import { useMemo, useState } from 'react';
import { ensureBeats, ensureTranscripts, spokenAssets } from '../../ai/actions';
import { plural } from '../../lib/format';
import { toast } from '../../state/app';
import { getProject, getSequence, run, undo, useProject, useProjectStore, useSequence } from '../../state/project';
import { coverJumps, useJumpsToHide } from '../cameras/actions';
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
      <Jumps why={unseen} />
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
const listen = (signal: AbortSignal): Promise<boolean> => ensureTranscripts(spokenAssets(), { signal });

function Pauses({ why }: { why: string | undefined }) {
  const [maxPause, longer] = useSetting<number>(0.5);
  const [fillers, words] = useSetting<boolean>(true);
  const [reactions, laughs] = useSetting<boolean>(false);
  const [smooth, glide] = useSetting<boolean>(false);
  const work = async (signal: AbortSignal, on: string) => {
    if (!(await listen(signal))) return false;
    const how = { on, group: `pauses ${Date.now()}`, groupTitle: 'Cut out the pauses' };
    const done = run('tighten_speech', { maxPause, fillers, reactions }, how);
    if (!done?.output.removedSeconds) return false;
    if (smooth && jumpsNow(getProject().sequences[on]).length) run('smooth_jumps', {}, how);
    const { removedSeconds, pauses, fillers: said, kept } = done.output;
    const gone = [pauses && plural(pauses, 'pause'), said && plural(said, 'filler word')].filter(Boolean).join(' and ');
    toast(`${removedSeconds.toFixed(1)} seconds shorter.`, { tone: 'ai', life: 8000, detail: `Gone: ${gone}.${kept ? ` ${plural(kept, 'pause that is meant', 'pauses that are meant')} stayed.` : ''}`, action: { label: 'Undo', run: undo } });
  };
  return (
    <QuickJob id="jobs.pauses" title="Cut out the pauses" words="silence filler um uh tighten speech jump cut" why={why} action="Cut them out" work={work} about={`Takes out dead air and filler words and closes the gaps. Music stays whole.${useUnheard()}`}>
      <SliderRow label="Longer than" words="pause length" min={0.2} max={2} limits={[0.1, 5]} step={0.05} digits={2} unit="s" neutral={0.5} property={longer} />
      <ToggleRow label="Filler words" words="um uh" title="Um, uh and the like" property={words} />
      <ToggleRow label="Sounds without words" words="laughs laughter applause cheer clap reaction" title="Laughs, claps and lines that nobody wrote down stay unless this is on" property={laughs} />
      <ToggleRow label="Smooth jumps" words="morph cut hide" title="Whoever talks glides across each cut" property={glide} />
    </QuickJob>
  );
}

const STYLES = CAPTION_PRESETS.map(({ id, name, use }) => ({ value: id, label: name, about: use }));

function Captions({ why }: { why: string | undefined }) {
  const brand = useProject((p) => p.brand);
  const current = useSequence((s) => s.tracks.find((t) => t.role === 'captions')?.captionStyle);
  const written = useSequence((s) => s.tracks.some((t) => t.clips.some((c) => c.kind === 'caption')));
  const [style, setStyle] = useState<string | null>(null);
  const [most, setMost] = useState<number | null>(null);
  const look = useMemo(() => (style ? brandedCaptions(style, brand) : (current ?? captionsFor(brand, brand))), [style, current, brand]);
  const work = async (signal: AbortSignal, on: string) =>
    (await listen(signal)) && run('add_captions', { ...(style ? { preset: style } : {}), ...(most ? { maxWords: most } : {}) } as CommandInput<'add_captions'>, { on }) !== null;
  return (
    <QuickJob id="jobs.captions" title={written ? 'Write the captions again' : 'Add captions'} words="subtitles" why={why} action={written ? 'Write them again' : 'Add captions'} work={work} about={`Writes down everything that is said, in time with each word.${useUnheard()}`}>
      <SelectRow label="Style" words="caption preset" options={STYLES} property={plain<string>(look.preset, setStyle, still)} />
      <SliderRow label="Words at once" words="per caption" min={1} max={8} limits={[1, 12]} step={1} property={plain<number>(most ?? look.maxWords, setMost, still)} />
    </QuickJob>
  );
}

function PunchIns({ why }: { why: string | undefined }) {
  const [strength, zoom] = useSetting<number>(1);
  const [splitSentences, split] = useSetting<boolean>(true);
  const work = async (signal: AbortSignal, on: string) => (!splitSentences || (await listen(signal))) && run('punch_ins', { strength, splitSentences }, { on }) !== null;
  return (
    <QuickJob id="jobs.punch" title="Punch in" words="zoom jump cuts talking head" why={why} action="Punch in" work={work} about="Goes a little closer at every other cut. It hides jump cuts and keeps a still shot alive.">
      <SliderRow label="Strength" words="zoom amount" min={0.2} max={2} scale={100} unit="%" neutral={1} property={zoom} />
      <ToggleRow label="New sentences" words="split cut" title="Also cuts where a sentence begins, to have places to do it" property={split} />
    </QuickJob>
  );
}

const jumpsNow = (seq = getSequence()) => smoothable(seq.tracks.flatMap((t) => (t.locked ? [] : jumpsOn(t, getProject().assets, seq.fps))));

const HIDING = [{ value: 'camera', label: 'Another camera' }, { value: 'glide', label: 'A glide' }];

function Jumps({ why }: { why: string | undefined }) {
  const [count, hideable] = [useSequence((s) => jumpsNow(s).length), useJumpsToHide().length];
  const [way, choose] = useSetting<string>('camera');
  const [seconds, length] = useSetting<number>(0.25);
  const [stays, stay] = useSetting<number>(4);
  const byCamera = hideable > 0 && way === 'camera';
  const places = byCamera ? hideable : count;
  const work = async () => {
    if (byCamera) return coverJumps({ seconds: stays });
    const done = run('smooth_jumps', { seconds });
    if (done) toast(`${plural(done.output.smoothed, 'jump')} smoothed.`, { tone: 'ai', action: { label: 'Undo', run: undo } });
  };
  return (
    <QuickJob
      id="jobs.smooth" title="Smooth the jumps" words="morph cut smooth cut jump cuts talking head hide another camera angle multicam" summary="Free" why={why ?? (places ? undefined : 'No shot has a plain cut where something was taken out.')}
      action={byCamera ? 'Show another camera' : 'Smooth them'} work={work}
      about={`${byCamera ? 'Where a second or more was cut out and the same camera goes on, another one shows whoever speaks for a while. Nobody sees that something is missing.' : 'Where a pause or some words were cut out of a shot, whoever talks glides across instead of jumping.'}${places ? ` ${plural(places, 'place')} here.` : ''}${byCamera ? '' : ' In busy pictures a punch-in hides more.'}`}
    >
      {hideable > 0 && <ChoiceRow label="Hidden by" words="another camera glide" options={HIDING} property={choose} />}
      {byCamera ? (
        <SliderRow label="Stays" words="length duration" title="How long the other camera stays" min={2} max={10} limits={[2, 30]} step={0.5} digits={1} unit="s" neutral={4} property={stay} />
      ) : (
        <SliderRow label="Takes" words="length duration" title="How long the glide lasts" min={0.1} max={0.6} limits={[0.08, 1]} step={0.01} digits={2} unit="s" neutral={0.25} property={length} />
      )}
    </QuickJob>
  );
}

const EVERY = [{ value: '1', label: 'Every' }, { value: '2', label: '2nd' }, { value: '4', label: '4th' }];

function Beat({ why }: { why: string | undefined }) {
  const music = useSequence((s) => musicOf(s).length > 0);
  const [every, beats] = useSetting<string>('2');
  const [within, reach] = useSetting<number>(0.4);
  const work = async (signal: AbortSignal, on: string) => {
    await ensureBeats(signal);
    const done = run('snap_cuts_to_beat', { every: Number(every), within }, { on });
    if (!done) return false;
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
