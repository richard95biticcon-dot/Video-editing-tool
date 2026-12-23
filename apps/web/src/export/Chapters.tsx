/** The chapters that go into a file, as the list that is pasted under the video. */
import { chapterTime, chaptersUnseen, type Chapter } from '@cutroom/core';
import { Copy } from 'lucide-react';
import { withKeys } from '../lib/shortcuts';
import { Button } from '../ui';
import css from './export.module.css';
import type { Form, OutFile } from './form';
import { Notice } from './Notice';
import { copyChapters } from './posts';
import { takesChapters } from './settings';

/** Shorter videos have no room for as many as YouTube wants. */
const LONG_ENOUGH = 60;
const secondsOf = ({ plan: { request: { frames, fps: [num, den] } } }: OutFile): number => (frames * den) / num;

export function Chapters({ form: { files, format, preset } }: { form: Form }) {
  if (!takesChapters(format.id)) return null;
  const marked = files.flatMap((file) => (file.plan.request.chapters ? [{ file, chapters: file.plan.request.chapters }] : []));
  if (marked.length) return marked.map(({ file, chapters }) => <List key={file.seq.id} name={files.length > 1 ? file.seq.name : null} chapters={chapters} seconds={secondsOf(file)} />);
  if (preset.id !== 'youtube' || !files.some((f) => secondsOf(f) >= LONG_ENOUGH)) return null;
  return <Notice quiet>There are no chapters in it. They are markers of the kind Chapter: set one on the timeline{withKeys('edit.marker')}, and press the same key once more to name it. They go into the file, and you can copy them from here for under the video.</Notice>;
}

function List({ name, chapters, seconds }: { name: string | null; chapters: Chapter[]; seconds: number }) {
  const unseen = chaptersUnseen(chapters, seconds);
  return (
    <section>
      <div className={css.title}>
        <h4>Chapters</h4>
        <small>{chapters.length} go into the file{name && ` of "${name}"`}</small>
        <Button size="sm" icon={<Copy size={13} />} title="Copies the times and names, to paste into the text under the video" onClick={() => copyChapters(chapters, seconds)}>Copy the list</Button>
      </div>
      <ol className={css.said}>{chapters.map((c) => <li key={c.start}><time>{chapterTime(c)}</time>{c.title}</li>)}</ol>
      {unseen && <Notice quiet>{unseen} Other players show them all the same.</Notice>}
    </section>
  );
}
