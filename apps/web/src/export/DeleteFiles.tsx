/** Shows what is about to be deleted and asks. Afterwards it says what stayed, and why. */
import type { RemovedExports } from '@cutroom/core';
import { Trash2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { ago, bytes, plural } from '../lib/format';
import { showError, toast } from '../state/app';
import { Button, Dialog, Segmented } from '../ui';
import { AGES, deleteFiles, firstAge, keepAll, olderThan, openDeleting, roomOf, useDeleting, type Age, type OnDisk } from './deleting';
import css from './export.module.css';

/** How much room all of them take, and what can be done with the whole list. */
export function Room({ files, children }: { files: OnDisk[]; children?: ReactNode }) {
  if (!files.length && !children) return null;
  return (
    <div className={css.together}>
      <p>{files.length > 0 && `${plural(files.length, 'file')}, ${bytes(roomOf(files))} on this computer`}</p>
      {children}
      {files.length > 1 && <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => openDeleting()}>Delete older ones…</Button>}
    </div>
  );
}

/** `files` is null until the list has loaded. */
export function DeleteFiles({ files }: { files: OnDisk[] | null }) {
  const question = useDeleting((s) => s.question);
  // Going to another page, or closing the whole window, is a no as well.
  useEffect(() => keepAll, []);
  const nothing = files?.length === 0;
  useEffect(() => {
    if (question && nothing) keepAll();
  }, [question, nothing]);
  return question && files?.length ? <Ask key={question.jobIds?.join() ?? 'older'} {...question} files={files} /> : null;
}

const NAMES: Record<Age, string> = { day: 'Over a day', week: 'Over a week', month: 'Over a month', all: 'All' };

function Ask({ jobIds, askedBy, answer, files }: NonNullable<ReturnType<typeof useDeleting.getState>['question']> & { files: OnDisk[] }) {
  const [age, setAge] = useState(() => firstAge(files));
  const [busy, setBusy] = useState(false);
  const [stayed, setStayed] = useState<RemovedExports['left'] | null>(null);
  const going = jobIds ? files.filter((f) => jobIds.includes(f.jobId)) : age ? olderThan(files, AGES[age]) : [];
  const [one] = going.length === 1 ? going : [];
  // The list of pages may still be on its way.
  if (jobIds && !going.length && !stayed) return null;

  const remove = async () => {
    setBusy(true);
    const work = deleteFiles(going.map((f) => f.jobId));
    answer(work);
    try {
      const { removed, left, freed } = await work;
      const [gone] = removed;
      if (gone) toast(removed.length > 1 ? `${removed.length} files were deleted.` : `"${going.find((f) => f.jobId === gone)!.fileName}" was deleted.`, { tone: 'ok', detail: `${bytes(freed)} are free again.` });
      if (left.length) setStayed(left);
      else keepAll();
    } catch (error) {
      showError(error);
    }
    setBusy(false);
  };

  if (stayed) {
    return (
      <Dialog open onClose={keepAll} title={stayed.length === 1 ? `"${stayed[0]!.fileName}" is still there` : `${plural(stayed.length, 'file')} are still there`} footer={<Button onClick={keepAll}>Close</Button>}>
        <ul className={css.stayed}>{stayed.map(({ jobId, fileName, reason }) => <li key={jobId + fileName}>{stayed.length > 1 && <b>{fileName}</b>}{reason}</li>)}</ul>
      </Dialog>
    );
  }
  const title = !jobIds ? 'Delete older exports' : one ? `Delete "${one.fileName}"?` : `Delete ${plural(going.length, 'file')}?`;
  return (
    <Dialog
      open onClose={keepAll} title={title} about={askedBy && `${askedBy} asks for this. Nothing goes unless you say so.`}
      footer={<><Button onClick={keepAll}>{one ? 'Keep it' : 'Keep them'}</Button><Button variant="danger" busy={busy} disabled={!going.length} onClick={() => void remove()}>{one ? 'Delete' : `Delete ${plural(going.length, 'file')}`}{going.length > 0 && ` (${bytes(roomOf(going))})`}</Button></>}
    >
      <div className={css.going}>
        {!jobIds && (
          <Segmented
            label="How old they are" value={age} onChange={setAge}
            options={(Object.keys(AGES) as Age[]).map((value) => { const { length } = olderThan(files, AGES[value]); return { value, label: `${NAMES[value]} (${length})`, disabled: !length }; })}
          />
        )}
        {(!jobIds || !one) && going.length > 0 && <ul>{going.map((f) => <li key={f.jobId}><b title={f.fileName}>{f.fileName}</b><small>{bytes(f.sizeBytes)}, {ago(f.at)}</small></li>)}</ul>}
        <p>{going.length ? inWords(going) : 'Nothing in this list is older than a day.'}</p>
      </div>
    </Dialog>
  );
}

function inWords(files: OnDisk[]): string {
  const [who, them] = files.length === 1 ? ['It is', 'it'] : ['They are', 'them'];
  if (files.every((f) => f.isPage)) return `${who} deleted from this computer for good. Whoever has got ${them} can still open ${them}, and notes that come back can still be added.`;
  return `${who} deleted from this computer for good, with the captions and covers that were made with ${them}. What you have posted or sent stays where it is.`;
}
