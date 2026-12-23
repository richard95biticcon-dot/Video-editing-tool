import type { Asset, ClipCandidate } from '@cutroom/core';
import { X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { saveFix } from '../../editor/panels/transcript/fixes';
import { FindBar, useFind } from '../../editor/panels/transcript/Find';
import { useNames } from '../../editor/panels/transcript/Speakers';
import { doubtsIn, sameElsewhere, spanOf, textOf, type Span, type SpokenWord } from '../../editor/panels/transcript/text';
import { Words, type WordsHandle } from '../../editor/panels/transcript/Words';
import wordsCss from '../../editor/panels/transcript/words.module.css';
import { cx, plural } from '../../lib/format';
import { endLive, run, useProject } from '../../state/project';
import { Button, IconButton, Tip } from '../../ui';
import { mark, openOn, setEdge, trim } from './edits';
import { plain } from './finder';
import { endAt, type Line } from './moments';
import { seekStage, stageClock } from './playback';
import css from './studio.module.css';

/** Everything that is said in the recording, with the moments marked in it. */
export function MomentWords({ asset, moment, words, lines, className }: { asset: Asset; moment: ClipCandidate | undefined; words: SpokenWord[]; lines: Line[]; className?: string }) {
  const candidates = useProject((p) => p.clip.candidates);
  const [selection, setSelection] = useState<Span | null>(null);
  const view = useRef<WordsHandle>(null);
  const find = useFind(words, (span) => view.current?.reveal(span.from));
  const { names, form } = useNames(words);

  const chosen = moment && spanOf(words, moment.start, moment.end);
  const opening = moment?.opening && spanOf(words, moment.opening.start, moment.opening.end);
  const kept = useMemo(
    () => candidates.filter((c) => c.assetId === asset.id && c.id !== moment?.id && (c.status === 'kept' || c.status === 'made')).flatMap((c) => spanOf(words, c.start, c.end) ?? []),
    [candidates, asset.id, moment?.id, words],
  );
  const doubt = useMemo(() => doubtsIn(words), [words]);
  const marks = useMemo(() => ({
    moment: chosen ? [chosen] : [], teaser: opening ? [opening] : [], kept, doubt, found: find.found, 'now-found': find.found[find.at] ? [find.found[find.at]!] : [],
  }), [chosen?.from, chosen?.to, opening?.from, opening?.to, kept, doubt, find.found, find.at]);

  useEffect(() => {
    setSelection(null);
    if (chosen) view.current?.reveal(chosen.from);
  }, [moment?.id, words.length > 0]);

  return (
    <section className={cx(css.words, className)} aria-label="Transcript">
      <header><FindBar {...find} placeholder="Find in the transcript" /></header>
      <Words
        ref={view}
        words={words}
        label="Transcript. Click a word to go there, drag over words to mark a moment"
        clock={stageClock}
        selection={selection}
        onSelect={setSelection}
        onWord={(at) => words[at] && seekStage(words[at].start)}
        marks={marks}
        names={names}
        fix={{ others: (span) => sameElsewhere(words, span).length, save: (span, text, everywhere) => saveFix(words, span, text, everywhere) }}
        grips={moment && chosen ? {
          span: chosen, onDone: endLive,
          onMove: (edge, at) => words[at] && trim(moment.id, edge, edge === 'end' ? endAt(lines, words[at].end) : words[at].start, lines),
        } : undefined}
      />
      {selection ? <Selected {...{ asset, moment, words, lines, selection }} onDone={() => setSelection(null)} /> : <p className={css.tip}>Drag over words to mark a moment. Double-click a word to correct it, click a name to change it.</p>}
      {form}
    </section>
  );
}

function Selected({ asset, moment, words, lines, selection, onDone }: { asset: Asset; moment: ClipCandidate | undefined; words: SpokenWord[]; lines: Line[]; selection: Span; onDone: () => void }) {
  const { start } = words[selection.from]!;
  const { end } = words[selection.to]!;
  const text = textOf(words, selection);
  const count = selection.to - selection.from + 1;
  const act = (work: () => void) => () => {
    work();
    onDone();
  };
  const inside = moment && start >= moment.start - 0.05 && end <= moment.end + 0.05 && start > moment.start + 0.05;
  const short = end - start < 1;
  return (
    <div className={wordsCss.actions} role="toolbar" aria-label="With the selected words">
      <small>{plural(count, 'word')}, {(end - start).toFixed(1)} seconds <IconButton size="sm" label="Clear the selection" shortcut="esc" icon={<X size={12} />} onClick={onDone} /></small>
      <Tip label={short ? 'Select at least a second of speech' : 'Adds these words as a moment you keep'}>
        <span><Button size="sm" variant="primary" disabled={short} onClick={act(() => mark(asset.id, start, end, text, lines))}>New moment</Button></span>
      </Tip>
      {moment && (
        <>
          <Button size="sm" disabled={start >= moment.end - 1} onClick={act(() => setEdge(moment.id, 'start', start, lines))}>Start here</Button>
          <Button size="sm" disabled={end <= moment.start + 1} onClick={act(() => setEdge(moment.id, 'end', endAt(lines, end), lines))}>End here</Button>
          {inside && <Tip label="Plays these words first, as a teaser"><Button size="sm" onClick={act(() => openOn(moment.id, { start, end }))}>Open on this</Button></Tip>}
          <Tip label="Shows these words on screen at the start"><Button size="sm" onClick={act(() => void run('set_candidate', { candidateId: moment.id, headline: plain(text).slice(0, 120) }))}>As headline</Button></Tip>
        </>
      )}
    </div>
  );
}
