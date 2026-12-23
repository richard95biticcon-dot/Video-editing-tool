/** What changed: the open timeline beside an earlier version of it, or beside another timeline. Every difference can be looked at and, where there is a way, taken back. */
import { clockTime, exactFps, timelinesOf, type Difference, type DifferenceKind, type Project, type Sequence } from '@cutroom/core';
import { ArrowRightToLine, Layers, Minus, MoveHorizontal, Palette, Plus, Ratio, Replace, Scissors, Type, Undo2, Volume2, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { keysOf } from '../keys/store';
import { ago, plural } from '../lib/format';
import { comboOf } from '../lib/shortcuts';
import { dayAndTime, versionName } from '../shelf/versions';
import { openWindow } from '../shelf/windows';
import { run, select, undo, useProject, useProjectStore, useSequence } from '../state/project';
import { seek } from '../state/transport';
import { Button, Dialog, Empty, IconButton, Segmented, Select, Spinner } from '../ui';
import css from './compare.module.css';
import { useEarlier, useVersions } from './earlier';
import { Pictures, type Aim, type Cut } from './Pictures';
import { carriedIn, KINDS, kindOf, leftOutOf, lengthsOf, othersOf, pairOf, spotOf, timelineIn, type Kind, type Side } from './sides';
import { closeCompare, useCompare, type Against } from './store';

export function CompareHost() {
  const { open, against } = useCompare();
  return open ? <WhatChanged first={against} /> : null;
}

/** From here on it helps to see only one kind. */
const FEW = 6;
/** Rows that are drawn at once. */
const PAGE = 200;

function WhatChanged({ first }: { first: Against | null }) {
  const project = useProject((p) => p);
  const now = useSequence((s) => s);
  const versions = useVersions(project.id);
  const others = useMemo(() => othersOf(project, now), [project.sequences, now.id]);
  const [asked, setAsked] = useState(first);
  /** The timeline inside of the version, when it is not the one that fits. */
  const [inside, setInside] = useState<string | null>(null);
  const nearest = versions && (versions.find((v) => v.name) ?? versions[0]);
  const against: Against | null = asked ?? (nearest ? { type: 'version', id: nearest.id } : versions && others[0] ? { type: 'timeline', id: others[0].id } : null);
  const earlier = useEarlier(project.id, against?.type === 'version' ? against.id : null);

  const source = against?.type === 'timeline' ? project : earlier;
  const from = source === 'failed' ? null : source;
  const thenId = from && (against!.type === 'timeline' ? against!.id : inside && from.sequences[inside] ? inside : timelineIn(from, project, now));
  const then = (thenId && from?.sequences[thenId]) || null;
  const version = versions?.find((v) => v.id === against?.id);
  const name = against?.type === 'timeline' ? then?.name : version && versionName(version);

  const choose = (value: string) => {
    const [type, id] = value.split(' ') as [Against['type'], string];
    setAsked({ type, id });
    setInside(null);
  };
  const options = [
    ...(versions ?? []).map((v) => ({ value: `version ${v.id}`, label: versionName(v), about: v.name ? dayAndTime(v.savedAt) : ago(v.savedAt) })),
    ...others.map((s) => ({ value: `timeline ${s.id}`, label: s.name, about: 'Another timeline in this project' })),
  ];
  const nothing = versions && !against;
  return (
    <Dialog
      open onClose={closeCompare} width={nothing ? 520 : 1180} title="What changed"
      about={nothing ? undefined : `"${now.name}" as it is now, beside an earlier version of it or another timeline.`}
    >
      {nothing ? (
        <Empty title="There is nothing to compare with yet." actions={<Button variant="primary" onClick={() => { closeCompare(); openWindow({ type: 'version', project }); }}>Save a version now</Button>}>
          An earlier version is kept every few minutes while you work. Save one with a name before you change something bigger.
        </Empty>
      ) : (
        <Comparing
          key={`${against?.id} ${thenId}`} project={project} now={now} from={from} then={then} name={name ?? 'Before'} other={against?.type === 'timeline'} failed={source === 'failed'}
          choice={
            <>
              <Select label="Compare with" value={against && `${against.type} ${against.id}`} placeholder="Looking for versions" options={options} onChange={choose} />
              {against?.type === 'version' && from && timelinesOf(from, thenId).length > 1 && (
                <Select label="Timeline in that version" value={thenId} options={timelinesOf(from, thenId).map((s) => ({ value: s.id, label: s.name, about: s.id === now.id ? 'This timeline, as it was' : 'Another timeline in that version' }))} onChange={setInside} />
              )}
              {against?.type === 'version' && from && !from.sequences[now.id] && <p className={css.note}>"{now.name}" was not in the project yet.</p>}
            </>
          }
        />
      )}
    </Dialog>
  );
}

const ICONS: Record<DifferenceKind, LucideIcon> = { new: Plus, gone: Minus, moved: MoveHorizontal, trimmed: Scissors, swapped: Replace, words: Type, look: Palette, sound: Volume2, track: Layers, frame: Ratio };
const canGoBack = ({ back }: Difference): boolean => typeof back !== 'string';

function Comparing({ project, now, from, then, name, other, failed, choice }: { project: Project; now: Sequence; from: Project | null; then: Sequence | null; name: string; other: boolean; failed: boolean; choice: ReactNode }) {
  const pair = useMemo(() => then && from && pairOf(then, now, project, from), [then, now, project.assets, project.sequences]);
  const cuts = useMemo((): Record<Side, Cut> | null => pair && from && {
    then: { project: { ...from, sequences: { ...from.sequences, [pair.then.id]: pair.then } }, seq: pair.then, name },
    now: { project, seq: now, name: other ? now.name : 'Now' },
  }, [pair, from, project, name, other]);
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [picked, setPicked] = useState<string | null>(null);
  const [aim, setAim] = useState<Aim | null>(null);
  const [most, setMost] = useState(PAGE);
  const list = useRef<HTMLUListElement>(null);
  /** Whether the row that is picked takes the keyboard along. */
  const follows = useRef(false);
  /** What to go to when the timelines have been compared again: the row that takes this place, or a difference that is back. */
  const next = useRef<number | string | null>(0);
  /** Steps of the undo list that were made here, and what each took back. */
  const made = useRef(new Map<number, string>());
  const newest = useProjectStore((s) => s.history.past.at(-1)?.id);

  const all = pair?.comparison.differences ?? [];
  const kinds = KINDS.filter(({ value }) => all.some((d) => kindOf(d) === value));
  const shown = kinds.some(({ value }) => value === kind) ? kind : 'all';
  const rows = shown === 'all' ? all : all.filter((d) => kindOf(d) === shown);
  const chosen = rows.find((d) => d.id === picked) ?? null;
  const possible = rows.filter(canGoBack);

  const pick = (d: Difference, focus = false) => {
    setPicked(d.id);
    setAim(spotOf(d, exactFps(now.fps)));
    follows.current = focus;
    if (rows.indexOf(d) >= most) setMost(rows.indexOf(d) + 1);
  };
  useEffect(() => {
    if (!pair || next.current === null) return;
    const [to, begins] = [next.current, picked === null && !made.current.size];
    next.current = null;
    const row = typeof to === 'number' ? rows[Math.min(to, rows.length - 1)] : rows.find((d) => d.id === to);
    if (row) pick(row, !begins);
  }, [pair]);
  // The row may be a new one, so it is only there after it was drawn.
  useEffect(() => {
    if (follows.current) list.current?.querySelector<HTMLElement>('[aria-current]')?.focus();
    follows.current = false;
  }, [aim]);

  const takeBack = (which: Difference[]) => {
    const ids = which.map((d) => d.id);
    next.current = rows.indexOf(which[0]!);
    if (!run('take_back', { from: pair!.back.seq, sequences: pair!.back.sequences, ids }, which.length > 1 ? { groupTitle: `Take back ${plural(which.length, 'change')}` } : {})) next.current = null;
    else made.current.set(useProjectStore.getState().history.past.at(-1)!.id, ids[0]!);
  };
  const undoable = newest !== undefined && made.current.has(newest);
  const undoLast = () => {
    next.current = made.current.get(newest!)!;
    undo();
  };
  const latest = useRef(undoLast);
  latest.current = undoLast;
  useEffect(() => {
    if (!undoable) return;
    const press = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || !keysOf('app.undo').includes(comboOf(event))) return;
      event.preventDefault();
      latest.current();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [undoable]);

  const walk = (event: KeyboardEvent) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const to = by && rows[rows.findIndex((d) => d.id === picked) + by];
    if (!to) return;
    event.preventDefault();
    pick(to, true);
  };
  const showOnTimeline = (d: Difference) => {
    closeCompare();
    seek(d.now.at);
    select(d.clipIds);
  };
  return (
    <div className={css.window}>
      <div className={css.side}>
        <div className={css.choice}><span>Compared with</span>{choice}</div>
        {!pair ? !failed && <span className={css.loading}><Spinner /> Opening it</span> : (
          <>
            <p className={css.sum}><b>{all.length ? plural(all.length, 'change') : 'Nothing is different.'}</b> {lengthsOf(pair.comparison, other ? name : undefined)} {carriedIn(pair.comparison)}</p>
            {pair.returned && <p className={css.note}>{now.cameFrom ? leftOutOf(now.name, name) : leftOutOf(name, now.name)}</p>}
            {all.length > FEW && kinds.length > 1 && (
              <Segmented label="Which changes" className={css.kinds} value={shown} onChange={setKind} options={[{ value: 'all', label: 'All' }, ...kinds.map(({ value, label }) => ({ value, label, title: `${label}: ${plural(all.filter((d) => kindOf(d) === value).length, 'change')}` }))]} />
            )}
            <ul ref={list} aria-label="Changes" onKeyDown={walk}>
              {rows.slice(0, most).map((d) => <Row key={d.id} difference={d} fps={exactFps(now.fps)} on={d === chosen} onPick={() => pick(d)} onTakeBack={() => takeBack([d])} onShow={() => showOnTimeline(d)} />)}
              {rows.length > most && <li><Button size="sm" variant="ghost" block onClick={() => setMost(most + PAGE)}>Show more ({rows.length - most} left)</Button></li>}
            </ul>
            <div className={css.actions}>
              <Button size="sm" disabled={!undoable} title={undoable ? 'Undoes what you took back last' : 'Nothing was taken back here yet'} onClick={undoLast}>Undo</Button>
              {possible.length > 1 && <Button size="sm" icon={<Undo2 size={13} />} title={shown === 'all' ? `Makes this timeline what it is in "${name}". One undo brings everything back.` : 'All that are in the list now. One undo brings everything back.'} onClick={() => takeBack(possible)}>Take {shown === 'all' ? `all ${possible.length}` : `these ${possible.length}`} back</Button>}
            </div>
          </>
        )}
      </div>
      {cuts && pair ? <Pictures cuts={cuts} pair={pair} aim={aim} chosen={chosen} /> : (
        <div className={css.waits}>{failed ? <Empty title="This version cannot be opened.">Choose another one on the left.</Empty> : <Spinner size={20} />}</div>
      )}
    </div>
  );
}

