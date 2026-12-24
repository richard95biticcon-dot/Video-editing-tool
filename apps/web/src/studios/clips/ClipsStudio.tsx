import { Check, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, type ReactNode } from 'react';
import { useLevels, watchLevels } from '../../ai/levels';
import { useShots } from '../../ai/shots';
import { usePeopleKnown } from '../../ai/who';
import { allOf, clock, plural } from '../../lib/format';
import { getProject, useProject } from '../../state/project';
import { openExport } from '../../state/view';
import { Button } from '../../ui';
import { AskAgain } from './Again';
import { secondsToRead, useCut } from './cuts';
import { findMoments, useSearch } from './find';
import { useClaude } from './MomentList';
import { madeClips } from './made';
import { MomentsStep } from './MomentsStep';
import { ReviewStep } from './ReviewStep';
import { SourceStep } from './SourceStep';
import { goTo, useSource, useSpoken, type Step } from './state';
import { MakeClips, StyleStep } from './StyleStep';
import css from './studio.module.css';

export function ClipsStudio() {
  const step = useProject((p) => p.clip.step);
  const source = useSource();
  const cut = useCut();
  const heard = source?.hasTranscript ? [source.id] : [];
  useShots(cut && source?.hasTranscript ? [...new Set(cut.shots.map((s) => s.assetId))] : heard);
  useLevels(heard);
  useEffect(watchLevels, []);
  usePeopleKnown(source, useSpoken(source));
  return (
    <div className={css.studio}>
      <Path step={step} />
      {step === 'source' && <SourceStep />}
      {step === 'moments' && <MomentsStep />}
      {step === 'style' && <StyleStep />}
      {step === 'review' && <ReviewStep />}
      <AskAgain />
    </div>
  );
}

const count = (n: number, word: string): string => (n ? `${n} ${word}` : '');

/** The four steps, free to jump between, each with where it stands. */
function Path({ step }: { step: Step }) {
  const source = useSource();
  const cut = useCut();
  const candidates = useProject((p) => p.clip.candidates);
  const { aspect, layout } = useProject((p) => p.clip.recipe);
  const found = candidates.filter((c) => c.assetId === source?.id && c.status !== 'rejected');
  const kept = candidates.filter((c) => c.status === 'kept').length;
  const sequences = useProject((p) => p.sequences);
  const clips = useMemo(() => madeClips(getProject()), [candidates, sequences]);
  const made = clips.length;
  const files = clips.flatMap((m) => [m.sequence.id, ...m.versions.map((v) => v.id)]);
  const steps: { id: Step; label: string; state: string; done: boolean }[] = [
    { id: 'source', label: 'Source', state: source ? `${cut ? cut.seq.name : source.name.replace(/\.[^.]+$/, '')}, ${clock(secondsToRead(source, cut))}` : 'Pick a long video', done: !!source?.hasTranscript },
    { id: 'moments', label: 'Moments', state: [count(found.length, 'found'), count(kept, 'kept')].filter(Boolean).join(', ') || 'What is worth posting', done: kept + made > 0 },
    { id: 'style', label: 'Style', state: `${aspect}, ${source?.kind === 'audio' && !cut?.shots.length ? 'sound only' : LAYOUT[layout]}`, done: made > 0 },
    { id: 'review', label: 'Clips', state: [count(made, 'made'), files.length > made && plural(files.length - made, 'more version')].filter(Boolean).join(', ') || 'Finished clips', done: false },
  ];
  return (
    <nav className={css.path} aria-label="Steps">
      <ol>
        {steps.map((s, i) => (
          <li key={s.id}>
            {i > 0 && <ChevronRight size={14} className={css.arrow} />}
            <button type="button" aria-current={s.id === step ? 'step' : undefined} data-done={s.done || undefined} onClick={() => goTo(s.id)}>
              <i>{s.done && s.id !== step ? <Check size={12} strokeWidth={3} /> : i + 1}</i>
              <span><b>{s.label}</b><small title={s.state}>{s.state}</small></span>
            </button>
          </li>
        ))}
      </ol>
      <Next step={step} kept={kept} files={files} />
    </nav>
  );
}

const LAYOUT = { follow: 'follows the speaker', fill: 'filled', blur: 'blurred edges', split: 'split screen', screen: 'camera and screen', letterbox: 'bars' };

/** What to do next, always in the same corner. */
function Next({ step, kept, files }: { step: Step; kept: number; files: string[] }): ReactNode {
  const source = useSource();
  const claude = useClaude();
  const searching = useSearch((s) => s.now !== null);
  const found = useProject((p) => p.clip.candidates.some((c) => c.assetId === source?.id));
  if (step === 'source') {
    if (!source?.hasTranscript) return null;
    return <Button variant="primary" onClick={() => {
      goTo('moments');
      if (!found && !searching && !claude) void findMoments(source.id, { by: 'local' });
    }}>{found ? 'To the moments' : 'Find moments'}</Button>;
  }
  if (step === 'moments' && !kept && files.length) return <Button variant="primary" onClick={() => goTo('review')}>To the clips</Button>;
  if (step === 'moments') return <Button variant="primary" disabled={!kept} title={kept ? undefined : 'Keep at least one moment first'} onClick={() => goTo('style')}>{kept ? `Style ${kept === 1 ? 'the clip' : `${kept} clips`}` : 'Style'}</Button>;
  if (step === 'style') return <MakeClips count={kept} />;
  if (!files.length) return null;
  return <Button variant="primary" onClick={() => openExport(files)}>{files.length === 1 ? 'Export the clip' : `Export ${allOf(files.length)}`}</Button>;
}
