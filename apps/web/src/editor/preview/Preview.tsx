import { aspectOf, findClip, neutralGrade, parseTimecode, placeName, placementsFor, platformsFor, runsAsAd, sequenceDuration, timecode, wordsText, type Project } from '@cutroom/core';
import { renderPixels, type Player } from '@cutroom/engine';
import {
  Camera, ChevronFirst, ChevronLast, Eye, Maximize, Pause, Play, Repeat, SkipBack, SkipForward, SquareSplitHorizontal, StepBack, StepForward, Volume2, VolumeX, X,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { drawNow, isDrawingNow } from '../../films/maker';
import { mediaUrl } from '../../lib/api';
import { colorAt } from '../../lib/pixels';
import { mac } from '../../lib/platform';
import { dragPointer } from '../../lib/pointer';
import { dragged, endDrag, hasFiles } from '../../lib/drag';
import { bringsCloser, closerBy } from '../../lib/wheel';
import { NotesColumn } from '../../notes/Column';
import { NotesButton } from '../../notes/NotesButton';
import { Pins } from '../../notes/Pins';
import { Button, IconButton, Menu, Slider, Spinner, Tip } from '../../ui';
import { showError, toast } from '../../state/app';
import { endLive, getProject, liveEdit, run, select, useProject, useProjectStore, useSequence } from '../../state/project';
import { attachPlayer, currentFrame, currentSeconds, getPlayer, jumpToEdit, seek, setLoop, setVolume, step, togglePlay, useTransport } from '../../state/transport';
import { filesFromDrop } from '../../state/uploads';
import { finishPick, pickedAsFilmed, setView, useView } from '../../state/view';
import { addToTimeline } from '../actions';
import { showGraphic } from '../inspector/Graphic';
import { openSection } from '../inspector/section';
import { StillBar } from '../stills/StillBar';
import { closeStills, openStills, useStills } from '../stills/store';
import { StillView } from '../stills/StillView';
import { dropFiles } from '../timeline/drop';
import { useTrim } from '../trim/store';
import { TrimBar } from '../trim/TrimBar';
import { TrimView } from '../trim/TrimView';
import { chosenPlace } from './chosen';
import { Handles } from './handles';
import { lookAt, seenAs, useLookAt } from './lookAt';
import { Marker } from './Marker';
import { dotsNow, lookCloser, moveLook, setPointer, setStage, showDots, showWhole, useNear } from './near';
import { OutlinePen } from './Outline';
import { makePlayer } from './player';
import { SCOPES, SCOPE_KINDS } from './plots';
import css from './preview.module.css';
import { RoutePen } from './Route';
import { SafeZones } from './SafeZones';
import { Scopes, toggleScope } from './Scopes';
import { soundToCome } from './soundToCome';
import { saveStill } from './still';
import { typeWords, useTyping } from './typing';

/** Milliseconds without another step until the picture is drawn as sharp as it is seen. */
const CALM_MS = 140;
/** Width of the field for the words on the picture. Pixels. */
const FIELD = 260;
/** Around the picture, when all of it is there. Pixels. */
const MARGIN = 16;

/** The part of the picture that lies in the preview, in pixels from its upper left corner. */
interface Part {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
const seenPart = (shown: { width: number; height: number }, off: { left: number; top: number }, room: { width: number; height: number }): Part => {
  const [x, y] = [shown.width / 2 - off.left, shown.height / 2 - off.top];
  return { left: x - room.width / 2 - MARGIN, right: x + room.width / 2 + MARGIN, top: Math.max(0, y - room.height / 2), bottom: Math.min(shown.height, y + room.height / 2 + MARGIN) };
};

const fromMiddle = (area: HTMLElement, { clientX, clientY }: { clientX: number; clientY: number }) => {
  const { left, top, width, height } = area.getBoundingClientRect();
  return { x: clientX - left - width / 2, y: clientY - top - height / 2 };
};

/** A pinch or the wheel with Control brings the picture closer, and the wheel alone moves one that is larger than the preview. */
function comesCloser(area: HTMLElement): () => void {
  const wheel = (event: WheelEvent) => {
    if (useTrim.getState().open) return;
    if (bringsCloser(event)) lookCloser(closerBy(event), fromMiddle(area, event));
    else if (useNear.getState().by > 1) {
      const sideways = event.shiftKey && !event.deltaX;
      moveLook(-(sideways ? event.deltaY : event.deltaX), sideways ? 0 : -event.deltaY);
    } else return;
    event.preventDefault();
  };
  // React listens for the wheel passively, which could not stop the page from coming closer.
  area.addEventListener('wheel', wheel, { passive: false });
  return () => area.removeEventListener('wheel', wheel);
}

const percent = (dots: number): string => `${Math.round(dots * 100)}%`;

/** How close it is, and the way back. */
function Nearness() {
  const near = useNear();
  const trimming = useTrim((s) => Boolean(s.passing ?? s.open));
  if (near.by === 1 || trimming) return null;
  return (
    <Tip label="Show all of the picture" shortcut="edit.near" side="right">
      <button type="button" className={css.near} onClick={showWhole} aria-label={`The picture is shown at ${percent(dotsNow(near))}. Show all of it`}>{percent(dotsNow(near))} <X size={12} /></button>
    </Tip>
  );
}

export function Preview() {
  const area = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [player, setPlayer] = useState<Player | null>(null);
  const typing = useTyping((s) => s.clipId);
  const id = useSequence((s) => s.id);
  const width = useSequence((s) => s.width);
  const height = useSequence((s) => s.height);
  const quality = useView((s) => s.quality);
  const overlay = useView((s) => s.overlay);
  const guides = useView((s) => s.guides);
  const safeZones = useView((s) => s.safeZones);
  const empty = useSequence((s) => sequenceDuration(s) === 0);
  const waiting = useTransport((s) => s.waiting);
  const scopes = useView((s) => s.scopes.length > 0);
  const notes = useView((s) => s.notes);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setRoom({ width: entry!.contentRect.width - 32, height: entry!.contentRect.height - 32 }));
    observer.observe(area.current!);
    return () => observer.disconnect();
  }, []);

  const scale = Math.max(0, Math.min(room.width / width, room.height / height));
  const near = useNear();
  const shown = { width: Math.round(width * scale * near.by), height: Math.round(height * scale * near.by) };
  const off = { left: Math.round((0.5 - near.x) * shown.width), top: Math.round((0.5 - near.y) * shown.height) };
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  // While it comes closer the picture is only stretched. Drawn anew at every step, it would not keep up.
  const [drawn, setDrawn] = useState(near.by);
  useEffect(() => {
    const timer = setTimeout(() => setDrawn(near.by), CALM_MS);
    return () => clearTimeout(timer);
  }, [near.by]);
  const detail = scale * drawn * dpr * quality;
  // Never more pixels than the video itself has, and an even count, which the GPU readback needs.
  const pixels = { width: Math.max(2, Math.round((width * Math.min(1, detail)) / 2) * 2), height: Math.max(2, Math.round((height * Math.min(1, detail)) / 2) * 2) };
  useLayoutEffect(() => {
    if (scale > 0) setStage({ fit: { width: width * scale, height: height * scale }, dots: scale * (window.devicePixelRatio || 1) });
  }, [width, height, scale]);
  // Another timeline is another picture.
  useEffect(showWhole, [id]);
  useEffect(() => comesCloser(area.current!), []);

  useEffect(() => {
    let made: Player;
    try {
      made = makePlayer(canvas.current!);
    } catch (error) {
      showError(error, 'The preview could not start.');
      return;
    }
    setPlayer(made);
    return attachPlayer(made);
  }, []);

  useEffect(() => {
    if (player && shown.width > 0) player.resize(pixels.width, pixels.height);
  }, [player, pixels.width, pixels.height, shown.width]);

  return (
    <section className={css.preview} aria-label="Preview">
      <div
        ref={area}
        className={css.stageArea}
        onPointerMove={(e) => setPointer(fromMiddle(e.currentTarget, e))}
        onPointerLeave={() => setPointer(null)}
        onPointerDown={(e) => {
          if (e.button !== 1) return;
          let last = { x: e.clientX, y: e.clientY };
          dragPointer(e, { move: ({ x, y }) => {
            moveLook(x - last.x, y - last.y);
            last = { x, y };
          } });
        }}
        // Or the browser starts to scroll by itself.
        onMouseDown={(e) => e.button === 1 && e.preventDefault()}
        onDragOver={(e) => {
          const kind = dragged()?.type;
          if (kind !== 'assets' && kind !== 'build' && !hasFiles(e)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDrop={(e) => {
          e.preventDefault();
          const payload = dragged();
          endDrag();
          const frame = currentFrame();
          if (payload?.type === 'assets') addToTimeline(payload.ids, 'place', undefined, frame);
          else if (payload?.type === 'build') payload.build({ at: currentSeconds(), mode: 'place' });
          else if (hasFiles(e)) void filesFromDrop(e.dataTransfer).then((files) => dropFiles(files, { frame, mode: 'place' }));
        }}
      >
        <div className={css.stage} style={{ ...shown, ...off }} data-stage>
          <canvas ref={canvas} aria-label="Video preview" />
          <StillView />
          {guides && <div className={css.guides} />}
          {safeZones && <SafeZones />}
          {shown.width > 0 && overlay !== 'pick' && overlay !== 'mark' && overlay !== 'draw' && overlay !== 'route' && <Handles width={shown.width} height={shown.height} k={shown.width / pixels.width} onEditText={typeWords} />}
          {overlay === 'pick' && <Picker canvas={canvas} />}
          {shown.width > 0 && overlay === 'mark' && <Marker width={shown.width} height={shown.height} />}
          {shown.width > 0 && overlay === 'route' && <RoutePen width={shown.width} height={shown.height} />}
          {shown.width > 0 && overlay === 'draw' && <OutlinePen width={shown.width} height={shown.height} k={shown.width / pixels.width} />}
          {notes && overlay === 'transform' && <Pins />}
          {typing && <TextEditor clipId={typing} inSight={seenPart(shown, off, room)} onClose={() => typeWords(null)} />}
          {empty && <div className={css.empty}>Your video appears here</div>}
        </div>
        <TrimView room={room} stage={canvas} />
        <Nearness />
        {waiting ? (
          <div className={css.waiting}>
            <Spinner size={12} /> Loading media
          </div>
        ) : <Silent />}
      </div>
      {/* There is room for one of them beside the picture. */}
      {notes ? <NotesColumn /> : player && scopes && <Scopes player={player} />}
      <TrimBar />
      <StillBar />
      <TransportBar player={player} />
    </section>
  );
}

/** Why nothing is heard, while it plays over a file that has only just come in. */
function Silent() {
  // Twice a second is often enough to look.
  const now = useTransport((s) => (s.playing ? Math.floor(s.frame / 15) * 15 : null));
  const name = useProject((project) => (now === null ? null : (soundToCome(project, now)?.name ?? null)));
  return name && (
    <div className={css.waiting} role="status">
      <Spinner size={12} /> <span>The sound of "{name}" is still being prepared</span>
    </div>
  );
}

/** The project with these clips of the open sequence as their files have them. */
function asFilmed(project: Project, clipIds: readonly string[]): Project {
  const seq = project.sequences[project.activeSequenceId]!;
  const tracks = seq.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => (clipIds.includes(c.id) ? { ...c, color: neutralGrade(), effects: [], key: { ...c.key, enabled: false } } : c)) }));
  return { ...project, sequences: { ...project.sequences, [seq.id]: { ...seq, tracks } } };
}

