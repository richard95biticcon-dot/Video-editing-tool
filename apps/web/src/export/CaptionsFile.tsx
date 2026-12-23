/** A file of captions: the lines as they will stand in it, and the way to words that nobody has written down yet. */
import { useMemo } from 'react';
import { GetTimelineWords } from '../editor/panels/transcript/GetTimelineWords';
import { heardOn } from '../editor/panels/transcript/heard';
import { clock, plural } from '../lib/format';
import { useProject, useProjectStore } from '../state/project';
import css from './export.module.css';
import type { Form } from './form';
import { cuesOf, stretchOf, toFile } from './settings';

export function CaptionsFile({ form: { files, format, settings: { range } } }: { form: Form }) {
  const project = useProject((p) => p);
  const transcripts = useProjectStore((s) => s.transcripts);
  const missing = useMemo(() => heardOn(project, files.flatMap((f) => (f.said ? [] : [f.seq])), transcripts).missing, [project, files, transcripts]);
  const first = files.find((f) => f.said)?.seq;
  const cues = useMemo(() => (first ? cuesOf(project, first, transcripts, stretchOf(first, range)) : []), [project, first, transcripts, range]);
  return (
    <>
      {missing.length > 0 && <GetTimelineWords assets={missing} />}
      {first && (
        <section>
          <div className={css.title}>
            <h4>What will be in it</h4>
            <small>{plural(cues.length, 'line')}{files.length > 1 && ` in "${first.name}"`}</small>
          </div>
          {format.id === 'txt' ? <p className={css.said}>{toFile(cues, 'txt')}</p> : <ol className={css.said}>{cues.map((c) => <li key={c.start}><time>{clock(c.start)}</time>{c.text}</li>)}</ol>}
        </section>
      )}
    </>
  );
}
