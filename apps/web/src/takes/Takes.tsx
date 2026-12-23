/** Two to four takes of a shot next to each other, playing together. The one that is kept becomes the favourite, or goes into the clip it was made for. */
import { clockTime, exactFps, findClip, type Asset } from '@cutroom/core';
import { Check, FolderOpen, Pause, Play, Plus, Repeat, Star, Volume2, VolumeX, X } from 'lucide-react';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { keepKeys, TimeBar } from '../compare/TimeBar';
import { pickAssets, Thumb } from '../kit';
import { keysOf } from '../keys/store';
import { comboOf } from '../lib/shortcuts';
import { toast, useApp } from '../state/app';
import { run, select, undo, useProject, useProjectStore, useSequence } from '../state/project';
import { Button, Dialog, Empty, IconButton, Menu, Segmented, Select, Spinner } from '../ui';
import { InStep, type Running } from './step';
import { closeTakes, useTakes, type Opened } from './store';
import css from './takes.module.css';
import { arrange, canStand, factsOf, GAP, goalsFor, keptWords, LEAST, leavesOut, moreOf, MOST, partsIn, SIDE, wholeOf } from './which';

/** A name for one line of a menu. */
const short = (name: string): string => (name.length > 56 ? `${name.slice(0, 55).trimEnd()}…` : name);

export function TakesHost() {
  const open = useTakes((s) => s.open);
  return open ? <Takes key={`${open.clipId} ${open.ids.join(' ')}`} {...open} /> : null;
}

