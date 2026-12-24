/** Another line in the place of one that is on the timeline: every line of the recordings, and how much longer or shorter the video gets with it. */
import { findClip, judgeTakes, type Take } from '@cutroom/core';
import { Search, Square, Volume2 } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { create } from 'zustand';
import { ensureTranscripts } from '../../ai/actions';
import { clock, plural } from '../../lib/format';
import { showError, toast } from '../../state/app';
import { getProject, getSequence, run, select, undo, useProject, useProjectStore } from '../../state/project';
import { seek } from '../../state/transport';
import { Button, Dialog, Empty, Input } from '../../ui';
import { offerCamera } from '../cameras/actions';
import { frameLater } from '../cameras/later';
import { search } from '../panels/transcript/text';
import type { Stretch } from './Fix';
import { runsOf, scriptOf, type Script } from './lines';
import { hear, stopHearing, useHearing } from './listening';
import css from './paper.module.css';
import { keyOf, markedIn } from './Said';
import { lastsFor, longerBy, otherTakes, saidNow, stretchOf, stretchTo } from './swap';

const useLine = create<{ open: { clipIds: string[] } | null }>(() => ({ open: null }));

/** Lets somebody choose what is said in the place of these clips. */
export const askLine = (clipIds: string[]): void => useLine.setState({ open: { clipIds } });
const close = () => useLine.setState({ open: null });

export function LineHost() {
  const open = useLine((s) => s.open);
  return open && <LineDialog clipIds={open.clipIds} />;
}

function LineDialog({ clipIds }: { clipIds: string[] }) {
  const project = useProject((p) => p);
  const transcripts = useProjectStore((s) => s.transcripts);
  const now = useMemo(() => saidNow(getProject(), getSequence(), transcripts, clipIds), []);
  const { read, unread, unseen } = useMemo(() => otherTakes(project, now ?? { assetId: '', seen: false }), [project.assets]);
  const scripts = useMemo(() => read.flatMap(({ id }) => scriptOf(project, id, transcripts) ?? []).filter((s) => s.lines.length), [read, transcripts]);
  const lines = useMemo(() => new Map(scripts.flatMap((s) => s.lines).map((l) => [keyOf(l), l])), [scripts]);
  const why = useMemo(() => new Map(judgeTakes([...lines.values()]).map((l) => [keyOf(l), l.out])), [lines]);
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState<Stretch | null>(null);
  const [reading, setReading] = useState(false);
  useEffect(() => stopHearing, []);
  if (!now) return null;

  const put = (line: Stretch) => {
    const how = { group: `line ${Date.now()}`, groupTitle: 'Put another line here' };
    const done = run('swap_line', { clipIds, line }, how);
    if (!done) return;
    const { clipId, start, longerBy: more, inTheMiddle: middle } = done.output;
    close();
    select([clipId]);
    seek(findClip(getSequence(), clipId)!.clip.start);
    const captioned = getSequence().tracks.some((t) => t.role === 'captions' && t.clips.length);
    toast('Another line is said there now.', { tone: 'ok', detail: `The video is ${longerBy(more, 0)}${captioned ? ', and the captions say the new words' : ''}.`, action: { label: 'Undo', run: undo } });
    if (middle) frameLater(middle, how);
    // Where the voice comes first, the picture changes up to a second after the line.
    else offerCamera(start, start + now.seconds + more + 1, 'The picture jumps at the new line.');
  };
  const listen = async () => {
    setReading(true);
    try {
      await ensureTranscripts(unread.map((a) => a.id));
    } catch (error) {
      showError(error, 'That did not work.');
    }
    setReading(false);
  };
  const onClick = (event: MouseEvent<HTMLElement>) => {
    const row = (event.target as Element).closest<HTMLElement>('[data-line]');
    const line = row && lines.get(row.dataset.line!);
    if (line && (event.target as Element).closest('button')) {
      if (useHearing.getState().id === keyOf(line)) return stopHearing();
      return hear([{ id: keyOf(line), asset: project.assets[line.assetId]!, start: Math.max(0, line.start - 0.05), end: line.end + 0.08 }]);
    }
    const marked = event.detail === 1 && !event.shiftKey ? markedIn(event.currentTarget, lines) : [];
    window.getSelection()?.removeAllRanges();
    if (marked.length) setChoice(marked.map(({ entry }) => ({ assetId: entry.assetId!, from: entry.from!, to: entry.to! })).reduce(stretchTo));
    else if (line && event.detail === 2) put(stretchOf(line));
    else if (line) setChoice((before) => (event.shiftKey ? stretchTo(before, stretchOf(line)) : stretchOf(line)));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const here = (event.target as Element).closest<HTMLElement>('p[role="button"]');
    if (!here) return;
    if (event.key === 'Enter' || event.key === ' ') setChoice(stretchOf(lines.get(here.closest<HTMLElement>('[data-line]')!.dataset.line!)!));
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const all = [...event.currentTarget.querySelectorAll<HTMLElement>('p[role="button"]')];
      all[all.indexOf(here) + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
    } else return;
    event.preventDefault();
  };

  const seconds = choice && lastsFor(project, transcripts, choice, now.speed);
  return (
    <Dialog
      open onClose={close} width={640} title="Another line" about={`In the place of ${now.text ? `"${now.text}"` : 'what is said in this clip'}, which takes ${now.seconds.toFixed(1)} s. What follows moves along, and captions say the new words.`}
      footer={
        <>
          <span className={css.how}>{seconds ? `${seconds.toFixed(1)} s, ${longerBy(seconds, now.seconds)}` : 'Click a line. With Shift you take several, and you can mark single words.'}</span>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" disabled={!choice} title={choice ? undefined : 'Choose a line first'} onClick={() => choice && put(choice)}>Put it here</Button>
        </>
      }
    >
      <section className={`${css.side} ${css.pick}`} aria-label="Lines of the recordings">
        <header><div className={css.search}><Search size={13} /><Input value={query} aria-label="Find a line" placeholder="Find a line" onChange={(e) => setQuery(e.target.value)} /></div></header>
        {unread.length > 0 && (
          <p className={css.notice}>
            <span>{reading ? 'Listening. This can take a while; the lines appear here.' : `What is said in ${unread.length === 1 ? `"${unread[0]!.name}"` : plural(unread.length, 'recording')} has not been read yet.`}</span>
            <Button size="sm" busy={reading} disabled={reading} onClick={() => void listen()}>Read what is said</Button>
          </p>
        )}
        {unseen.length > 0 && <p className={css.notice}><span>{`${unseen.length === 1 ? `"${unseen[0]!.name}" is` : `${plural(unseen.length, 'recording')} are`} left out, because this line is seen, and nobody was filmed saying what is in ${unseen.length === 1 ? 'it' : 'them'}.`}</span></p>}
        {scripts.length ? (
          <div className={css.scroll} onClick={onClick} onKeyDown={onKeyDown}>
            {scripts.map((script) => <Takes key={script.asset.id} script={script} query={query} choice={choice} why={why} isNow={(line) => line.assetId === now.assetId && line.words.some((w) => now.words.has(w.index))} />)}
          </div>
        ) : <Empty title="No lines yet">Once it is known what is said in the recordings, their lines are here.</Empty>}
      </section>
    </Dialog>
  );
}

