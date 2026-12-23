/** Taking in what came back from a page: a file that is dropped, or a text that is pasted. Shows what it would bring before anything changes. */
import { lookInto, readNotes, runCommand, timelinesOf, type Letter, type Project, type SharedPage, type Taken } from '@cutroom/core';
import { CircleAlert, CircleCheck, Inbox, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { remember } from '../export/showing';
import { api } from '../lib/api';
import { hasFiles } from '../lib/drag';
import { ago, plural } from '../lib/format';
import { inOrder } from '../lib/names';
import { useProject, useProjectStore } from '../state/project';
import { filesFromDrop, pickFiles, type PickedFile } from '../state/uploads';
import { Button, Dialog, Select, Spinner, TextArea } from '../ui';
import css from './notes.module.css';
import { closeArrivals, notesIn, openArrivals, takeNotes, useNotes } from './store';

export function NotesHost() {
  const incoming = useNotes((s) => s.incoming);
  return incoming === null ? null : <Arrivals text={incoming} />;
}

/** Stands for a timeline that is not there, so that a video is passed over. */
const LEAVE_OUT = 'none';

/** What taking them in would do, without doing it. Null when it would change nothing. */
export function outcomeOf(project: Project, letters: Letter[], timelines: Record<string, string>): Taken | null {
  const { patches, output } = runCommand(project, 'take_notes', { letters, timelines });
  // Every edit notes when it was made.
  return patches.some(({ path }) => path[0] !== 'updatedAt') ? (output as Taken) : null;
}

function Arrivals({ text }: { text: string }) {
  const project = useProject((p) => p);
  const reading = useMemo(() => (text.trim() ? readNotes(text) : null), [text]);
  const letters = reading && 'letters' in reading ? reading.letters : [];
  const looking = usePagesOf(letters);
  /** Timelines chosen by hand, by the id of the video on the page. */
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const outcome = useMemo(() => (letters.length ? outcomeOf(project, letters, chosen) : null), [project, letters, chosen]);
  const [wrong, setWrong] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  const add = async (files: PickedFile[]) => {
    const texts = await Promise.all(files.map(({ file }) => notesIn(file)));
    const found = texts.filter((t) => t !== null);
    setWrong(files.length && !found.length ? `There are no notes in ${files.length === 1 ? `"${files[0]!.file.name}"` : 'these files'}.` : null);
    if (found.length) openArrivals(found.join('\n\n'));
  };
  const drop = {
    onDragOver: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setOver(false);
      void filesFromDrop(e.dataTransfer).then(add);
    },
  };
  const unknown = letters.some((l) => lookInto(project, l).some((v) => !v.sequenceId && !chosen[v.id]));
  const fresh = (outcome?.added ?? 0) + (outcome?.changed ?? 0);
  const why = !outcome ? 'Nothing in it is new.' : outcome.sequenceIds.length ? undefined : 'Choose the timeline of a video first.';

  return (
    <Dialog
      open onClose={closeArrivals} width={620} title="Notes that came back" about={letters.length ? undefined : 'From a page you sent to somebody. Drop the file they sent you, or paste their message.'}
      footer={letters.length > 0 && (
        <>
          <span className={css.expect}>{!outcome ? 'You have all of this already.' : outcome.left ? `${plural(outcome.left, 'note')} would be left out.${unknown ? ' Choose the timeline.' : ''}` : ''}</span>
          <Button onClick={closeArrivals}>Cancel</Button>
          <Button variant="primary" disabled={!!why || looking} title={why} onClick={() => takeNotes(letters, chosen) && closeArrivals()}>{fresh ? `Add ${plural(fresh, 'note')}` : 'Take it over'}</Button>
        </>
      )}
    >
      <div className={css.arrivals} {...drop}>
        {letters.length === 0 && (
          <>
            <button type="button" className={css.zone} data-over={over || undefined} onClick={() => void pickFiles({ accept: '.txt,text/plain' }).then(add)}>
              <Inbox size={20} />
              <b>Drop the file here, or choose it</b>
              <small>It is called something like "Notes from Ana.txt".</small>
            </button>
            <TextArea className={css.paste} aria-label="The message with the notes" rows={4} placeholder="Or paste the message here, all of it, down to the line that ends with end]" value={text} onChange={(e) => useNotes.setState({ incoming: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
          </>
        )}
        {(wrong ?? (reading && 'problem' in reading)) && <p className={css.warning} role="alert"><TriangleAlert size={14} /><span>{wrong ?? (reading && 'problem' in reading && `${reading.problem} ${reading.hint}`)}</span></p>}
        {reading && 'letters' in reading && reading.damaged > 0 && <p className={css.warning}><TriangleAlert size={14} /><span>A part of this text is damaged and was left out. Ask for the file when somebody is missing here.</span></p>}
        {looking && <p className={css.quiet}><Spinner size={12} /> Looking up the page they were written on</p>}
        {letters.map((letter) => <From key={`${letter.page} ${letter.reader} ${letter.at}`} project={project} letter={letter} chosen={chosen} onChoose={(id, seqId) => setChosen({ ...chosen, [id]: seqId })} />)}
      </div>
    </Dialog>
  );
}

function From({ project, letter, chosen, onChoose }: { project: Project; letter: Letter; chosen: Record<string, string>; onChoose: (videoId: string, sequenceId: string) => void }) {
  const videos = lookInto(project, letter);
  const timelines = [...timelinesOf(project).sort((a, b) => inOrder(a.name, b.name)).map((s) => ({ value: s.id, label: s.name })), { value: LEAVE_OUT, label: 'Leave these out' }];
  return (
    <section className={css.letter}>
      <h3>{letter.by || 'Somebody'}<small title={letter.title}>on "{letter.title}", {ago(letter.at)}</small></h3>
      {letter.words && <blockquote>{letter.words}</blockquote>}
      <ul>
        {videos.map((v) => {
          const place = chosen[v.id] ?? v.sequenceId;
          return (
            <li key={v.id}>
              <div>
                <b title={v.name}>{v.name}</b>
                <small>
                  {v.verdict && <span data-ok={v.verdict === 'approved'}>{v.verdict === 'approved' ? <CircleCheck size={12} /> : <CircleAlert size={12} />}{v.verdict === 'approved' ? 'Approved' : 'Asks for changes'}</span>}
                  <span>{v.notes ? `${plural(v.notes, 'note')}${v.fresh === v.notes ? '' : v.fresh ? `, ${v.fresh} new` : ', none new'}` : 'No notes'}</span>
                </small>
              </div>
              <Select label={`Timeline of "${v.name}"`} placeholder="Which timeline is it?" value={place} options={timelines} onChange={(id) => onChoose(v.id, id)} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const pageIds = (letters: Letter[]): string => [...new Set(letters.map((l) => l.page))].join();
/** The server remembers which timelines a page was made from, also when this project was saved before that. */
function usePagesOf(letters: Letter[]): boolean {
  const projectId = useProject((p) => p.id);
  const ids = pageIds(letters);
  const [looked, setLooked] = useState('');
  useEffect(() => {
    if (!ids || looked === ids) return;
    let current = true;
    const done = () => current && setLooked(ids);
    api.pages(projectId).then(({ pages }) => {
      if (current && useProjectStore.getState().project?.id === projectId) remember(projectId, Object.values(pages).filter((p: SharedPage) => ids.includes(p.id)));
      done();
      // Without it the timelines can still be chosen by hand.
    }).catch(done);
    return () => void (current = false);
  }, [projectId, ids, looked]);
  return ids !== '' && looked !== ids;
}
