/** What is said in a finished clip. One wrong word is put right here, and a sentence too many is cut out, without the whole editor. */
import { cutOf, type Project } from '@cutroom/core';
import { X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useShots } from '../../ai/shots';
import { secondsOf } from '../../editor/panels/transcript/cut';
import { FindBar, useFind } from '../../editor/panels/transcript/Find';
import { saveFix } from '../../editor/panels/transcript/fixes';
import { GetTimelineWords } from '../../editor/panels/transcript/GetTimelineWords';
import { useHeard } from '../../editor/panels/transcript/heard';
import { useNames } from '../../editor/panels/transcript/Speakers';
import { doubtsIn, sameElsewhere, type Span, type SpokenWord } from '../../editor/panels/transcript/text';
import { cutWords, placesOf, timelineClock, useTimelineWords } from '../../editor/panels/transcript/timeline';
import { Words, type WordsHandle } from '../../editor/panels/transcript/Words';
import wordsCss from '../../editor/panels/transcript/words.module.css';
import { plural } from '../../lib/format';
import { seekSeconds } from '../../state/transport';
import { Button, IconButton, Tip } from '../../ui';
import css from './review.module.css';

export function ClipWords() {
  const { project, words } = useTimelineWords();
  const { missing, loading } = useHeard();
  if (words.length) return <Script project={project} words={words} />;
  return <div className={css.wordless}>{missing.length ? <GetTimelineWords assets={missing} /> : <p>{loading ? 'Loading the words…' : 'Nobody speaks in this clip.'}</p>}</div>;
}

function Script({ project, words }: { project: Project; words: SpokenWord[] }) {
  const seq = project.sequences[project.activeSequenceId]!;
  const [selection, setSelection] = useState<Span | null>(null);
  const view = useRef<WordsHandle>(null);
  const find = useFind(words, (span) => view.current?.reveal(span.from));
  const { names, form } = useNames(words);
  const places = useMemo(() => placesOf(seq), [seq]);
  const doubt = useMemo(() => doubtsIn(words), [words]);
  const marks = useMemo(() => ({ doubt, found: find.found, 'now-found': find.found[find.at] ? [find.found[find.at]!] : [] }), [doubt, find.found, find.at]);
  useShots(useMemo(() => [...new Set(words.map((w) => w.assetId))], [words]));
  // When words come or go, the others move, and the selection would lie on the wrong ones.
  useEffect(() => setSelection(null), [words.length]);
  const cut = (span: Span) => {
    if (cutWords(words, span, places)) setSelection(null);
  };
  const shown = selection && selection.to < words.length ? selection : null;
  return (
    <div className={css.words}>
      <header><FindBar {...find} placeholder="Find in this clip" /></header>
      <Words
        ref={view} words={words} label="What is said in this clip. Click a word to go there, double-click it to correct it"
        clock={timelineClock} selection={shown} onSelect={setSelection} onWord={(at) => words[at] && seekSeconds(words[at].start)} onDelete={cut}
        marks={marks} names={names} fix={{ others: (span) => sameElsewhere(words, span).length, save: (span, text, everywhere) => saveFix(words, span, text, everywhere) }}
      />
      {shown ? (
        <div className={wordsCss.actions} role="toolbar" aria-label="With the selected words">
          <small>{plural(shown.to - shown.from + 1, 'word')}, {secondsOf([cutOf(words, shown, places)]).toFixed(1)} seconds <IconButton size="sm" label="Clear the selection" shortcut="esc" icon={<X size={12} />} onClick={() => setSelection(null)} /></small>
          <Tip label="Cuts these words out of this clip and closes the gap" shortcut="del"><Button size="sm" variant="primary" onClick={() => cut(shown)}>Cut out</Button></Tip>
        </div>
      ) : <p>Double-click a word to correct it, here and in every other clip of this recording. Select words to cut them out.</p>}
      {form}
    </div>
  );
}
