/** The two pictures in the window for cutting to music: the song with the part of it that is heard, and what would be on the timeline. */
import { clipEnd, makeClip, type Asset, type Project, type Track } from '@cutroom/core';
import { useMemo, useRef, type PointerEvent } from 'react';
import { clock, speedText } from '../../lib/format';
import { dragPointer } from '../../lib/pointer';
import { useSize } from '../panels/parts';
import { ClipPicture } from '../timeline/ClipPicture';
import css from './montage.module.css';
import { nearestBar, type Plan } from './plan';

/** Any rate would do for a song that is only drawn. */
const FPS = 30;

/** Dragging the part chooses another one, which begins on a bar. */
export function SongPart({ asset, part, onFrom }: { asset: Asset; part: { from: number; to: number } | null; onFrom: (second: number) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const { width, height } = useSize(root);
  const { duration } = asset;
  const clip = useMemo(() => makeClip('audio', { id: asset.id, assetId: asset.id, start: 0, duration: Math.max(1, Math.round(duration * FPS)) }), [asset.id, duration]);
  const share = (second: number) => `${(100 * second) / duration}%`;
  const length = part ? part.to - part.from : 0;
  const go = (second: number) => onFrom(nearestBar(asset, Math.min(duration - length, Math.max(0, second))));
  const press = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const box = root.current!.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * duration;
    const held = part && at >= part.from && at <= part.to ? part.from : at;
    if (held === at) go(at);
    dragPointer(event, { move: ({ dx }) => go(held + (dx / box.width) * duration), cancel: () => part && onFrom(part.from) });
  };
  return (
    <div ref={root} className={css.song} title="The lit part is heard. Drag it to take another one." onPointerDown={press}>
      {width > 0 && <ClipPicture clip={clip} asset={asset} fps={FPS} ppf={width / clip.duration} height={height} from={0} to={width} />}
      {part && (
        <>
          <i className={css.dim} style={{ left: 0, width: share(part.from) }} />
          <i className={css.dim} style={{ left: share(part.to), right: 0 }} />
          <i className={css.part} style={{ left: share(part.from), width: share(length) }}><small>{clock(part.from)} – {clock(part.to)}</small></i>
        </>
      )}
    </div>
  );
}

const [SHOTS, MUSIC] = [46, 30];

/** The shots as long as they are seen, over the music with its beats. */
export function PlanStrip({ plan: { cuts, start, end, fps, main, music }, assets }: { plan: Plan; assets: Project['assets'] }) {
  const root = useRef<HTMLDivElement>(null);
  const { width } = useSize(root);
  const ppf = width / (end - start);
  const cutOf = useMemo(() => new Map(cuts.map((cut) => [cut.clipId, cut])), [cuts]);
  const lane = ({ clips }: Track, height: number) => clips.filter((c) => c.start < end && clipEnd(c) > start).map((clip) => {
    const [x, w] = [(clip.start - start) * ppf, clip.duration * ppf];
    const [from, to] = [Math.max(0, -x), Math.min(w, width - x)];
    const asset = assets[clip.assetId ?? ''];
    const cut = cutOf.get(clip.id);
    const slow = cut && asset?.kind === 'video' && cut.speed < 1 ? `, slow motion at ${speedText(cut.speed)}` : '';
    return (
      <span key={clip.id} style={{ left: x, width: w }} title={cut && `${asset?.name}: ${cut.seconds.toFixed(1)} s${asset?.kind === 'video' ? ` from ${clock(cut.from)} on` : ''}${slow}`}>
        {asset && to > from && <ClipPicture clip={clip} asset={asset} fps={fps} ppf={ppf} height={height} from={from} to={to} />}
        {cut && w > 18 && <b>{cut.shot + 1}</b>}
      </span>
    );
  });
  return (
    <div ref={root} className={css.plan} role="img" aria-label={`${cuts.length} shots on the beat`}>
      {width > 0 && (
        <>
          <div data-lane="shots" style={{ height: SHOTS }}>{lane(main, SHOTS)}</div>
          <div data-lane="music" style={{ height: MUSIC }}>{lane(music, MUSIC)}</div>
        </>
      )}
    </div>
  );
}
