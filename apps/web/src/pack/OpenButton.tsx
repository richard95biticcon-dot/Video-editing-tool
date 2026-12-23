import { PACK_ENDING } from '@cutroom/core';
import { PackageOpen } from 'lucide-react';
import { useRef } from 'react';
import { Button, Dialog, Progress } from '../ui';
import { openPack, useOpening } from './open';
import css from './pack.module.css';

/** The button on the start page, and how far it is while a file comes in. */
export function OpenButton({ clientId }: { clientId?: string | undefined }) {
  const input = useRef<HTMLInputElement>(null);
  const now = useOpening((s) => s.now);
  return (
    <>
      <Button icon={<PackageOpen size={14} />} title={`Opens a project that was saved as one file (${PACK_ENDING})`} onClick={() => input.current?.click()}>Open a file</Button>
      <input ref={input} type="file" accept={PACK_ENDING} hidden aria-label="Project file" onChange={(e) => {
        const [file] = e.target.files ?? [];
        e.target.value = '';
        if (file) void openPack(file, clientId);
      }} />
      {now && (
        <Dialog open onClose={now.cancel} title={`Opening "${now.name}"`} width={420} footer={<Button onClick={now.cancel}>Cancel</Button>}>
          <div className={css.pack}>
            <Progress value={now.progress} />
            <p>{now.progress === null ? 'Everything is here. Looking at the media…' : `${Math.round(now.progress * 100)}% copied into your projects`}</p>
          </div>
        </Dialog>
      )}
    </>
  );
}
