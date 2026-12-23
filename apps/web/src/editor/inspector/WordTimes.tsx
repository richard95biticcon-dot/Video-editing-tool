/** When each word of a caption lights up: on the sound, as pieces whose beginnings can be dragged, or tapped in while it plays. */
import { allClips, clipEnd, exactFps, type CaptionWord, type Clip, type Sequence } from '@cutroom/core';
import { Hand, X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { plural } from '../../lib/format';
import { dragPointer } from '../../lib/pointer';
import { beginGesture, cancelGesture, finishGesture, run, updateGesture, useProject, useSequence } from '../../state/project';
import { currentFrame, pause, play, seek, useTransport } from '../../state/transport';
import { Button, IconButton } from '../../ui';
import { useSize } from '../panels/parts';
import { ClipPicture } from '../timeline/ClipPicture';
import css from './inspector.module.css';
import { Part } from './section';

const TALL = 40;
/** Seconds that play before a caption, to find the beat. */
const LEAD = 1.2;

/** What is heard under a caption: the recording its words came from, else the first voice that is not music. */
function voiceUnder(seq: Sequence, clip: Clip): Clip | undefined {
  const source = clip.caption!.words.find((w) => w.ref)?.ref;
  const heard = allClips(seq).filter(({ track, clip: c }) => c.assetId && c.start < clipEnd(clip) && clipEnd(c) > clip.start && !c.audio.muted && !track.muted && ['video', 'audio'].includes(c.kind)).map(({ track, clip: c }) => ({ role: track.role, c }));
  return (heard.find(({ c }) => source?.startsWith(`${c.assetId}:`)) ?? heard.find(({ role, c }) => role !== 'music' && c.kind === 'audio') ?? heard.find(({ role }) => role !== 'music') ?? heard[0])?.c;
}

export function WordTimes({ clip }: { clip: Clip }) {
  const { words } = clip.caption!;
  const strip = useRef<HTMLDivElement>(null);
  const { width } = useSize(strip);
  const fps = useSequence((s) => exactFps(s.fps));
  const voice = useSequence((seq) => voiceUnder(seq, clip));
  const asset = useProject((p) => (voice?.assetId ? p.assets[voice.assetId] : undefined));
  const now = useTransport((s) => (s.frame >= clip.start && s.frame < clipEnd(clip) ? s.frame - clip.start : null));
  // The same moment as in the picture: a word that begins inside this frame is lit already.
  const lit = now === null ? -1 : words.findLastIndex((w) => w.start * fps <= now + 0.5);
  const [tapping, setTapping] = useState(false);
  const seconds = clip.duration / fps;
  const begins = clip.start / fps;
  const perFrame = width / clip.duration;
  const put = (word: number, start: number) => ({ clipId: clip.id, words: [{ word, start: Math.max(0, begins + start) }] });

  const drag = (word: number) => (event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    const from = words[word]!.start;
    dragPointer(event, {
      threshold: 1,
      start: beginGesture,
      move: ({ dx }) => void updateGesture('set_word_times', put(word, from + (dx / width) * seconds)),
      end: finishGesture,
      cancel: cancelGesture,
    });
  };
  const nudge = (word: number) => (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) return;
    run('set_word_times', put(word, words[word]!.start + (by * (event.shiftKey ? 5 : 1)) / fps));
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <Part words="word times timing karaoke sync lyrics tap beat" className={css.wordTimes}>
      <div ref={strip} style={{ height: TALL }}>
        {voice && asset && width > 0 && (
          <i style={{ left: (voice.start - clip.start) * perFrame }}>
            <ClipPicture clip={{ ...voice, kind: 'audio' }} asset={asset} fps={fps} ppf={perFrame} height={TALL} from={Math.max(0, clip.start - voice.start) * perFrame} to={(Math.min(clipEnd(clip), clipEnd(voice)) - voice.start) * perFrame} />
          </i>
        )}
        {words.map((word, i) => {
          const next = words[i + 1]?.start ?? seconds;
          return (
            <span key={i} style={{ left: `${(word.start / seconds) * 100}%`, width: `${((next - word.start) / seconds) * 100}%` }} data-now={i === lit}>
              <button
                type="button" role="slider" aria-label={`"${word.text}" begins`} aria-valuenow={Math.round((begins + word.start) * 100) / 100} aria-valuemin={Math.round(begins * 100) / 100} aria-valuemax={Math.round((begins + seconds) * 100) / 100}
                title={`"${word.text}" lights up at ${(begins + word.start).toFixed(2)} s. Drag it, or use the arrow keys.`} onPointerDown={drag(i)} onKeyDown={nudge(i)}
              />
              {word.text}
            </span>
          );
        })}
        {now !== null && <hr style={{ left: now * perFrame }} />}
      </div>
      {tapping ? <Tapping clip={clip} fps={fps} onDone={() => setTapping(false)} /> : <Button size="sm" icon={<Hand size={13} />} title="It plays, and you tap at every word: for songs, and for captions nobody speaks" onClick={() => setTapping(true)}>Tap the words in</Button>}
    </Part>
  );
}

/** Plays the caption and takes a time for every tap. */
function Tapping({ clip, fps, onDone }: { clip: Clip; fps: number; onDone: () => void }) {
  const { words } = clip.caption!;
  const [taps, setTaps] = useState<number[]>([]);
  const over = useTransport((s) => s.frame >= clipEnd(clip));
  const finish = (all: number[]) => {
    pause();
    if (all.length) run('set_word_times', { clipId: clip.id, words: all.map((start, word) => ({ word, start })) });
    onDone();
  };
  const tap = useEffectEvent(() => {
    const next = [...taps, (currentFrame() + 0.5) / fps];
    if (next.length === words.length) finish(next);
    else setTaps(next);
  });
  const stop = useEffectEvent(() => finish(taps));
  useEffect(() => {
    seek(Math.max(0, clip.start - Math.round(LEAD * fps)));
    play();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter' && e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (e.key !== 'Escape') return tap();
      pause();
      onDone();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  useEffect(() => {
    if (over && currentFrame() >= clipEnd(clip)) stop();
  }, [over]);
  const next = words[taps.length] as CaptionWord;
  return (
    <div className={css.tapping}>
      <button type="button" onPointerDown={() => tap()}><small>{plural(words.length - taps.length, 'word')} to go. Space, or tap here, at</small>{next.text}</button>
      <IconButton size="sm" label="Stop, and change nothing" icon={<X size={13} />} onClick={() => { pause(); onDone(); }} />
    </div>
  );
}
