/** A new shot after a clip, up to the next one or for as long as wanted, and the pictures that a transition lacks. */
import { blendAfter, exactFps, findClip, handles, heldIn, mainTrack, touching, type Asset, type Clip, type ModelInfo, type Wish } from '@cutroom/core';
import { ArrowRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import type { Made, MakeRequest } from '../../ai/generate';
import { pace, wordsOf } from '../../ai/mends';
import { canFilm, endsOf, layNext, nextFrom, nextRequest, nextSettings, withEnds, type Next } from '../../ai/onward';
import { priceTag, Still, useModel } from '../../kit';
import { plural } from '../../lib/format';
import { toast } from '../../state/app';
import { run, select, useProject, useSequence } from '../../state/project';
import { setView } from '../../state/view';
import { Button, Row, Segmented, SliderNumber } from '../../ui';
import pictures from './badSeconds.module.css';
import { Picture } from './BadSeconds';
import { isMedia } from './clips';
import { MakeForm, type Words } from './MakeForm';
import css from './making.module.css';
import { whenMade } from './remake';
import { Group, openSection, Part } from './section';

const ID = 'ai.next';

interface Choice {
  arrives: boolean;
  seconds: number;
  way: 'room' | 'cover';
}

/** What was chosen, by clip. Kept while the app is open, because one looks at other clips in between. */
const useChoices = create<Record<string, Partial<Choice>>>(() => ({}));

/** Brings somebody to the place where a shot after this clip is made. */
export function askNext(clip: Clip, arrives: boolean): void {
  useChoices.setState((s) => ({ [clip.id]: { ...s[clip.id], arrives } }));
  select([clip.id]);
  setView({ rightTab: 'inspector' });
  openSection('ai');
  openSection(ID, true);
}

const ABOUT = 'Goes on from the last picture of this clip, up to the first one of the next clip or for as long as you like.';

export function NextShot({ clip }: { clip: Clip }) {
  const model = useModel('image-to-video', null);
  return (
    <Group
      id={ID} title="Film on from here" about={ABOUT} summary={model ? priceTag(model) : undefined}
      words="new shot between two clips in between longer extend lengthen generative extend continue transition morph bridge last frame first frame"
    >
      <Part className={css.form}>
        <p className={css.about}>{ABOUT}</p>
        <Asking clip={clip} />
      </Part>
    </Group>
  );
}

const ENDS = [{ value: 'next', label: 'At the next clip' }, { value: 'open', label: 'As it likes' }] as const;
const PLACES = [{ value: 'room', label: 'Make room', title: 'Everything behind it moves back' }, { value: 'cover', label: 'Lie over it', title: 'It covers what is there, and nothing moves' }] as const;

const ARRIVING: Words = {
  label: 'What happens on the way', example: 'The camera glides from the desk to the window.',
  ideas: [
    ['One move', 'One continuous camera move from the first picture to the last, without a cut.'],
    ['Whip', 'The camera whips quickly to the side and comes to rest on the last picture.'],
    ['Change', 'What is seen in the first picture turns smoothly into what is seen in the last.'],
  ],
};
const GOING_ON: Words = {
  label: 'What goes on happening', example: 'She keeps walking, and the camera follows her.',
  ideas: [['Hold', 'Everything goes on calmly as it was. The camera stands still.'], ['Move in', 'Everything goes on as it was while the camera moves in slowly.'], ['Pull back', 'Everything goes on as it was while the camera pulls back slowly.']],
};

const lengthOf = ({ plan }: Next): string => plural(Number(plan.duration.toFixed(1)), 'second');

function Asking({ clip }: { clip: Clip }) {
  const seq = useSequence((s) => s);
  const asset = useProject((p) => p.assets[clip.assetId ?? '']);
  const chosen = useChoices((s) => s[clip.id]);
  const { track, index } = findClip(seq, clip.id)!;
  const after = touching(track, clip);
  const later = track.clips[index + 1];
  const main = mainTrack(seq)?.id === track.id;
  const choice: Choice = { arrives: true, seconds: 2, way: 'room', ...chosen };
  const change = (next: Partial<Choice>) => useChoices.setState({ [clip.id]: { ...chosen, ...next } });
  const { seconds } = choice;
  const arrives = choice.arrives && !!after;
  // Clips on other tracks are timed to what lies below them, so nothing moves there.
  const way = main ? choice.way : 'cover';
  const wish = useMemo((): Wish => ({ way, seconds, arrives }), [way, seconds, arrives]);
  return (
    <Filming
      clip={clip} wish={wish} words={arrives ? ARRIVING : GOING_ON} target={arrives ? 'next' : 'open'}
      action={(next) => (arrives ? `Make ${lengthOf(next)} in between` : `Make it ${lengthOf(next)} longer`)}
    >
      {after && <Row label="It ends"><Segmented label="It ends" value={arrives ? 'next' : 'open'} options={ENDS} onChange={(value) => change({ arrives: value === 'next' })} /></Row>}
      <Row label="Length"><SliderNumber label="Length" min={0.5} max={10} step={0.1} digits={1} unit="s" value={seconds} onChange={(value) => change({ seconds: value })} /></Row>
      {main && later && <Row label="Its place"><Segmented label="Its place" value={way} options={PLACES} onChange={(value) => change({ way: value })} /></Row>}
      {!arrives && <Unused clip={clip} asset={asset} seconds={seconds} main={main} />}
    </Filming>
  );
}

/** Footage that is there already is better than new, and costs nothing. */
function Unused({ clip, asset, seconds, main }: { clip: Clip; asset: Asset | undefined; seconds: number; main: boolean }) {
  const fps = useSequence((s) => s.fps);
  const { tail } = handles(clip, asset, fps);
  const left = tail / exactFps(fps);
  if (!Number.isFinite(tail) || left < 0.2) return null;
  const use = Math.min(left, seconds);
  return (
    <p className={css.why}>
      The recording itself goes on for {plural(Number(left.toFixed(1)), 'second')} after this clip.{' '}
      <Button size="sm" title="Makes the clip longer with what was recorded. Costs nothing." onClick={() => run('trim_clip', { clipId: clip.id, endBy: use, ripple: main ? 'all' : 'none' })}>Use {use.toFixed(1)} s of that</Button>
    </p>
  );
}

interface FilmingProps {
  clip: Clip;
  wish: Wish;
  words: Words;
  /** Tells what is asked for apart, so that the words for the one do not stand in the other. */
  target: string;
  action: (next: Next) => string;
  children?: ReactNode;
}

function Filming({ clip, wish, words, target, action, children }: FilmingProps) {
  const project = useProject((p) => p);
  const seq = useSequence((s) => s);
  const next = useMemo(() => nextFrom(project, seq, clip.id, wish), [project.assets, seq, clip.id, wish]);
  const { width, height } = next?.shape ?? seq;
  const arrives = !!next?.to;
  const fits = useCallback((model: ModelInfo) => canFilm(model, { to: arrives ? clip : null, shape: { width, height } }), [arrives, width, height]);
  const fitting = useCallback((model: ModelInfo) => (next ? nextSettings(model, next, seq) : {}), [next, seq.width, seq.height]);
  const footage = project.assets[clip.assetId ?? ''];
  const onMade = (made: Made, request: MakeRequest) => {
    const missed = () => toast(`"${request.name}" will be in your library.`, { tone: 'ai', detail: 'The clip it was made for is not there any more, or its cut has changed.' });
    if (!next) return;
    if (wish.way !== 'blend') return void (layNext(next, made, request) ?? missed());
    whenMade(made, (asset) => void (layNext(next, { jobId: made.jobId, asset }, request) ?? missed()));
  };
  return (
    <>
      {next && <Ends next={next} />}
      <MakeForm
        id={`${target} ${clip.assetId ?? clip.id}`} target={`${clip.id} ${target}`} capability="image-to-video" fits={fits} omit={['seconds', 'aspect', ...(wish.way === 'room' ? [] : ['audio'])]} words={words} fitting={fitting}
        start={{ prompt: (!arrives && footage && wordsOf(footage, project.assets)) || words.ideas![0]![1] }}
        missing={next ? undefined : 'There is no picture left to go on from'} complete={(request) => (next ? { ...request, ...nextRequest(next, project.assets) } : request)} note={(request) => next && pace(request, next.plan)}
        {...(next ? { prepare: withEnds(next) } : {})} action={next ? action(next) : 'Make it'} onMade={onMade}
      >
        {children}
      </MakeForm>
    </>
  );
}

/** Long enough that dragging a length does not draw a picture for every step. */
const SETTLED = 200;

function Ends({ next }: { next: Next }) {
  const [images, setImages] = useState<ImageData[]>([]);
  useEffect(() => {
    const stop = new AbortController();
    const timer = setTimeout(() => endsOf(next, 320, stop.signal).then((made) => stop.signal.aborted || setImages(made), () => stop.signal.aborted || setImages([])), images.length ? SETTLED : 0);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [next]);
  const [first, last] = images;
  return (
    <div className={pictures.pictures}>
      <Picture label="Goes on from"><Still image={first} /></Picture>
      <ArrowRight size={14} />
      {next.to ? <Picture label="Arrives at"><Still image={last} /></Picture> : (
        <Picture label={next.wish.way === 'blend' ? 'Blends into the next clip' : 'Ends as it likes'}><p style={{ aspectRatio: `${next.shape.width} / ${next.shape.height}` }}>{lengthOf(next)} more</p></Picture>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Transitions that have run out of pictures

const BLEND: Wish = { way: 'blend' };

/** Says which clip stands still in the transition at its start, and offers a shorter clip or new pictures. */
export function StandsStill({ clip }: { clip: Clip }) {
  const seq = useSequence((s) => s);
  const assets = useProject((p) => p.assets);
  const { track, index } = findClip(seq, clip.id)!;
  const before = track.clips[index - 1];
  const window = before && blendAfter(track, before);
  if (!window) return null;
  const held = heldIn(window, { assets }, seq.fps);
  const main = mainTrack(seq)?.id === track.id;
  return (
    <>
      {held.before > 0 && <Held clip={before} frames={held.before} main={main} end />}
      {held.after > 0 && <Held clip={clip} frames={held.after} main={main} />}
    </>
  );
}

function Held({ clip, frames, main, end = false }: { clip: Clip; frames: number; main: boolean; end?: boolean }) {
  const fps = exactFps(useSequence((s) => s.fps));
  const by = frames / fps;
  return (
    <>
      <Part words="frozen held frame stands still missing pictures handles trim" className={css.form}>
        <p className={css.why}>“{clip.name}” has nothing more to show {end ? 'after its end' : 'before its start'}, so its {end ? 'last' : 'first'} picture stands still for {by.toFixed(2)} s of this transition.</p>
        <Button size="sm" title="The transition then plays pictures that are there. The video gets shorter by as much." disabled={clip.duration <= frames + 1} onClick={() => run('trim_clip', { clipId: clip.id, ...(end ? { endBy: -by } : { startBy: by }), ripple: main ? 'all' : 'track' })}>
          Cut {plural(frames, 'frame')} off its {end ? 'end' : 'start'}
        </Button>
      </Part>
      {end && isMedia(clip) && (
        <Group id="cut.film" ai title="Film the missing pictures" words="generate extend handles go on" about="The last picture goes on moving, so that the transition has something to blend from. No time changes.">
          <Part className={css.form}><Filming clip={clip} wish={BLEND} words={GOING_ON} target="blend" action={() => 'Film them'} /></Part>
        </Group>
      )}
    </>
  );
}
