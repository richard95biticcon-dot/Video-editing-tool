import { clicksIn, clicksText, clipEnd, clipSource, exactFps, picturesClicked, positionOfSourceTime, sourceTimeAt, type Asset, type Click, type Clip, type Range } from '@cutroom/core';
import { X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { parsePoints } from '../../ai/generate';
import { Still, Thumb, useStills } from '../../kit';
import { clock } from '../../lib/format';
import { selecting, type Selecting } from '../../local';
import { useSequence } from '../../state/project';
import { seek, useTransport } from '../../state/transport';
import { Button } from '../../ui';
import css from './making.module.css';

/** All of it has to be seen at once, also in a small window. */
const TALLEST = 'min(300px, 30vh)';

/** Whether something is clicked on that is meant, in every picture with clicks. */
export function hasClicks(points: string): boolean {
  const pictures = picturesClicked(points);
  return pictures.length > 0 && pictures.every(({ clicks }) => clicks.some((c) => c.meant));
}

/** Where a film is shown, so that the picture at the playhead is the one to click on. Elsewhere it is the first one of the first of these clips. */
export interface Shown {
  clips: readonly Clip[];
  /** Only pictures from this part of the file will do. */
  part?: Range | undefined;
  /** What was cut out of it before, to see where that went wrong. */
  now?: Asset | undefined;
}

interface PointsProps {
  asset: Asset;
  /** Where somebody clicked, as a model reads it. In a film that can be in several of its pictures. */
  value: string;
  onChange: (next: string) => void;
  shown?: Shown | undefined;
  /** Second of a film whose picture is shown instead. There a click means what should go, and not what should stay. */
  goesAt?: number | undefined;
  /** Shows what the clicks mean, which works for what is cut out in this browser. */
  look?: boolean;
}

/** A picture to click on: what is meant, and with Alt or the right button what is not. */
export function Points({ asset, value, onChange, shown, goesAt, look = false }: PointsProps) {
  const goes = goesAt !== undefined;
  const film = asset.kind === 'video' && !goes;
  const { at, goTo, timeOf } = useMoment(shown);
  const pictures = picturesClicked(value);
  const here = film ? pictures.find((p) => Math.abs((p.at ?? 0) - at) < 0.5 / (asset.fps || 30)) : pictures[0];
  const clicks = here?.clicks ?? [];
  const { cover, told, wrong } = useLook(look ? asset : null, at, clicksText(here ? [{ at: null, clicks }] : []));
  const ratio = (asset.width || 1) / (asset.height || 1);
  const set = (next: Click[]) => onChange(clicksText(film ? [...pictures.filter((p) => p !== here), { at: here?.at ?? at, clicks: next }].sort((a, b) => a.at! - b.at!) : [{ at: null, clicks: next }]));
  const click = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    set([...clicks, { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height, meant: !(event.altKey || event.type === 'contextmenu') }]);
  };
  const again = shown?.now && !here;
  return (
    <>
      <div className={css.points} data-dim={again || undefined} style={{ aspectRatio: ratio, maxWidth: `calc(${TALLEST} * ${ratio})` }} onClick={click} onContextMenu={click}>
        {asset.kind === 'video' ? <Moment asset={asset} at={goesAt ?? at} /> : <Thumb asset={asset} fit="contain" badge={false} scrub={false} />}
        {again && <Moment asset={shown.now!} at={at} className={css.now} />}
        {cover && <Cover cover={cover} />}
        {clicks.map((p, i) => <i key={i} data-out={p.meant === goes || undefined} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }} />)}
      </div>
      {film && pictures.length > 0 && (
        <div className={css.pictures}>
          {pictures.map((p) => (
            <span key={p.at} data-on={p === here || undefined}>
              <button type="button" title="Goes to this picture" onClick={() => goTo(p.at ?? 0)}>{timeOf(p.at ?? 0)}</button>
              <button type="button" aria-label={`Forget the clicks at ${timeOf(p.at ?? 0)}`} title="Forgets these clicks" onClick={() => onChange(clicksText(pictures.filter((other) => other !== p)))}><X size={11} /></button>
            </span>
          ))}
        </div>
      )}
      <p className={css.why} role={wrong ? 'alert' : 'status'}>
        {wrong ?? told ?? hint({ goes, film, here: clicks.length > 0, some: pictures.length > 0, again: !!shown?.now })}{' '}
        {!film && value && <Button size="sm" variant="ghost" icon={<X size={12} />} onClick={() => onChange('')}>Start again</Button>}
      </p>
    </>
  );
}

