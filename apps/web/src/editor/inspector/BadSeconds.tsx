/** A new shot for the seconds of a clip that went wrong. It goes on from the last good picture and arrives at the first good one. */
import { clipEnd, exactFps, flawIn, framesOf, guessFlaw, mendFor, sourceTimeAt, type Asset, type Clip, type Flaw, type Mend, type ModelInfo } from '@cutroom/core';
import { ArrowRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import type { Made, MakeRequest } from '../../ai/generate';
import { canMend, mendRequest, mendSettings, pace, sharpnessOf, wordsOf } from '../../ai/mends';
import { layMend, withPictures } from '../../ai/repair';
import { priceTag, Still, useModel, useStills } from '../../kit';
import { plural } from '../../lib/format';
import { toast } from '../../state/app';
import { getSequence, select, useProject, useSequence } from '../../state/project';
import { currentFrame, seek, useTransport } from '../../state/transport';
import { setView } from '../../state/view';
import { Button, Ends } from '../../ui';
import css from './badSeconds.module.css';
import { MakeForm } from './MakeForm';
import form from './making.module.css';
import { Group, openSection, Part } from './section';
import type { Task } from './WithAi';

const ID = 'ai.stretch';

/** Which part is bad, by clip. Kept while the app is open, because one looks at other clips in between. */
const useFlaws = create<Record<string, Flaw>>(() => ({}));

/** Marks the part somebody probably means, and brings them to the place where it is made again. */
export function markFlaw(clip: Clip): void {
  const seq = getSequence();
  useFlaws.setState({ [clip.id]: flawIn(clip, ...guessFlaw(clip, seq, currentFrame()), seq.fps) });
  select([clip.id]);
  setView({ rightTab: 'inspector' });
  openSection('ai');
  openSection(ID, true);
}

export function BadSeconds({ task: { title, words, about }, clip, asset }: { task: Task; clip: Clip; asset: Asset }) {
  const fits = useCallback((model: ModelInfo) => canMend(model, asset), [asset.width, asset.height]);
  const model = useModel('image-to-video', null, fits);
  return (
    <Group id={ID} title={title} words={words} about={about} summary={model ? priceTag(model) : undefined}>
      <Part className={form.form}>
        <p className={form.about}>{about} Drag its two ends until both pictures are good.</p>
        <Mending clip={clip} asset={asset} fits={fits} />
      </Part>
    </Group>
  );
}

function Mending({ clip, asset, fits }: { clip: Clip; asset: Asset; fits: (model: ModelInfo) => boolean }) {
  const seq = useSequence((s) => s);
  const assets = useProject((p) => p.assets);
  const [first] = useState(() => flawIn(clip, ...guessFlaw(clip, seq, currentFrame()), seq.fps));
  const flaw = useFlaws((s) => s[clip.id]) ?? first;
  const [from, to] = framesOf(clip, flaw, seq.fps);
  const mark = (next: readonly [number, number]) => useFlaws.setState({ [clip.id]: flawIn(clip, ...next, seq.fps) });
  const mend = useMemo(() => mendFor(seq, clip.id, from, to), [seq, clip.id, from, to]);
  const fitting = useCallback((model: ModelInfo) => (mend ? mendSettings(model, asset, mend, sharpnessOf(asset, seq)) : {}), [asset, mend, seq.width, seq.height]);
  const length = (to - from) / exactFps(seq.fps);
  const onMade = (made: Made, request: MakeRequest) => {
    if (!layMend(flaw, made, request)) toast(`"${request.name}" will be in your library.`, { tone: 'ai', detail: 'The clip it was made for is not on this timeline any more.' });
  };
  return (
    <>
      <Marked clip={clip} asset={asset} from={from} to={to} onChange={mark} />
      <GoodPictures asset={asset} mend={mend} />
      <MakeForm
        id={`stretch ${asset.id}`} target={`${clip.id} ${flaw.from.toFixed(3)}`} capability="image-to-video" fits={fits} omit={['seconds', 'aspect', 'audio']} start={{ prompt: wordsOf(asset, assets) }}
        words={{ label: 'What happens in these seconds', example: 'She puts the glass down and looks up.' }} fitting={fitting}
        missing={mend ? undefined : 'Leave at least one good picture before or after it'} complete={(request) => (mend ? { ...request, ...mendRequest(asset, mend) } : request)} note={(request) => mend && pace(request, mend)}
        {...(mend ? { prepare: withPictures(asset, mend) } : {})} action={`Make ${plural(Number(length.toFixed(1)), 'second')} again`} onMade={onMade}
      />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The stretch

const SECONDS = 6;
const TALL = 44;

/** What the strip shows: the stretch with room on both sides, or all of a short clip. */
function viewAround(clip: Clip, from: number, to: number, fps: number): [number, number] {
  const length = Math.min(clip.duration, Math.max(Math.round(SECONDS * exactFps(fps)), (to - from) * 3));
  const start = Math.max(clip.start, Math.min(clipEnd(clip) - length, Math.round((from + to - length) / 2)));
  return [start, start + length];
}

function Marked({ clip, asset, from, to, onChange }: { clip: Clip; asset: Asset; from: number; to: number; onChange: (next: readonly [number, number]) => void }) {
  const fps = useSequence((s) => s.fps);
  const canStart = useTransport((s) => s.frame >= clip.start && s.frame < clipEnd(clip));
  const canEnd = useTransport((s) => s.frame > clip.start && s.frame <= clipEnd(clip));
  const [dragging, setDragging] = useState(false);
  const [view, setView] = useState(() => viewAround(clip, from, to, fps));
  // It stands still during a drag, and moves on afterwards when an end has come close to its edge.
  useEffect(() => {
    if (dragging) return;
    const near = (view[1] - view[0]) * 0.05;
    const tight = (from < view[0] + near && view[0] > clip.start) || (to > view[1] - near && view[1] < clipEnd(clip));
    if (tight || view[0] < clip.start || view[1] > clipEnd(clip)) setView(viewAround(clip, from, to, fps));
  }, [dragging, from, to, clip.start, clip.duration]);
  const change = (next: [number, number]) => {
    setDragging(true);
    onChange(next);
    // The preview shows the picture that will be gone on from, or arrived at.
    seek(next[0] === from ? next[1] : Math.max(clip.start, next[0] - 1));
  };
  const here = (end: 0 | 1) => {
    const frame = currentFrame();
    onChange(end ? [Math.min(from, frame - 1), frame] : [frame, Math.max(to, frame + 1)]);
  };
  const away = 'The playhead is not on this clip.';
  const seconds = (frame: number) => `${((frame - clip.start) / exactFps(fps)).toFixed(2)} seconds into the clip`;
  return (
    <>
      <Ends value={[from, to]} min={view[0]} max={view[1]} onChange={change} onDone={() => setDragging(false)} labels={['Where it goes wrong', 'Where it is good again']} say={seconds}>
        <Strip clip={clip} asset={asset} from={view[0]} to={view[1]} />
        <Needle from={view[0]} to={view[1]} />
      </Ends>
      <div className={css.ends}>
        <Button size="sm" title={canStart ? 'It goes wrong at the playhead' : away} disabled={!canStart} onClick={() => here(0)}>Starts here</Button>
        <b>{((to - from) / exactFps(fps)).toFixed(2)} s</b>
        <Button size="sm" title={canEnd ? 'It is good again at the playhead' : away} disabled={!canEnd} onClick={() => here(1)}>Ends here</Button>
      </div>
    </>
  );
}

/** Where the playhead is. */
function Needle({ from, to }: { from: number; to: number }) {
  const at = useTransport((s) => (s.frame < from || s.frame > to ? null : (s.frame - from) / (to - from)));
  return at === null ? null : <i className={css.needle} style={{ left: `${at * 100}%` }} />;
}

/** Pictures of the clip as it plays, whatever its speed and its direction. */
function Strip({ clip, asset, from, to }: { clip: Clip; asset: Asset; from: number; to: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(300);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  const fps = useSequence((s) => s.fps);
  const wide = TALL * Math.min(2.4, Math.max(0.5, (asset.width || 16) / (asset.height || 9)));
  const count = Math.max(1, Math.round(width / wide));
  const times = useMemo(() => Array.from({ length: count }, (_, i) => sourceTimeAt(clip, from + ((i + 0.5) * (to - from)) / count - clip.start, fps)), [clip, from, to, count, fps]);
  const stills = useStills(asset, times, 160);
  return <div ref={box} className={css.strip}>{times.map((_, i) => <Still key={i} image={stills[i]} />)}</div>;
}

// ---------------------------------------------------------------------------------------------------------------------
// The two good pictures

function GoodPictures({ asset, mend }: { asset: Asset; mend: Mend | null }) {
  const times = mend ? [mend.first, ...(mend.last === null ? [] : [mend.last])] : [];
  const [first, last] = useStills(asset, times, 320);
  if (!mend) return null;
  const shape = { aspectRatio: `${asset.width || 16} / ${asset.height || 9}` };
  return (
    <div className={css.pictures}>
      <Picture label={mend.lead ? 'Goes on from' : 'Begins with'}><Still image={first} /></Picture>
      <ArrowRight size={14} />
      {mend.last === null ? <Picture label="Ends as it likes"><p style={shape}>This shot has no picture after it.</p></Picture> : <Picture label="Arrives at"><Still image={last} /></Picture>}
    </div>
  );
}

export const Picture = ({ label, children }: { label: string; children: ReactNode }) => <figure>{children}<figcaption>{label}</figcaption></figure>;
