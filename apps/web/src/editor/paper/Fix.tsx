import { correctedWords } from '@cutroom/core';
import { Pencil, Play } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useProjectStore } from '../../state/project';
import { Button, IconButton, Popover, TextArea } from '../../ui';
import { saveFix } from '../panels/transcript/fixes';
import { textOf } from '../panels/transcript/text';
import { hear, stopHearing } from './listening';
import css from './paper.module.css';

/** The words of a line, by their numbers in the transcript. */
export interface Stretch {
  assetId: string;
  from: number;
  to: number;
}

/** Opened, and which letters are marked in it: those of the word that was clicked twice. */
export type Fixing = { mark?: readonly [number, number] | undefined } | null;

/** The pencil beside a line, and the line to write over. */
export function Fix({ line, fixing, onFixing, className }: { line: Stretch; fixing: Fixing; onFixing: (fixing: Fixing) => void; className?: string | undefined }) {
  return (
    <Popover
      open={fixing !== null} width={420} align="end"
      onOpenChange={(open) => {
        onFixing(open ? {} : null);
        if (!open) stopHearing();
      }}
      trigger={<IconButton size="sm" className={className} data-fix label="Correct what was heard" icon={<Pencil size={12} />} />}
    >
      <Words {...line} mark={fixing?.mark} onDone={() => onFixing(null)} />
    </Popover>
  );
}

function Words({ assetId, from, to, mark, onDone }: Stretch & { mark: readonly [number, number] | undefined; onDone: () => void }) {
  const words = useMemo(() => {
    const { project, transcripts } = useProjectStore.getState();
    return correctedWords(project!, assetId, transcripts[assetId]?.words ?? []).map((w) => ({ ...w, assetId }));
  }, []);
  const span = { from: words.findIndex((w) => w.index >= from), to: words.findLastIndex((w) => w.index <= to) };
  const heard = textOf(words, span);
  const [text, setText] = useState(heard);
  const changed = text.trim() !== '' && text.trim() !== heard;
  const save = () => {
    if (!changed) return;
    saveFix(words, span, text.trim(), false);
    stopHearing();
    onDone();
  };
  const asset = useProjectStore.getState().project!.assets[assetId]!;
  return (
    // What happens in here is not meant for the list it was opened from.
    <form className={css.fix} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); save(); }}>
      <TextArea
        value={text} rows={3} autoFocus aria-label="What was really said" onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.target.setSelectionRange(...(mark ?? [heard.length, heard.length]))}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey) return;
          e.preventDefault();
          save();
        }}
      />
      <footer>
        <small>Changes the text, not the video.</small>
        <Button size="sm" icon={<Play size={11} fill="currentColor" />} onClick={() => hear([{ id: `${assetId}:${from}`, asset, start: Math.max(0, words[span.from]!.start - 0.05), end: words[span.to]!.end + 0.08 }])}>Hear it</Button>
        <Button size="sm" type="submit" variant="primary" disabled={!changed} title={changed ? undefined : 'Write what is really said first'}>Correct</Button>
      </footer>
    </form>
  );
}