/** Click a colour in the picture, for the green-screen key, for colours that stay and for matching brand colours. */
function Picker({ canvas }: { canvas: React.RefObject<HTMLCanvasElement | null> }) {
  const [at, setAt] = useState<{ x: number; y: number; hex: string } | null>(null);
  const pixels = useRef<ImageData | null>(null);
  /** A click that came before the picture was there. */
  const early = useRef<{ x: number; y: number } | null>(null);
  const shown = useRef<HTMLCanvasElement>(null);
  const filmed = pickedAsFilmed();
  const around = filmed.length ? 2 : 0;
  useEffect(() => {
    let live = true;
    const project = getProject();
    void renderPixels({ project: filmed.length ? asFilmed(project, filmed) : project, sequenceId: project.activeSequenceId, mediaUrl, frames: [currentFrame()], width: canvas.current!.width }).then(([image]) => {
      if (!live || !image) return;
      pixels.current = image;
      if (early.current) return finishPick(colorAt(image, early.current.x, early.current.y, around));
      if (!shown.current) return;
      Object.assign(shown.current, { width: image.width, height: image.height });
      shown.current.getContext('2d')!.putImageData(image, 0, 0);
    }).catch(showError);
    const cancel = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      finishPick(null);
    };
    window.addEventListener('keydown', cancel, true);
    return () => {
      live = false;
      window.removeEventListener('keydown', cancel, true);
    };
  }, [canvas]);
  const place = (e: ReactPointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
  };
  const read = (e: ReactPointerEvent<HTMLElement>): string | null => {
    const { x, y } = place(e);
    return pixels.current && colorAt(pixels.current, x, y, around);
  };
  return (
    <>
      <div
        className={css.pickLayer}
        onPointerMove={(e) => {
          const hex = read(e);
          setAt(hex ? { x: e.clientX, y: e.clientY, hex } : null);
        }}
        onPointerLeave={() => setAt(null)}
        onPointerDown={(e) => {
          const hex = read(e);
          if (hex) finishPick(hex);
          else early.current = place(e);
        }}
      >
        {filmed.length > 0 && <canvas ref={shown} />}
        {!at && <p className={css.hint}>Click the colour in the picture. Esc leaves it as it is</p>}
      </div>
      {at && <div className={css.loupe} style={{ left: at.x, top: at.y, background: at.hex }} />}
    </>
  );
}