function hint({ goes, film, here, some, again }: { goes: boolean; film: boolean; here: boolean; some: boolean; again: boolean }): string {
  if (goes) return here ? 'Alt+click on what should stay.' : 'Click on what should go. This is the first picture of the clip.';
  if (here) return `Click on what is missing, and Alt+click on what should go.${film ? ' Where it goes wrong later, move the playhead there and click again.' : ''}`;
  if (again) return 'Move the playhead to where it goes wrong, and click there on what should stay.';
  return some ? 'Click here too if it goes wrong in this picture.' : `Click on what should stay.${film ? ' Move the playhead for another picture.' : ''}`;
}

/** Second of the file that the playhead is on. It waits until the film stands still. */
function useMoment(shown: Shown | undefined): { at: number; goTo: (at: number) => void; timeOf: (at: number) => string } {
  const fps = exactFps(useSequence((s) => s.fps));
  const still = useTransport((s) => (s.playing ? null : s.frame));
  const frame = useRef(still);
  frame.current = still ?? frame.current;
  if (!shown) return { at: 0, goTo: () => {}, timeOf: clock };
  const { clips, part } = shown;
  const now = frame.current ?? -1;
  const under = clips.find((c) => now >= c.start && now < clipEnd(c));
  const clip = under ?? clips[0]!;
  const at = sourceTimeAt(clip, under ? now - under.start : 0, fps);
  const frameOf = (second: number) => {
    const holder = clips.find((c) => second >= clipSource(c, fps).start && second < clipSource(c, fps).end) ?? clip;
    return Math.min(clipEnd(holder) - 1, Math.floor(positionOfSourceTime(holder, second, fps) + 1e-6));
  };
  return {
    at: part ? Math.min(Math.max(at, part.start), Math.max(part.start, part.end - 0.5 / fps)) : at,
    goTo: (second) => seek(frameOf(second)),
    timeOf: (second) => `${clock(Math.floor(frameOf(second) / fps))}.${Math.floor(((frameOf(second) / fps) % 1) * 10)}`,
  };
}

function Moment({ asset, at, className }: { asset: Asset; at: number; className?: string | undefined }) {
  const [still] = useStills(asset, useMemo(() => [at], [at]), 640);
  return <Still image={still} className={className} />;
}

/** What goes, darkened. */
function Cover({ cover }: { cover: ImageBitmap }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!;
    [c.width, c.height] = [cover.width, cover.height];
    c.getContext('2d')!.drawImage(cover, 0, 0);
  }, [cover]);
  return <canvas ref={canvas} className={css.cover} />;
}

interface Look {
  cover?: ImageBitmap | undefined;
  /** What it is doing. */
  told?: string | undefined;
  wrong?: string | undefined;
}

/** What the clicks in a picture stand for. The model stays in memory until the form is gone, so that the next click is answered sooner. */
function useLook(asset: Asset | null, at: number, points: string): Look {
  const [look, setLook] = useState<Look>({});
  const eyes = useRef<Selecting | null>(null);
  useEffect(() => () => {
    eyes.current?.end();
    eyes.current = null;
  }, [asset?.id]);
  const picture = useRef(at);
  useEffect(() => {
    const same = picture.current === at;
    picture.current = at;
    if (!asset || !clicksIn(points).some((c) => c.meant)) return setLook({});
    let asked = true;
    const tell = (next: Look) => asked && setLook((last) => ({ cover: last.cover, ...next }));
    setLook((last) => ({ cover: same ? last.cover : undefined, told: 'Looking…' }));
    eyes.current ??= selecting(asset);
    eyes.current.look({ at, points: parsePoints(points) }, (told) => tell({ told })).then((cover) => cover && tell({ cover }), (error: Error) => tell({ cover: undefined, wrong: error.message }));
    return () => {
      asked = false;
    };
  }, [asset?.id, points, points && at]);
  return look;
}
