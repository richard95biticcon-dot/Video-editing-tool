/** Saves a whole project as one file, to keep it or to take it to another computer. */
import { PACK_ENDING, type PackFacts } from '@cutroom/core';
import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { bytes, plural } from '../lib/format';
import { saveFirst } from '../shelf/actions';
import { closeWindow, type OfProject } from '../shelf/windows';
import { showError, toast } from '../state/app';
import { Button, Dialog, Spinner, Toggle } from '../ui';
import css from './pack.module.css';

/** Below this share, leaving out the working copies is worth a question. */
const WORTH = 0.85;
const NAMED = 4;

const list = (names: string[]): string => `${names.slice(0, NAMED).map((name) => `"${name}"`).join(', ')}${names.length > NAMED ? ` and ${names.length - NAMED} more` : ''}`;

export function SavePack({ project: { id, name } }: { project: OfProject }) {
  const [facts, setFacts] = useState<PackFacts | null>(null);
  const [small, setSmall] = useState(false);
  useEffect(() => {
    let live = true;
    saveFirst(id).then(() => api.packFacts(id)).then((found) => live && setFacts(found), (error: unknown) => {
      if (!live) return;
      showError(error);
      closeWindow();
    });
    return () => void (live = false);
  }, [id]);

  const save = () => {
    // The browser fetches it by itself, however large it is, and shows how far it is.
    Object.assign(document.createElement('a'), { href: api.packUrl(id, small), download: facts!.name }).click();
    closeWindow();
    toast(`"${facts!.name}" is on its way to your downloads.`, { detail: 'To go on with it on another computer, open it there on the start page.' });
  };
  const size = facts && bytes(small ? facts.smallBytes : facts.sizeBytes);
  return (
    <Dialog
      open onClose={closeWindow} title={`Save "${name}" as one file`} about="To keep it, or to go on with it on another computer."
      footer={<Button variant="primary" icon={<Download size={14} />} disabled={!facts} onClick={save}>Save{size && ` (${size})`}</Button>}
    >
      {!facts ? <Spinner /> : (
        <div className={css.pack}>
          <p>
            In it: every timeline, {facts.files ? `${facts.files > 1 ? 'all ' : ''}${plural(facts.files, 'file')}` : 'no media yet'}{facts.versions > 0 && ` and ${plural(facts.versions, 'version')} you named`}. Not in it: finished exports and what you wrote with the copilot.
          </p>
          {facts.smallBytes < facts.sizeBytes * WORTH && (
            <Toggle label="Leave out the working copies" about={`${bytes(facts.smallBytes)} instead of ${bytes(facts.sizeBytes)}. They are made again when the file is opened, which takes a while.`} checked={small} onChange={setSmall} />
          )}
          {facts.unfinished.length > 0 && <p className={css.warn}>{list(facts.unfinished)} {facts.unfinished.length === 1 ? 'is' : 'are'} not ready yet and would be missing. Wait until {facts.unfinished.length === 1 ? 'it is' : 'they are'} there, then open this window again.</p>}
          {facts.lost.length > 0 && <p className={css.warn}>{list(facts.lost)} {facts.lost.length === 1 ? 'is' : 'are'} not on this computer any more and will be missing in the file too.</p>}
          <small>The file ends in {PACK_ENDING}. Open it with Cutroom, on the start page. Any program that unpacks TAR archives gets the media out of it as well.</small>
        </div>
      )}
    </Dialog>
  );
}
