/** Two ways to say where files are: a folder that is chosen or dropped, whose files are copied, or a path, where they stay. */
import { online } from '../lib/place';
import type { ForeignMedia } from '@cutroom/core';
import { FolderOpen } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { hasFiles } from '../lib/drag';
import { filesFromDrop, pickFiles, reportImport } from '../state/uploads';
import { Button, Input, Spinner } from '../ui';
import type { Finding } from './finding';
import css from './foreign.module.css';

export function Finder({ wanted, finding: { busy, said, lookIn, takeFrom } }: { wanted: readonly ForeignMedia[]; finding: Finding }) {
  const [folder, setFolder] = useState('');
  const [over, setOver] = useState(false);
  const look = () => folder.trim() && lookIn(wanted, folder.trim());
  const drop = {
    onDragOver: (event: DragEvent) => {
      if (!hasFiles(event) || busy) return;
      event.preventDefault();
      setOver(true);
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
    },
    onDrop: (event: DragEvent) => {
      if (!hasFiles(event) || busy) return;
      event.preventDefault();
      setOver(false);
      filesFromDrop(event.dataTransfer).then((files) => takeFrom(wanted, files)).catch(reportImport);
    },
  };
  return (
    <div className={css.finder} data-over={over || undefined} {...drop}>
      <div>
        <Button icon={<FolderOpen size={14} />} disabled={busy !== null} onClick={() => void pickFiles({ folder: true }).then((files) => takeFrom(wanted, files))}>Choose their folder…</Button>
        {!online && <><span>or</span>
        <Input value={folder} aria-label="Path of a folder on this computer" placeholder="/Volumes/Footage/Launch" onChange={(e) => setFolder(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') look(); }} />
        <Button disabled={busy !== null || !folder.trim()} onClick={look}>Look there</Button></>}
      </div>
      {busy ? <p role="status" className={css.busy}><Spinner size={12} />{busy}</p> : <p role={said ? 'alert' : undefined} data-said={said ? true : undefined}>{said ?? 'Files from a folder that you choose or drop here are copied into the project.' + (online ? '' : ' With a path they stay where they are, and are only read.')}</p>}
    </div>
  );
}