/** The words that were double-clicked, below the place where they stand in the picture. */
function TextEditor({ clipId, inSight, onClose }: { clipId: string; inSight: Part; onClose: () => void }) {
  const clip = useSequence((s) => findClip(s, clipId)?.clip);
  const layer = useTransport((s) => s.layers.find((l) => l.clipId === clipId));
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    showGraphic(clipId);
    field.current?.focus();
    field.current?.select();
  }, [clipId]);
  if (!clip?.text && !clip?.caption) return null;
  const write = (text: string) => {
    if (!text.trim()) return;
    // From the words as they were, so that those which stay keep the moment they are said.
    if (clip.caption) liveEdit(`caption words ${clipId}`, [{ name: 'edit_caption', input: { clipId, text: text.replace(/\s+/g, ' ').trim() } }]);
    else run('set_text', { clipIds: [clipId], text }, { coalesce: `text ${clipId}` });
  };
  const canvas = document.querySelector<HTMLCanvasElement>('[data-stage] canvas')!;
  const k = canvas.clientWidth / canvas.width;
  const top = Math.min(inSight.bottom - 110, Math.max(inSight.top, layer ? (layer.box.cy + Math.abs(layer.box.height) / 2) * k + 10 : 20));
  const left = Math.min(inSight.right - FIELD / 2, Math.max(inSight.left + FIELD / 2, canvas.clientWidth / 2));
  return (
    <div className={css.textEdit} style={{ top, left, transform: 'translateX(-50%)', width: FIELD }} onPointerDown={(e) => e.stopPropagation()}>
      <textarea
        ref={field}
        aria-label="Text on screen"
        key={clipId}
        defaultValue={clip.text?.text ?? wordsText(clip.caption!.words)}
        onChange={(e) => write(e.target.value)}
        onBlur={() => {
          endLive();
          onClose();
        }}
        onKeyDown={(e) => {
          // A caption breaks its lines by itself.
          if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey || clip.caption))) e.currentTarget.blur();
          e.stopPropagation();
        }}
      />
      <small>{clip.caption ? 'Press Enter when it is right. New captions keep the correction.' : 'Put *stars* around words to give them the accent colour.'}</small>
    </div>
  );
}

