/** Other words for the ones that are selected: typed here, spoken by a voice, and laid over the old ones. */
import { exactFps, findClip, runsOn, sentenceAround, type TimelineWord } from '@cutroom/core';
import { Mic, Play, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { fittingSettings } from '../../../ai/fitting';
import { makeMany, useModels, type Made } from '../../../ai/generate';
import { mouthsUnder, type Mouth } from '../../../ai/mouths';
import { layAnew, layMouth, mouthRequest, sayAnew, speaksAs, spokenBy, voiceFor, voiceRequest, type Anew, type VoiceChoice } from '../../../ai/repair';
import { MakeButton, ModelSelect, ModelSettings, NeedsKey, pickAsset, useModel } from '../../../kit';
import { showError, toast, useApp } from '../../../state/app';
import { perProject } from '../../../state/perProject';
import { getSequence, run, undo, useProject } from '../../../state/project';
import { quietJobs } from '../../../state/tasks';
import { getPlayer } from '../../../state/transport';
import { Button, Dialog, IconButton, Row, TextArea, Toggle } from '../../../ui';
import { openDub } from '../../dub/work';
import { Making } from '../../inspector/MakeForm';
import { active, follow, useStartedJob, whenMade } from '../../inspector/remake';
import { CopyVoice } from '../generate/CopyVoice';
import css from './differently.module.css';
import { textOf, type Span, type SpokenWord } from './text';

/** Whether other words are being written, or will be as soon as some are selected. */
export const useRewording = create<{ now: 'no' | 'waiting' | 'yes' }>(() => ({ now: 'no' }));
export const reword = (now: 'no' | 'waiting' | 'yes'): void => useRewording.setState({ now });

/** Stands where the form will be. That opens when the mouse or the shift key is let go, or else it would push the words away that are being selected. */
export function WaitForWords({ selected }: { selected: boolean }) {
  const already = useRef(selected);
  useEffect(() => {
    if (already.current) return reword('yes');
    if (!selected) return;
    const open = () => reword('yes');
    const key = (e: KeyboardEvent) => e.key === 'Shift' && open();
    addEventListener('pointerup', open);
    addEventListener('keyup', key);
    return () => {
      removeEventListener('pointerup', open);
      removeEventListener('keyup', key);
    };
  }, [selected]);
  return <div className={css.box}><Head title="Select the words that should be said differently" onClose={() => reword('no')} /></div>;
}

/** Who speaks for whom, as it was chosen here. Kept while the project is open. */
const useChoices = create<Record<string, VoiceChoice>>(() => ({}));
perProject(useChoices);

/** What was started last. It outlives the panel, because a voice takes a while. */
interface Last {
  anew: Anew;
  jobId: string;
  /** Set once the voice is on the timeline: its clip, and the pictures of whoever said the old words. */
  done?: { clipId: string; pictureIds: string[] };
}
const useLast = create<{ last: Last | null }>(() => ({ last: null }));
perProject(useLast);
const forget = (): void => useLast.setState({ last: null });

const undoing = { label: 'Undo', run: undo };
const about = (by: number): string =>
  by > 0.05 ? `It takes ${by.toFixed(1)} seconds longer, so everything behind it moved along.` : by < -0.05 ? `It is ${(-by).toFixed(1)} seconds shorter, and the gap is closed.` : 'It fits into the time of the old words.';

/** Lays the new words over the old ones as soon as the voice is there, whatever is on the screen by then. */
function speak(made: Made, anew: Anew): void {
  const { jobId } = made;
  // It says so itself when the words are in their place.
  quietJobs.add(jobId);
  useLast.setState({ last: { anew, jobId } });
  const isLast = () => useLast.getState().last?.jobId === jobId;
  whenMade(made, (voice) => {
    layAnew(anew, voice).then((done) => {
      if (isLast()) useLast.setState({ last: done && { anew, jobId, done: done.output } });
      const how = done && [about(done.output.by), !done.measured && 'How loud it is could not be measured, so listen to it.'].filter(Boolean).join(' ');
      if (how) toast(anew.speaker ? `${anew.speaker} says it differently now.` : 'It is said differently now.', { tone: 'ai', detail: how, action: undoing });
    }).catch((error) => {
      if (isLast()) forget();
      showError(error);
    });
  });
}

interface DifferentlyProps {
  words: SpokenWord[];
  span: Span;
  onClose: () => void;
  /** The voice is on its way and nothing is left to choose. */
  onStarted: () => void;
}

/** A line of a translated timeline is said again as a whole, which its own window is for. */
export function Differently(props: DifferentlyProps) {
  const { words, span, onClose } = props;
  const { clipId } = (words as TimelineWord[])[span.from]!;
  const translated = Boolean(findClip(getSequence(), clipId)?.clip.line);
  useEffect(() => {
    if (!translated) return;
    onClose();
    openDub({ clipId });
  }, [translated]);
  return translated ? null : <OtherWords {...props} />;
}

function OtherWords({ words, span, onClose, onStarted }: DifferentlyProps) {
  const project = useProject((p) => p);
  const spoken = words as TimelineWord[];
  const { speaker, assetId } = words[span.from]!;
  /** Null: nothing was changed yet, so the old words stand there. */
  const [typed, setTyped] = useState<string | null>(null);
  const [whole, setWhole] = useState<boolean | null>(null);
  const [copying, setCopying] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const chosen = useChoices((s) => s[speaker ?? '']);
  const models = useModels('voiceover');
  const choice = useMemo(() => chosen ?? voiceFor(project, speaker), [chosen, project.assets, project.voices, models, speaker]);
  const model = useModel('voiceover', choice?.modelId ?? null);
  const copies = useModels('clone-voice').length > 0;
  useEffect(() => field.current?.select(), []);
  const choose = (modelId: string, params: VoiceChoice['params']) => useChoices.setState({ [speaker ?? '']: { modelId, params } });

  const old = textOf(words, span);
  const text = typed ?? old;
  const sentence = sentenceAround(words, span);
  const alone = sentence.from === span.from && sentence.to === span.to;
  const around = !alone && (whole ?? runsOn(words, span));
  const anew = text.trim() ? sayAnew(spoken, span, text, around) : null;
  if (!model) return <div className={css.box}><Head onClose={onClose} /><NeedsKey capability="voiceover" /></div>;
  const params = choice?.modelId === model.id ? choice.params : fittingSettings(model);
  const parts = copying && spokenBy(project, assetId, speaker);
  return (
    <div className={css.box} role="group" aria-label="Say it differently" onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') onClose(); }}>
      <Head onClose={onClose} />
      <TextArea ref={field} rows={2} aria-label="What should be said instead" value={text} onChange={(e) => setTyped(e.target.value)} />
      {!alone && <Toggle checked={around} onChange={setWhole} label="Speak the whole sentence" about={around && anew ? `"${anew.text}"` : 'A few words alone can sound cut in.'} />}
      <div className={css.rows}>
        <ModelSettings model={model} values={params} omit={model.params.map((p) => p.key).filter((key) => key !== 'voiceId')} onChange={(next) => choose(model.id, next as VoiceChoice['params'])} />
        <Row label="Model"><ModelSelect capability="voiceover" value={model.id} onChange={(id) => choose(id, fittingSettings(models.find((m) => m.id === id)!))} /></Row>
      </div>
      {copies && <button type="button" className={css.copy} onClick={() => setCopying(true)}><Mic size={12} />{speaker ? `Copy the voice of ${speaker}` : 'Copy this voice'}</button>}
      <div className={css.go}>
        <MakeButton block request={anew && voiceRequest(anew, { modelId: model.id, params })} why={anew ? undefined : 'Write what should be said first'} onMade={(made) => { speak(made, anew!); onStarted(); }}>Say it</MakeButton>
      </div>
      {copying && (
        <Dialog open onClose={() => setCopying(false)} title={speaker ? `Copy the voice of ${speaker}` : 'Copy this voice'} width={420}>
          <CopyVoice
            start={{ name: speaker ?? '', recordings: [assetId], ...(parts ? { parts: { [assetId]: parts } } : {}) }} onCopied={(voice) => {
              const speaks = speaksAs(voice);
              if (speaks) choose(speaks.modelId, speaks.params);
              setCopying(false);
              toast(`The voice "${voice.name}" is ready.`, { tone: 'ai', detail: 'It is chosen for these words.' });
            }}
          />
        </Dialog>
      )}
    </div>
  );
}

const Head = ({ onClose, title = 'Say it differently' }: { onClose: () => void; title?: string }) => (
  <header><b>{title}</b><IconButton size="sm" label="Close" shortcut="esc" icon={<X size={12} />} onClick={onClose} /></header>
);

// ---------------------------------------------------------------------------------------------------------------------
// Afterwards

/** The words that are on their way, and what can be done about the mouth once they are there. `children` stand here when there is neither. */
export function Respoken({ children }: { children: ReactNode }) {
  const last = useLast((s) => s.last);
  const project = useProject((p) => p);
  const job = useApp((s) => (last ? s.jobs[last.jobId] : undefined));
  if (!last) return children;
  if (last.done) {
    const mouths = findClip(getSequence(), last.done.clipId) ? mouthsUnder(project, last.done.clipId, last.done.pictureIds) : [];
    return mouths.length ? <OldMouth key={last.jobId} mouths={mouths} /> : children;
  }
  // Until the browser hears that it started, and while it is being fitted in.
  if (job && !active(job) && job.status !== 'done') return children;
  return (
    <div className={css.box}>
      <p className={css.quote}>"{last.anew.text}"</p>
      {job && active(job) ? <Making job={job} /> : <p className={css.quiet}>Fitting it in</p>}
    </div>
  );
}

function OldMouth({ mouths }: { mouths: Mouth[] }) {
  const key = `${mouths[0]!.voiceId} mouth`;
  const [start, end] = [mouths[0]!.at, Math.max(...mouths.map((m) => m.at + m.duration))];
  const job = useStartedJob(key);
  const models = useModels('lipsync');
  const lay = (mouth: Mouth) => (made: Made) => {
    quietJobs.add(made.jobId);
    follow(key, made.jobId);
    whenMade(made, (footage) => {
      if (layMouth(mouth, footage)) toast('The mouth says the new words now.', { tone: 'ai', detail: 'The original is underneath.', action: undoing });
      else toast(`"${footage.name}" is in your library.`, { tone: 'ai', detail: 'The clips it was made for are gone, so it was not laid over them.' });
      forget();
    });
  };
  const several = async () => {
    const started = await makeMany('Match the mouth', mouths.map((mouth) => mouthRequest(mouth)));
    started?.forEach((s, i) => (s.status === 'fulfilled' ? lay(mouths[i]!)(s.value) : showError(s.reason)));
  };
  const cover = async () => {
    const assetId = await pickAsset({ title: 'What should be seen instead', kinds: ['video', 'image'], role: 'broll' });
    if (assetId && run('add_clip', { assetId, at: start, duration: end - start, part: 'picture', role: 'broll', fit: 'cover' })) forget();
  };
  const watch = () => {
    const fps = exactFps(getSequence().fps);
    getPlayer()?.play({ from: Math.round(start * fps), to: Math.round(end * fps) });
  };
  return (
    <div className={css.box} role="group" aria-label="The mouth">
      <Head title="The mouth still says the old words" onClose={forget} />
      {job ? <Making job={job} /> : (
        <div className={css.offers}>
          <Button size="sm" onClick={() => void cover()}>Cover it with b-roll</Button>
          {!models.some((m) => m.available) ? models.length > 0 && <NeedsKey capability="lipsync">Matching the mouth needs a key.</NeedsKey>
            : mouths.length === 1 ? <MakeButton size="sm" variant="aiSoft" request={mouthRequest(mouths[0]!)} onMade={lay(mouths[0]!)}>Match the mouth</MakeButton>
            : <Button size="sm" variant="aiSoft" onClick={() => void several().catch(showError)}>Match the mouth in {mouths.length} shots</Button>}
          <Button size="sm" variant="ghost" icon={<Play size={11} fill="currentColor" />} onClick={watch}>Play</Button>
        </div>
      )}
    </div>
  );
}
