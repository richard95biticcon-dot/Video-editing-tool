import { SILENCE_DB, sampleKeyframes, takesOf, type Asset, type Clip, type Sequence, type Track } from '@cutroom/core';
import { CornerRightUp, Diamond, Gauge, Layers2, Link2, PanelsTopLeft, PersonStanding, Snowflake, Sparkles, VolumeX, Wand2 } from 'lucide-react';
import { memo, type CSSProperties } from 'react';
import { speedText } from '../../lib/format';
import { withKeys } from '../../lib/shortcuts';
import { useApp } from '../../state/app';
import { select, useProject, useProjectStore, useSequence } from '../../state/project';
import { setView } from '../../state/view';
import { nameOfClip } from '../clipRows';
import { openSection } from '../inspector/section';
import { sharing } from '../pairs';
import { openTrim } from '../trim/store';
import { ClipPicture, NestedPicture, levelToY, storyOf } from './ClipPicture';
import { clipLook } from './geometry';
import { doubleClick, dragFade, dragLevel, pressClip, pressEdge, pressPoint } from './gestures';
import { bringIntoStep, sayStep, stepsOf } from './leads';
import css from './timeline.module.css';

interface Props {
  clip: Clip;
  track: Track;
  asset: Asset | undefined;
  nested: Sequence | undefined;
  fps: number;
  ppf: number;
  height: number;
  /** Part of the clip worth drawing, in its own pixels. */
  from: number;
  to: number;
  selected: boolean;
  /** Another shot in its frame is selected, and it goes where that one goes. */
  along: boolean;
  /** Covered by a transition at the start, in pixels. The name begins after it. */
  lead: number;
}

function speedLabel(clip: Clip): string | null {
  if (clip.ramp?.length) return 'ramp';
  if (clip.speed === 1 || clip.speed === 0) return clip.reversed ? 'reversed' : null;
  return `${clip.reversed ? '−' : ''}${speedText(clip.speed)}`;
}

/** Pixels. Below this there is nothing to see in a clip and no edge to take hold of, and an hour has thousands of such clips in view. */
const NARROW = 6;

export const ClipView = memo(function ClipView({ clip, track, asset, nested, fps, ppf, height, from, to, selected, along, lead }: Props) {
  const width = clip.duration * ppf;
  const inner = height - 4;
  const narrow = width < NARROW;
  const story = nested && clip.speed !== 0 && !clip.reversed ? storyOf(nested) : undefined;
  const slim = height < 40 || !(asset ?? story);
  const look = clipLook(clip, track);
  const soundInside = useProject((p) => !!nested?.tracks.some((t) => t.clips.some((c) => c.sequenceId ?? p.assets[c.assetId ?? '']?.hasAudio)));
  const hasSound = (!!asset?.hasAudio || soundInside) && clip.speed !== 0;
  const waiting = clip.pendingJobId;
  const missing = !waiting && !asset && !nested && (clip.kind === 'video' || clip.kind === 'image' || clip.kind === 'audio');
  const offline = asset?.status === 'offline' || asset?.status === 'error';
  const keys = Object.entries(clip.keyframes);
  const showLevel = hasSound && !clip.audio.muted && inner > 30 && width > 24;
  const speed = speedLabel(clip);

  return (
    <div
      className={css.clip}
      data-clip={clip.id}
      data-selected={selected || undefined}
      data-along={along || undefined}
      data-off={!clip.enabled || undefined}
      data-slim={slim || undefined}
      data-pending={waiting || undefined}
      data-needed={missing || undefined}
      data-offline={offline || undefined}
      style={{ left: clip.start * ppf, width: Math.max(2, width), '--c': `var(--clip-${look})` } as CSSProperties}
      onPointerDown={(e) => pressClip(e, clip, track)}
      onDoubleClick={(e) => doubleClick(e, clip)}
    >
      {asset && !offline && !narrow && inner > 10 && to > from && <ClipPicture clip={clip} asset={asset} fps={fps} ppf={ppf} height={inner} from={from} to={to} />}
      {story && !narrow && inner > 10 && to > from && <NestedPicture clip={clip} story={story} rate={nested!.fps} fps={fps} ppf={ppf} height={inner} from={from} to={to} />}
      {width - lead > 26 && (
        // The first letter would lie below the handle of the fade.
        <div className={css.title} style={from > 0 || lead > 0 ? { left: Math.max(from, lead) } : showLevel ? { paddingLeft: 14 } : undefined}>
          {clip.origin === 'ai' && <Sparkles size={11} className={css.made} aria-label="Made by AI" />}
          {waiting ? <PendingLabel jobId={waiting} name={clip.name} /> : <span>{missing ? `Needs media: ${clip.name}` : offline ? `Missing: ${clip.name}` : nameOfClip(clip, nested)}</span>}
          {clip.speed === 0 && <Snowflake size={11} aria-label="Frozen" />}
          {(clip.behind ?? clip.front) && <PersonStanding size={11} aria-label={clip.behind ? 'Behind the person' : 'In front of a title'} />}
          {clip.inside && <CornerRightUp size={11} aria-label="Only seen through the layer above" />}
          {clip.takes && <TakeCount clip={clip} />}
          {speed && (
            <b>
              {clip.ramp ? <Gauge size={9} /> : null}
              {speed}
            </b>
          )}
          {(clip.effects.length > 0 || clip.color.lut) && <Wand2 size={10} aria-label="Has effects" />}
          {clip.linkId && <Linked clipId={clip.id} />}
          {clip.linkId && clip.kind === 'audio' && <Step clip={clip} />}
          {hasSound && clip.audio.muted && <VolumeX size={11} aria-label="Muted" />}
          {!selected && keys.length > 0 && <Diamond size={8} fill="currentColor" aria-label="Animated" />}
        </div>
      )}
      {showLevel && <Level clip={clip} width={width} height={inner} ppf={ppf} />}
      {selected && keys.flatMap(([path, list]) => (path === 'audio.volume' && showLevel ? [] : list.map((k) => <i key={`${path}${k.t}`} className={css.keys} style={{ left: k.t * ppf }} />)))}
      {!narrow && <div className={css.edge} data-part="start" onPointerDown={(e) => pressEdge(e, clip, track, 'start')} onDoubleClick={() => openTrim({ clipId: clip.id, where: 'start' })} />}
      {!narrow && <div className={css.edge} data-part="end" onPointerDown={(e) => pressEdge(e, clip, track, 'end')} onDoubleClick={() => openTrim({ clipId: clip.id, where: 'end' })} />}
    </div>
  );
});