function Takes({ script: { asset, lines, words }, query, choice, why, isNow }: { script: Script; query: string; choice: Stretch | null; why: ReadonlyMap<string, string | undefined>; isNow: (line: Take) => boolean }) {
  const found = useMemo(() => (query.trim() ? new Set(search(words, query).flatMap(({ from, to }) => words.slice(from, to + 1).map((w) => w.index))) : null), [words, query]);
  const shown = lines.filter((line) => !found || line.words.some((w) => found.has(w.index)));
  if (!shown.length) return null;
  return (
    <section>
      <h4><span title={asset.name}>{asset.name}</span><small>{clock(asset.duration)}</small></h4>
      <ol>{shown.map((line) => <Row key={keyOf(line)} line={line} choice={choice?.assetId === asset.id ? choice : null} about={isNow(line) ? 'Said there now' : why.get(keyOf(line))} />)}</ol>
    </section>
  );
}

function Row({ line, choice, about }: { line: Take; choice: Stretch | null; about: string | undefined }) {
  const playing = useHearing((s) => s.id === keyOf(line));
  const marks = line.words.map((w) => (choice && w.index >= choice.from && w.index <= choice.to ? '1' : '0')).join('');
  const chosen = marks.includes('1');
  return (
    <li data-line={keyOf(line)} data-state={chosen ? 'used' : 'free'} data-playing={playing || undefined}>
      <button type="button" tabIndex={-1} aria-label={playing ? 'Stop' : 'Listen to this line'} title={playing ? 'Stop' : 'Listen'}>{playing ? <Square size={11} fill="currentColor" /> : <><time>{clock(Math.floor(line.start))}</time><Volume2 size={13} /></>}</button>
      <div>
        <p role="button" tabIndex={0} aria-pressed={chosen}>{runsOf(line.words, chosen ? marks : '').map(({ text, on }, i) => <Fragment key={i}>{i > 0 && ' '}{on ? text : <i>{text}</i>}</Fragment>)}</p>
        {about && <small>{about}</small>}
      </div>
      <small>{(line.end - line.start).toFixed(1)} s</small>
    </li>
  );
}