export const fullScreen = (): void => void document.querySelector('[data-stage]')?.closest('section')?.requestFullscreen().catch(() => toast('This browser does not allow full screen here.'));

function TransportBar({ player }: { player: Player | null }) {
  const playing = useTransport((s) => s.playing);
  const loop = useTransport((s) => s.loop);
  const volume = useTransport((s) => s.volume);
  const quality = useView((s) => s.quality);
  const guides = useView((s) => s.guides);
  const safeZones = useView((s) => s.safeZones);
  const scopes = useView((s) => s.scopes);
  const seq = useSequence((s) => s);
  const selection = useProjectStore((s) => s.selection);
  const bypass = useView((s) => s.bypass);
  const drawAhead = useView((s) => s.drawAhead);
  const stills = useStills((s) => s.open);
  const length = sequenceDuration(seq);
  const seen = seenAs(seq, useLookAt());
  const asAd = useProject((p) => runsAsAd(p, seen));
  // Some places only take ads.
  const placements = () => placementsFor(seen, platformsFor(getProject(), seen)).filter((p) => asAd || p.posts || p.id === seen.placement);
  const placement = seen.placement ? placements().find((p) => p.id === seen.placement) : undefined;

  useEffect(() => {
    const ids = selection.length ? selection : seq.tracks.flatMap((t) => t.clips.map((c) => c.id));
    player?.setBypass(new Set(bypass ? ids : []));
  }, [player, bypass, selection, seq]);

  return (
    <div className={css.transport}>
      <div>
        <Timecode />
        <span className={css.length}>/ {timecode(length, seq.fps)}</span>
        <NotesButton />
      </div>
      <div>
        <IconButton label="Go to the start" shortcut="edit.start" icon={<ChevronFirst size={16} />} onClick={() => seek(0)} side="top" />
        <IconButton label="Previous cut" shortcut="edit.cut-back" icon={<SkipBack size={14} />} onClick={() => jumpToEdit(-1)} side="top" />
        <IconButton label="One frame back" shortcut="edit.frame-back" icon={<StepBack size={14} />} onClick={() => step(-1)} side="top" />
        <button type="button" className={css.play} onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" style={{ marginLeft: 2 }} />}
        </button>
        <IconButton label="One frame forward" shortcut="edit.frame-on" icon={<StepForward size={14} />} onClick={() => step(1)} side="top" />
        <IconButton label="Next cut" shortcut="edit.cut-on" icon={<SkipForward size={14} />} onClick={() => jumpToEdit(1)} side="top" />
        <IconButton label="Go to the end" shortcut="edit.end" icon={<ChevronLast size={16} />} onClick={() => seek(length)} side="top" />
        <IconButton label="Loop" shortcut="edit.loop" icon={<Repeat size={14} />} on={loop} onClick={() => setLoop(!loop)} side="top" />
      </div>
      <div>
        <Meter player={player} />
        <IconButton label={volume ? 'Mute the preview' : 'Unmute the preview'} icon={volume ? <Volume2 size={15} /> : <VolumeX size={15} />} onClick={() => setVolume(volume ? 0 : 1)} side="top" />
        <div className={css.volume}>
          <Slider label="Preview volume" value={volume} min={0} max={1} onChange={setVolume} />
        </div>
        <Menu
          trigger={<Button size="sm" variant="ghost" aria-label="Frame shape">{aspectOf(seq.width, seq.height)}</Button>}
          entries={['9:16', '4:5', '1:1', '16:9', '2:3'].map((aspect) => ({ label: { '9:16': 'Vertical 9:16', '4:5': 'Feed 4:5', '1:1': 'Square 1:1', '16:9': 'Wide 16:9', '2:3': 'Pin 2:3' }[aspect]!, checked: aspectOf(seq.width, seq.height) === aspect, run: () => void run('set_sequence', { aspect }) }))}
          align="end"
          side="top"
        />
        <Menu
          trigger={<IconButton label="View" icon={<Eye size={15} />} on={safeZones || guides || bypass || stills || scopes.length > 0} side="top" />}
          align="end"
          side="top"
          entries={() => [
            { label: 'Show what the app covers', shortcut: 'edit.safe-zones', checked: safeZones, run: () => setView({ safeZones: !safeZones }) },
            { label: `Look at: ${placement ? placeName(placement) : 'everywhere it will run'}`, items: [
              { label: 'Everywhere it will run', checked: !placement, run: () => lookAt({ placement: 'all' }) },
              ...placements().map((p) => ({ label: placeName(p), checked: placement === p, run: () => lookAt({ placement: p.id }) })),
              { heading: 'Shown as' },
              ...(['post', 'ad'] as const).map((runsAs) => ({ label: { post: 'A normal post', ad: 'An ad' }[runsAs], checked: asAd === (runsAs === 'ad'), run: () => lookAt({ runsAs }) })),
              'line',
              { label: 'Set where this video runs', run: () => {
                select([]);
                setView({ rightTab: 'inspector' });
                openSection('seq.frame', true);
              } },
            ] },
            { label: 'Guides', shortcut: 'edit.guides', checked: guides, run: () => setView({ guides: !guides }) },
            { label: 'Look closer', items: [
              { label: 'All of the picture', shortcut: 'edit.near', checked: useNear.getState().by === 1, run: showWhole },
              ...[0.5, 1, 2, 4].map((dots) => ({ label: dots === 1 ? '100%, dot for dot' : percent(dots), checked: percent(dotsNow(useNear.getState())) === percent(dots), run: () => showDots(dots, chosenPlace()) })),
              { heading: `Or pinch, or turn the wheel with ${mac ? 'Command' : 'Ctrl'}` },
            ] },
            { label: 'Without colour and effects', checked: bypass, run: () => setView({ bypass: !bypass }) },
            { label: 'Compare with a still', shortcut: 'edit.compare', checked: stills, run: () => (stills ? closeStills() : openStills()) },
            { label: 'Scopes', items: SCOPE_KINDS.map((kind) => ({ label: SCOPES[kind].name, checked: scopes.includes(kind), run: () => toggleScope(kind) })) },
            'line',
            { heading: 'Preview detail (exports are always full)' },
            ...([1, 0.5, 0.25] as const).map((q) => ({ label: { 1: 'Full', 0.5: 'Half', 0.25: 'Quarter' }[q], checked: quality === q, run: () => setView({ quality: q }) })),
            { heading: 'Playback' },
            { label: 'Draw heavy sections now', disabled: isDrawingNow(), why: 'They are being drawn.', run: drawNow },
            { label: 'Draw heavy sections when idle', checked: drawAhead, run: () => setView({ drawAhead: !drawAhead }) },
          ]}
        />
        <IconButton label="Save this frame as a picture" shortcut="edit.still" icon={<Camera size={15} />} disabled={!player || !length} onClick={() => void saveStill().catch(showError)} side="top" />
        <span className={css.roomy}><IconButton label="Compare with a still" shortcut="edit.compare" icon={<SquareSplitHorizontal size={15} />} on={stills} onClick={() => (stills ? closeStills() : openStills())} side="top" /></span>
        <IconButton label="Full screen" icon={<Maximize size={15} />} side="top" onClick={fullScreen} />
      </div>
    </div>
  );
}