/** Volume line and fades, drawn over the waveform. */
function Level({ clip, width, height, ppf }: { clip: Clip; width: number; height: number; ppf: number }) {
  const { volume, fadeIn, fadeOut } = clip.audio;
  const keys = clip.keyframes['audio.volume'];
  const held = useProjectStore((s) => (s.focus?.type === 'key' && s.focus.clipId === clip.id ? s.focus.t : null));
  const y = levelToY(volume, height);
  const inX = fadeIn * ppf;
  const outX = width - fadeOut * ppf;
  const points: string[] = [];
  if (keys?.length) {
    const step = Math.max(1, clip.duration / Math.min(240, width / 4));
    for (let f = 0; f < clip.duration; f += step) points.push(`${(f * ppf).toFixed(1)},${levelToY(sampleKeyframes(keys, f, volume), height).toFixed(1)}`);
    points.push(`${width},${levelToY(sampleKeyframes(keys, clip.duration, volume), height).toFixed(1)}`);
  }
  return (
    <>
      <svg className={css.fades} aria-hidden>
        {fadeIn > 0 && <path d={`M0 0H${inX}L0 ${height}Z`} fill="rgb(0 0 0 / 0.45)" />}
        {fadeOut > 0 && <path d={`M${width} 0H${outX}L${width} ${height}Z`} fill="rgb(0 0 0 / 0.45)" />}
        {points.length > 0 && <polyline points={points.join(' ')} fill="none" stroke="rgb(255 255 255 / 0.75)" strokeWidth={1.2} />}
        {points.length > 0 && (
          <polyline className={css.line} points={points.join(' ')} fill="none" stroke="transparent" strokeWidth={8} onPointerDown={(e) => dragLevel(e, clip, height)}>
            <title>Drag to move this part up or down. Alt+click adds a point.</title>
          </polyline>
        )}
      </svg>
      {keys?.length ? (
        keys.map((k, i) => <div key={k.t} className={css.volumeKey} data-point data-on={k.t === held || undefined} style={{ left: k.t * ppf, top: levelToY(k.v, height) }} title="Drag to move this point. Click it and press Delete to take it out." onPointerDown={(e) => pressPoint(e, clip, i, height)} />)
      ) : (
        <div className={css.level} style={{ top: volume <= SILENCE_DB ? height - 3 : y }} title="Drag to change the volume. Alt+click adds a point." onPointerDown={(e) => dragLevel(e, clip, height)} />
      )}
      <div className={css.fade} data-point style={{ left: Math.max(7, inX) }} title="Fade in" onPointerDown={(e) => dragFade(e, clip, 'in')} />
      <div className={css.fade} data-point style={{ left: Math.min(width - 7, outX) }} title="Fade out" onPointerDown={(e) => dragFade(e, clip, 'out')} />
    </>
  );
}

/** With its sound, or with the other pictures in its frame. */
function Linked({ clipId }: { clipId: string }) {
  const others = useSequence((s) => (sharing(s).get(clipId) ?? []).flatMap((c) => (c.id === clipId ? [] : [`"${c.name}"`])).join(' and '));
  return others ? <PanelsTopLeft size={10} aria-label={`In one frame with ${others}`} /> : <Link2 size={10} aria-label="Linked" />;
}

/** Frames by which a sound is not where its picture is. */
function Step({ clip }: { clip: Clip }) {
  const by = useSequence((s) => stepsOf(s).get(clip.id) ?? 0);
  if (!by) return null;
  return (
    <button type="button" tabIndex={-1} className={css.step} title={sayStep(by)} onPointerDown={(e) => e.stopPropagation()} onClick={() => bringIntoStep([clip])}>
      {by > 0 ? '+' : '−'}{Math.abs(by)}
    </button>
  );
}

/** Which of its takes a clip shows, and how many it has. A press shows all of them. */
function TakeCount({ clip }: { clip: Clip }) {
  const count = useProject((p) => {
    const takes = takesOf(clip, p.assets);
    return takes.length > 1 ? `${takes.findIndex((t) => t.assetId === clip.assetId) + 1}/${takes.length}` : null;
  });
  const show = () => {
    select([clip.id]);
    setView({ rightTab: 'inspector' });
    openSection('takes', true);
  };
  if (!count) return null;
  return (
    <button type="button" tabIndex={-1} title={`Take ${count.replace('/', ' of ')}${withKeys('edit.take-back', 'edit.take-on').replace(' with', '. You go through them with')}`} onPointerDown={(e) => e.stopPropagation()} onClick={show}>
      <Layers2 size={10} />
      {count}
    </button>
  );
}

function PendingLabel({ jobId, name }: { jobId: string; name: string }) {
  const job = useApp((s) => s.jobs[jobId]);
  const progress = job?.progress ? ` ${Math.round(job.progress * 100)}%` : '';
  return <span>{job?.status === 'queued' ? `Waiting: ${name}` : `Making${progress}: ${name}`}</span>;
}
