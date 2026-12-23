/** The table in the middle of the window: every line of the original with its translation beside it. */
import { exactFps } from '@cutroom/core';
import { Play, RotateCw } from 'lucide-react';
import { memo, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { clock } from '../../lib/format';
import { getSequence } from '../../state/project';
import { getPlayer } from '../../state/transport';
import { Button, IconButton, Tag, TextArea, Tip } from '../../ui';
import css from './dub.module.css';
import { fitOf, fromList, type Fit, type LineRow } from './rows';

const listen = ({ at, until }: LineRow): void => {
  const fps = exactFps(getSequence().fps);
  getPlayer()?.play({ from: Math.round(at! * fps), to: Math.round(until! * fps) });
};

/** Enter goes on to the next line. In a title it can be meant, with shift it always is. */
function next(event: KeyboardEvent<HTMLTextAreaElement>): void {
  if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
  event.preventDefault();
  const fields = [...event.currentTarget.closest('ul')!.querySelectorAll('textarea')];
  fields[fields.indexOf(event.currentTarget) + 1]?.focus();
}

interface LinesProps {
  rows: readonly LineRow[];
  /** What stands beside a line. */
  textOf: (row: LineRow) => string;
  onText: (key: string, text: string) => void;
  language: string | null;
  /** Nothing can be typed while the texts are being written. */
  locked: boolean;
  /** Why a row could not be spoken. */
  failed: (row: LineRow) => string | undefined;
  /** The row to begin with. */
  first?: string | null;
  /** Rows that are said once more with the same words, on a timeline that is translated already. */
  again?: { keys: ReadonlySet<string>; flip: (key: string) => void };
}

export function Lines({ rows, textOf, onText, language, locked, failed, first, again }: LinesProps) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const field = first && list.current?.querySelector<HTMLTextAreaElement>(`li[data-key="${CSS.escape(first)}"] textarea`);
    if (!field) return;
    field.scrollIntoView({ block: 'center' });
    field.focus();
  }, [first]);
  const written = rows.findIndex((row) => row.written);
  return (
    <ul ref={list} className={css.lines} aria-busy={locked}>
      {rows.map((row, i) => (
        <Line
          key={row.key} row={row} text={textOf(row)} onText={onText} language={language} locked={locked || !language} failed={failed(row)} heading={i === written ? 'On the screen' : undefined}
          {...(again ? { marked: again.keys.has(row.key), onAgain: again.flip } : {})}
        />
      ))}
    </ul>
  );
}

interface LineProps {
  row: LineRow;
  text: string;
  onText: (key: string, text: string) => void;
  language: string | null;
  locked: boolean;
  failed: string | undefined;
  heading: string | undefined;
  marked?: boolean;
  onAgain?: (key: string) => void;
}

const Line = memo(function Line({ row, text, onText, language, locked, failed, heading, marked, onAgain }: LineProps) {
  return (
    <>
      {heading && <li className={css.heading}>{heading}</li>}
      <li data-key={row.key} data-changed={(row.now !== undefined && (marked || text.trim() !== row.now)) || undefined}>
        {row.at === undefined ? <span /> : <button type="button" className={css.time} aria-label={`Listen to "${row.text}"`} onClick={() => listen(row)}><Play size={9} fill="currentColor" /><time>{clock(row.at)}</time></button>}
        <p>{row.speaker && <b>{row.speaker}</b>}{row.text}</p>
        <div>
          <TextArea rows={Math.max(1, Math.ceil(text.length / 36))} aria-label={`"${row.text}" in the other language`} lang={language ?? ''} dir="auto" value={text} disabled={locked} invalid={Boolean(failed)} onChange={(e) => onText(row.key, e.target.value)} onKeyDown={next} />
          {failed && <small className={css.failed}>{failed}</small>}
        </div>
        <span className={css.fit}>
          <FitTag fit={fitOf(row, text)} />
          {onAgain && <IconButton size="sm" label={marked ? 'Leave it as it is' : 'Say it once more in the same words'} on={marked ?? false} icon={<RotateCw size={12} />} onClick={() => onAgain(row.key)} />}
        </span>
      </li>
    </>
  );
});

function FitTag({ fit: { is, pace } }: { fit: Fit }) {
  if (is === 'fine') return null;
  return is === 'hurried'
    ? <Tip label={`It takes longer to say than the original, so it plays about ${pace} times as fast. Shorter words sound calmer.`}><span><Tag tone="warn">×{pace}</Tag></span></Tip>
    : <Tip label="Even spoken fast it does not end in time, and runs into what comes next. Write it shorter."><span><Tag tone="danger">too long</Tag></span></Tip>;
}

/** Takes a translation that was made elsewhere. */
export function Paste({ rows, onDone, onCancel }: { rows: readonly LineRow[]; onDone: (texts: Record<string, string>) => void; onCancel: () => void }) {
  const [text, setText] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus(), []);
  const found = text.trim() ? fromList(rows, text) : null;
  const given = text.split('\n').filter((row) => row.trim()).length;
  const about = !text.trim() ? `One row for each of the ${rows.length} lines, in the same order. With the numbers of the copied lines in front, some may be missing.`
    : found ? `${Object.keys(found).length} of ${rows.length} lines found.`
    : `These are ${given} rows for ${rows.length} lines, so it is not clear what belongs where. Copy the lines, translate them with their numbers in front, and paste that.`;
  return (
    <div className={css.paste}>
      <TextArea ref={field} aria-label="The translation, one line per row" placeholder={'1. Hallo und willkommen zurück.\n2. …'} value={text} onChange={(e) => setText(e.target.value)} />
      <footer>
        <p data-bad={(text.trim() && !found) || undefined}>{about}</p>
        <Button onClick={onCancel}>Back to the lines</Button>
        <Button variant="primary" disabled={!found} onClick={() => onDone(found!)}>Use it</Button>
      </footer>
    </div>
  );
}
