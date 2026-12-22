/** Takes a table in: a CSV file that is dropped or chosen, or cells that are pasted. */
import { FileSpreadsheet, FolderOpen } from 'lucide-react';
import { useState, type DragEvent, type ReactNode } from 'react';
import { hasFiles } from '../lib/drag';
import { readTextFile } from '../lib/table';
import { showError } from '../state/app';
import { pickFiles } from '../state/uploads';
import { Button, TextArea } from '../ui';
import css from './kit.module.css';

/** Gets the text of the table and the name of its file. False when it could not be used. */
export type TakesTable = (text: string, file: string) => boolean;

const read = (file: File | undefined, take: TakesTable) => file && readTextFile(file).then((text) => take(text, file.name)).catch(showError);

/** Makes an element take a table that is dragged from the computer. */
export function useTableDrop(take: TakesTable) {
  const [over, setOver] = useState(false);
  const target = {
    onDragOver: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'copy';
      setOver(true);
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
    },
    onDrop: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      setOver(false);
      void read(event.dataTransfer.files[0], take);
    },
  };
  return { over, target };
}

export function TakeTable({ take, text, onText, example, rows = 7, children }: { take: TakesTable; text: string; onText: (text: string) => void; example: string; rows?: number; children: ReactNode }) {
  const { over, target } = useTableDrop(take);
  return (
    <div className={css.table} data-over={over || undefined} {...target}>
      <FileSpreadsheet size={20} />
      <p>{children}</p>
      <Button icon={<FolderOpen size={14} />} onClick={() => void pickFiles({ multiple: false, accept: '.csv,.tsv,.txt,text/csv' }).then(([picked]) => read(picked?.file, take))}>Choose a file</Button>
      <TextArea aria-label="Cells" autoFocus rows={rows} spellCheck={false} value={text} placeholder={example} onChange={(event) => onText(event.target.value)} onPaste={(event) => {
        // A whole table that lands in the empty field needs no further press.
        const pasted = event.clipboardData.getData('text/plain');
        if (!text && pasted.trim().includes('\n') && take(pasted, '')) event.preventDefault();
      }} />
    </div>
  );
}