function Takes({ ids: first, clipId, place }: Opened) {
  const { assets } = useProject((p) => p);
  const seq = useSequence((s) => s);
  const transcripts = useProjectStore((s) => s.transcripts);
  const models = useApp((s) => s.models);
  const [ids, setIds] = useState(first);
  const [goalId, setGoalId] = useState<string | null>(null);
  const [part, setPart] = useState<'clip' | 'whole'>('clip');
  /** Undefined: whoever has a sound, the one in the clip first. Null: nobody. */
  const [asked, setAsked] = useState<string | null | undefined>(undefined);
  const [loop, setLoop] = useState(true);
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [{ time, playing, waiting }, setRunning] = useState<Running>({ time: 0, playing: false, waiting: false });
  const [step] = useState(() => new InStep(setRunning));
  const stage = useRef<HTMLDivElement>(null);
  const films = useRef(new Map<string, HTMLVideoElement>());

  const takes = useMemo(() => ids.map((id) => assets[id]).filter(canStand), [ids, assets]);
  const more = useMemo(() => moreOf(assets, takes, clipId ? findClip(seq, clipId)?.clip : undefined), [assets, takes, seq, clipId]);
  const goals = useMemo(() => goalsFor(seq, assets, takes, clipId, place), [seq, assets, takes, clipId, place]);
  const goal = goals.find((g) => g.id === goalId) ?? goals[0]!;
  const clip = goal.clipIds[0] ? findClip(seq, goal.clipIds[0])?.clip : undefined;
  const inUse = (take: Asset): boolean => (goal.place ? goal.place.assetId === take.id : goal.clipIds.length > 0 && goal.clipIds.every((id) => findClip(seq, id)?.clip.assetId === take.id));

  const videos = takes.filter((take) => take.kind === 'video');
  const inClip = clip && partsIn(clip, videos, assets, seq.fps, transcripts);
  const cut = inClip && leavesOut(inClip, videos) ? inClip : null;
  const parts = new Map([...(part === 'clip' && cut ? cut : wholeOf(videos))].filter(([id]) => !broken.has(id)));
  const length = Math.max(0, ...[...parts.values()].map((p) => p.length));
  const loud = videos.filter((take) => take.hasAudio);
  const heard = asked === undefined ? ((loud.find(inUse) ?? loud[0])?.id ?? null) : asked;
  // Only what plays counts, not every change of the project.
  const plan = JSON.stringify([...parts]);
  useEffect(() => step.use((JSON.parse(plan) as [string, { from: number; length: number }][]).flatMap(([id, where]) => {
    const film = films.current.get(id);
    return film ? [{ id, film, ...where }] : [];
  })), [step, plan]);
  useEffect(() => step.listen(heard), [step, heard]);
  useEffect(() => step.repeat(loop), [step, loop]);
  useEffect(() => {
    let next = 0;
    const loop = () => {
      step.tick();
      next = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(next);
      step.use([]);
    };
  }, [step]);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setRoom({ width: entry!.contentRect.width, height: entry!.contentRect.height }));
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);
  const { columns, beside, sizes } = arrange(takes.map((take) => take.width / take.height || 1), room);

  const listen = (id: string) => setAsked(heard === id ? null : id);
  const press = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    // A window over this one, and fields in this one, have keys of their own.
    if (event.defaultPrevented || !stage.current?.closest('[role="dialog"]')?.contains(target) || target.closest('input, textarea, [role="listbox"], [role="menu"]')) return;
    const take = takes[Number(event.key) - 1];
    if (take && loud.includes(take) && !event.ctrlKey && !event.metaKey && !event.altKey) listen(take.id);
    else if (videos.length && keysOf('edit.play').includes(comboOf(event)) && !target.closest('button')) step.toggle();
    else return;
    event.preventDefault();
  };
  const latest = useRef(press);
  latest.current = press;
  useEffect(() => {
    const listener = (event: KeyboardEvent) => latest.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const keep = (take: Asset) => {
    const others = takes.filter((other) => other !== take);
    const { text, detail } = keptWords(take, goal, others);
    if (goal.place) goal.place.put(take);
    else if (!run('keep_take', { assetId: take.id, others: others.map((a) => a.id), ...(goal.clipIds.length ? { clipIds: goal.clipIds } : {}) })) return;
    closeTakes();
    if (goal.clipIds.length) select(goal.clipIds);
    toast(text, { tone: 'ok', detail, action: { label: 'Undo', run: undo } });
  };
  const whyNot = (take: Asset): string | undefined =>
    inUse(take) ? 'This one is there already' : !goal.place && !goal.clipIds.length && take.favorite && !takes.some((other) => other !== take && other.favorite) ? 'This one is the favourite already' : undefined;

  const add = (found: string[]) => setIds([...new Set([...takes.map((t) => t.id), ...found])].slice(0, MOST));
  const addFromLibrary = () => pickAssets({ title: 'Add a take', about: 'A picture or a video.', kinds: ['video', 'image'], fits: (a) => canStand(a) && !takes.some((t) => t.id === a.id) }).then(add);
  const full = takes.length >= MOST;
  /** Shows its last picture while a longer one still plays. */
  const isOver = ({ id }: Asset): boolean => (parts.get(id)?.length ?? Infinity) < Math.min(time, length - 0.25);
  return (
    <Dialog
      open onClose={closeTakes} width={1240} title="Compare takes" about="Choose the one to keep. The others stay in your library, and with the clip when it is for one."
      footer={
        <div className={css.foot}>
          <span>The one you keep</span>
          {goals.length > 1 ? <Select label="What happens with the one you keep" className={css.goal} value={goal.id} onChange={setGoalId} options={goals.map(({ id, label, about }) => ({ value: id, label, about }))} /> : <b>becomes the favourite</b>}
          <i />
          <Menu
            align="end" side="top" trigger={<Button icon={<Plus size={14} />} disabled={full} title={full ? `${MOST} at once is the most. Take one away first.` : 'Puts another one next to these'}>Add a take</Button>}
            entries={() => [
              more.length > 0 && { heading: 'Of the same shot' },
              ...more.slice(0, 12).map((take) => ({ label: short(take.name), icon: <i className={css.mini}><Thumb asset={take} badge={false} scrub={false} /></i>, run: () => add([take.id]) })),
              'line',
              { label: 'From the library…', icon: <FolderOpen size={14} />, run: () => void addFromLibrary() },
            ]}
          />
        </div>
      }
    >
      <div className={css.window} onMouseDown={keepKeys}>
        <div ref={stage} className={css.stage} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: GAP }}>
          {takes.map((take, i) => (
            <section key={take.id} aria-label={`Take ${i + 1}: ${take.name}`} className={css.take} data-beside={beside || undefined}>
              <div className={css.picture} style={sizes[i]} data-clear={take.hasAlpha || undefined}>
                <Picture take={take} films={films.current} onBroken={(id) => setBroken((was) => new Set(was).add(id))} />
                {videos.length > 0 && <button type="button" className={css.surface} tabIndex={-1} aria-label={playing ? 'Pause' : 'Play'} onClick={() => step.toggle()} />}
                {broken.has(take.id) ? <span className={css.over}>This browser cannot play it, so this is one picture of it</span> : isOver(take) && <span className={css.over}>Ends after {clockTime(parts.get(take.id)!.length)}</span>}
                <b className={css.number}>{i + 1}{inUse(take) && <em>{goal.place ? `On ${goal.place.name} now` : 'In the clip now'}</em>}</b>
                <IconButton className={css.away} size="sm" label={takes.length <= LEAST ? 'At least two are needed' : 'Take it away from here'} aria-disabled={takes.length <= LEAST} icon={<X size={14} />} onClick={() => takes.length > LEAST && setIds(ids.filter((id) => id !== take.id))} />
              </div>
              <div className={css.words} style={{ width: beside ? SIDE : Math.max(SIDE, sizes[i]?.width ?? 0) }}>
                <b title={take.ai?.prompt ?? take.name}>{take.name}</b>
                <small>{factsOf(take, models?.find((m) => m.id === take.ai?.model)?.name)}</small>
                {beside && take.ai?.prompt && <q title={take.ai.prompt}>{take.ai.prompt}</q>}
                <div>
                  <Button size="sm" icon={<Check size={13} />} disabled={!!whyNot(take)} title={whyNot(take) ?? `${goal.label}. ${goal.about}`} onClick={() => keep(take)}>Keep this one</Button>
                  <IconButton size="sm" label={take.favorite ? 'Remove from favourites' : 'Favourite'} on={!!take.favorite} icon={<Star size={14} fill={take.favorite ? 'currentColor' : 'none'} />} onClick={() => run('set_asset', { assetIds: [take.id], favorite: !take.favorite })} />
                  {loud.includes(take) && <IconButton size="sm" label={heard === take.id ? 'You hear this one' : 'Hear this one'} shortcut={String(i + 1)} on={heard === take.id} icon={heard === take.id ? <Volume2 size={14} /> : <VolumeX size={14} />} onClick={() => listen(take.id)} />}
                </div>
              </div>
            </section>
          ))}
          {waiting && <span className={css.waiting}><Spinner size={20} /></span>}
          {!takes.length && <Empty title="These files are not here any more.">Add others with the button below.</Empty>}
        </div>
        {videos.length > 0 && (
          <div className={css.bar}>
            <IconButton label={playing ? 'Pause' : 'Play all'} shortcut="edit.play" icon={playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />} onClick={() => step.toggle()} />
            <time>{clockTime(time)}</time>
            <TimeBar
              at={time} most={length} steps={[1, 1 / exactFps(seq.fps)]} say={clockTime} onSeek={(to) => step.seek(to)} onHold={() => {
                step.pause();
                return () => { if (playing) step.play(); };
              }}
            />
            <time>{clockTime(length)}</time>
            <IconButton label={loop ? 'Starts again at the end' : 'Stops at the end'} on={loop} icon={<Repeat size={14} />} onClick={() => setLoop(!loop)} />
            {cut && (
              <Segmented
                label="What plays" value={part} onChange={setPart}
                options={[{ value: 'clip', label: 'As in the clip', title: 'As in the clip: only what the clip shows' }, { value: 'whole', label: 'Whole takes', title: 'Whole takes: from the beginning of each file to its end' }]}
              />
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}

const Picture = memo(function Picture({ take, films, onBroken }: { take: Asset; films: Map<string, HTMLVideoElement>; onBroken: (id: string) => void }) {
  const { id, kind, name, files } = take;
  /** The poster is from somewhere in the file, so it goes as soon as there is a real picture. */
  const [there, setThere] = useState(false);
  if (kind === 'image') return <img src={files.original} alt={name} draggable={false} />;
  const keep = (film: HTMLVideoElement) => {
    films.set(id, film);
    return () => void films.delete(id);
  };
  return (
    <video
      ref={keep} src={files.proxy ?? files.original} poster={there ? undefined : files.poster} aria-label={name} preload="auto" muted playsInline disablePictureInPicture
      onLoadedData={() => setThere(true)} onError={() => onBroken(id)}
    />
  );
}, (a, b) => a.take.id === b.take.id && a.take.files === b.take.files);
