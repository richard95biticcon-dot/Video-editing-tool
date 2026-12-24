import type { PaperLine, Take } from '@cutroom/core';
import { Check, Ellipsis, Plus, Search, Square, Volume2 } from 'lucide-react';
import { Fragment, memo, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { clock, plural } from '../../lib/format';
import { undo } from '../../state/project';
import { Button, Empty, IconButton, Input, Menu } from '../../ui';
import { search } from '../panels/transcript/text';
import { Fix, type Fixing } from './Fix';
import { asTheyAre, fatesOf, marksOf, newEntry, runsOf, whyNot, withNew, withRest, withWords, wordsTouched, type Entry, type Script } from './lines';
import { hear, stopHearing, useHearing } from './listening';
import css from './paper.module.css';

interface SaidProps {
  scripts: Script[];
  paper: PaperLine[];
  colors: ReadonlyMap<string, string>;
  /** New lines go behind this one. */
  after: string | null;
  /** Transcripts are being made. */
  reading: boolean;
  /** Something to do before all of it can be read. */
  notice?: ReactNode;
  onWrite: (lines: Entry[]) => void;
  onRecordings: () => void;
  onForget: (assetId: string) => void;
}

const keyOf = (line: Take): string => `${line.assetId}:${line.words[0]!.index}`;

/** The scripts of the recordings, line by line. A click uses a line or takes it off again, two correct it; marked words are used on their own. */
export function Said({ scripts, paper, colors, after, reading, notice, onWrite, onRecordings, onForget }: SaidProps) {
  const [query, setQuery] = useState('');
  const [fixing, setFixing] = useState<Fixed | null>(null);
  /** The list before the last click on a line. */
  const clicked = useRef<{ id: string; paper: PaperLine[] } | null>(null);
  const lines = useMemo(() => new Map(scripts.flatMap((s) => s.lines).map((l) => [keyOf(l), l])), [scripts]);
  const assetOf = (line: Take) => scripts.find((s) => s.asset.id === line.assetId)!.asset;

  const toggle = (row: HTMLElement) => {
    const line = lines.get(row.dataset.line!);
    if (!line) return;
    clicked.current = { id: row.dataset.line!, paper };
    const [{ used, out }] = fatesOf({ asset: assetOf(line), lines: [line] }, paper) as [ReturnType<typeof fatesOf>[number]];
    if (used.length) onWrite(asTheyAre(paper.filter((l) => !used.includes(l))));
    else if (out) onWrite(paper.map(({ id }) => (id === out.id ? { id, out: null } : { id })));
    else onWrite(withNew(paper, [newEntry(line)], after));
  };
  const onClick = (event: MouseEvent<HTMLElement>) => {
    const row = (event.target as Element).closest<HTMLElement>('[data-line]');
    const button = row && (event.target as Element).closest('button');
    if (button) {
      if (button.hasAttribute('data-fix')) return;
      const line = lines.get(row.dataset.line!)!;
      if (useHearing.getState().id === row.dataset.line) stopHearing();
      else hear([{ id: row.dataset.line!, asset: assetOf(line), start: Math.max(0, line.start - 0.05), end: line.end + 0.08 }]);
      return;
    }
    const marked = event.detail === 1 ? markedIn(event.currentTarget, lines) : [];
    const mark = row && event.detail === 2 ? markIn(row.querySelector('p')!) : undefined;
    window.getSelection()?.removeAllRanges();
    if (marked.length) onWrite(withWords(paper, marked, after));
    else if (row && event.detail < 2) toggle(row);
    else if (row && event.detail === 2) {
      // The first of the two clicks has used the line or taken it off, which nobody meant.
      if (clicked.current?.id === row.dataset.line && clicked.current!.paper !== paper) undo();
      setFixing({ id: row.dataset.line!, ...(mark ? { mark } : {}) });
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const here = (event.target as Element).closest<HTMLElement>('p[role="button"]');
    if (!here) return;
    if (event.key === 'Enter' || event.key === ' ') toggle(here.closest<HTMLElement>('[data-line]')!);
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const all = [...event.currentTarget.querySelectorAll<HTMLElement>('p[role="button"]')];
      all[all.indexOf(here) + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
    } else return;
    event.preventDefault();
  };

  return (
    <section className={css.side} aria-label="What was said">
      <header>
        <h3>What was said</h3>
        <div className={css.search}><Search size={13} /><Input value={query} aria-label="Find a line" placeholder="Find a line" onChange={(e) => setQuery(e.target.value)} /></div>
        <IconButton size="sm" label="Add recordings" icon={<Plus size={14} />} onClick={onRecordings} />
      </header>
      {notice}
      {scripts.length ? (
        <div className={css.scroll} onClick={onClick} onKeyDown={onKeyDown}>
          {scripts.map((script) => <Recording key={script.asset.id} script={script} paper={paper} colors={colors} query={query} reading={reading} fixing={fixing} onFixing={setFixing} onWrite={onWrite} onForget={onForget} />)}
        </div>
      ) : <Empty title="No recordings yet" actions={<Button icon={<Plus size={13} />} onClick={onRecordings}>Add recordings</Button>}>Choose the files in which somebody speaks. One is enough; several can be mixed.</Empty>}
    </section>
  );
}

/** The line that is being corrected. */
type Fixed = { id: string } & NonNullable<Fixing>;

function Recording({ script, paper, colors, query, reading, fixing, onFixing, onWrite, onForget }: Pick<SaidProps, 'paper' | 'colors' | 'reading' | 'onWrite' | 'onForget'> & { script: Script; query: string; fixing: Fixed | null; onFixing: (fixing: Fixed | null) => void }) {
  const { asset, lines } = script;
  const fates = useMemo(() => fatesOf(script, paper), [script, paper]);
  const found = useMemo(() => (query.trim() ? new Set(search(script.words, query).flatMap(({ from, to }) => script.words.slice(from, to + 1).map((w) => w.index))) : null), [script, query]);
  const shown = lines.flatMap((line, i) => (!found || line.words.some((w) => found.has(w.index)) ? [i] : []));
  const rest = lines.filter((_, i) => !fates[i]!.used.length && !whyNot(fates[i]!));
  return (
    <section>
      <h4>
        <span title={asset.name}>{asset.name}</span>
        <small>{clock(asset.duration)}{lines.length > 0 && `, ${plural(lines.length, 'line')}`}</small>
        <Menu align="end" trigger={<IconButton size="sm" label={`More for ${asset.name}`} icon={<Ellipsis size={14} />} />} entries={[
          { label: rest.length === lines.length ? 'Use all of it' : 'Use the rest of it too', disabled: !rest.length, why: 'All of it is on the list already.', run: () => onWrite(withRest(paper, script)) },
          { label: 'Use nothing of it', disabled: rest.length === lines.length, why: 'Nothing of it is on the list.', run: () => onWrite(asTheyAre(paper.filter((l) => l.assetId !== asset.id))) },
          'line',
          { label: 'Take the recording off this list', disabled: rest.length < lines.length, why: 'Some of its lines are in the cut.', run: () => onForget(asset.id) },
        ]} />
      </h4>
      {!lines.length && <p className={css.quiet}>{script.read ? 'Nobody speaks in it.' : reading ? 'Listening…' : 'Not read yet.'}</p>}
      {found && lines.length > 0 && !shown.length && <p className={css.quiet}>Not said here.</p>}
      <ol>
        {shown.map((i) => {
          const line = lines[i]!;
          const { used } = fates[i]!;
          const id = keyOf(line);
          return <Line key={line.words[0]!.index} id={id} line={line} marks={used.length ? marksOf(line.words, used) : ''} why={whyNot(fates[i]!)} speaker={line.speaker !== lines[i - 1]?.speaker || found ? line.speaker : undefined} color={line.speaker && colors.get(line.speaker)} fixing={fixing?.id === id ? fixing : null} onFixing={onFixing} />;
        })}
      </ol>
    </section>
  );
}

/** `marks` says which words are used, when some are. `why` is the reason for a line that was left out. */
const Line = memo(function Line({ id, line, marks, why, speaker, color, fixing, onFixing }: { id: string; line: Take; marks: string; why: string | undefined; speaker: string | undefined; color: string | undefined; fixing: Fixed | null; onFixing: (fixing: Fixed | null) => void }) {
  const playing = useHearing((s) => s.id === id);
  const runs = runsOf(line.words, marks);
  return (
    <li data-line={id} data-state={marks ? 'used' : why === undefined ? 'free' : 'out'} data-playing={playing || undefined}>
      <button type="button" tabIndex={-1} aria-label={playing ? 'Stop' : 'Listen to this line'} title={playing ? 'Stop' : 'Listen'}>{playing ? <Square size={11} fill="currentColor" /> : <><time>{clock(Math.floor(line.start))}</time><Volume2 size={13} /></>}</button>
      <div>
        {speaker && <b style={{ '--c': color } as CSSProperties}>{speaker}</b>}
        <p role="button" tabIndex={0} aria-pressed={Boolean(marks)}>{runs.map(({ text, on }, i) => <Fragment key={i}>{i > 0 && ' '}{on ? text : <i>{text}</i>}</Fragment>)}</p>
        {why && <small>{why}</small>}
      </div>
      <Fix className={css.faint} line={{ assetId: line.assetId, from: line.words[0]!.index, to: line.words.at(-1)!.index }} fixing={fixing} onFixing={(next) => onFixing(next && { id, ...next })} />
      {marks && <Check size={13} />}
    </li>
  );
});

/** The words that are marked in the list, line by line. */
function markedIn(list: HTMLElement, lines: ReadonlyMap<string, Take>): { entry: Entry; start: number; end: number }[] {
  const marked = window.getSelection();
  if (!marked?.rangeCount || marked.isCollapsed) return [];
  const range = marked.getRangeAt(0);
  return [...list.querySelectorAll<HTMLElement>('[data-line]')].flatMap((row) => {
    const text = row.querySelector('p')!;
    const line = lines.get(row.dataset.line!);
    const part = line && range.intersectsNode(text) ? wordsTouched(line, offsetIn(text, range.startContainer, range.startOffset) ?? 0, offsetIn(text, range.endContainer, range.endOffset) ?? Infinity) : null;
    if (!line || !part) return [];
    const words = line.words.filter((w) => w.index >= part.from && w.index <= part.to);
    return [{ entry: newEntry(line, part), start: words[0]!.start, end: words.at(-1)!.end }];
  });
}

/** The letters of a line that are marked, as with a double click on one of its words. */
export function markIn(text: HTMLElement): readonly [number, number] | undefined {
  const marked = window.getSelection();
  const range = marked?.rangeCount && !marked.isCollapsed ? marked.getRangeAt(0) : undefined;
  const from = range && offsetIn(text, range.startContainer, range.startOffset);
  return from == null ? undefined : [from, from + range!.toString().trimEnd().length];
}

/** How many letters into a text a place in the page is. Null when it lies outside. */
function offsetIn(text: HTMLElement, node: Node, offset: number): number | null {
  if (!text.contains(node)) return null;
  const before = document.createRange();
  before.setStart(text, 0);
  before.setEnd(node, offset);
  return before.toString().length;
}