function Timecode() {
  const frame = useTransport((s) => s.frame);
  const fps = useSequence((s) => s.fps);
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      className={css.time}
      aria-label="Current time. Type a time to jump there"
      value={draft ?? timecode(frame, fps)}
      onFocus={(e) => {
        setDraft(timecode(frame, fps));
        e.target.select();
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          const to = parseTimecode(draft ?? '', fps, frame);
          if (to !== null) seek(to);
          e.currentTarget.blur();
        } else if (e.key === 'Escape') e.currentTarget.blur();
        e.stopPropagation();
      }}
    />
  );
}

/** Drawn straight to the DOM for the same reason as the playhead. */
function Meter({ player }: { player: Player | null }) {
  const left = useRef<HTMLElement>(null);
  const right = useRef<HTMLElement>(null);
  const playing = useTransport((s) => s.playing);
  useEffect(() => {
    if (!player || !playing) return;
    let raf = 0;
    const held = [0, 0];
    const draw = () => {
      const levels = player.levels();
      [levels.left, levels.right].forEach((peak, i) => {
        held[i] = Math.max(peak, held[i]! * 0.88);
        const db = 20 * Math.log10(Math.max(1e-4, held[i]!));
        (i ? right : left).current?.style.setProperty('--off', `${Math.min(100, Math.max(0, (-db / 48) * 100))}%`);
      });
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(raf);
      for (const bar of [left, right]) bar.current?.style.setProperty('--off', '100%');
    };
  }, [player, playing]);
  return (
    <div className={css.meter} role="img" aria-label="Sound level">
      <span><i ref={left} /></span>
      <span><i ref={right} /></span>
    </div>
  );
}