function Row({ difference, fps, on, onPick, onTakeBack, onShow }: { difference: Difference; fps: number; on: boolean; onPick: () => void; onTakeBack: () => void; onShow: () => void }) {
  const { kind, what, how, along, back, now, clipIds } = difference;
  const Icon = ICONS[kind];
  const whole = kind === 'frame' || kind === 'track';
  const why = typeof back === 'string' ? back : null;
  return (
    <li data-on={on || undefined}>
      <button type="button" className={css.row} aria-current={on || undefined} onClick={onPick}>
        <Icon size={14} />
        <span><b>{what}</b> {how}</span>
        {!whole && <time>{clockTime(now.at / fps)}</time>}
      </button>
      {on && (
        <div className={css.more}>
          {along.length > 0 && <p>With it: {along.slice(0, 4).join(', ')}{along.length > 4 && ` and ${along.length - 4} more`}.</p>}
          {why && <p>This cannot be taken back alone. {why}</p>}
          <div>
            <Button size="sm" variant="outline" icon={<Undo2 size={13} />} disabled={!!why} title={why ?? 'Makes this one as it was. Everything else stays.'} onClick={onTakeBack}>Take this back</Button>
            {!whole && <IconButton size="sm" label={clipIds.length ? 'Close this and go to it on the timeline' : 'Close this and go to its place on the timeline'} icon={<ArrowRightToLine size={13} />} onClick={onShow} />}
          </div>
        </div>
      )}
    </li>
  );
}
