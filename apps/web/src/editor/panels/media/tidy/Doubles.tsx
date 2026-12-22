/** Files that show or play the same. The person decides which ones to put away; nothing is deleted. */
import { Check, Copy, FolderInput } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Thumb } from '../../../../kit';
import { bytes, clock, plural } from '../../../../lib/format';
import { showError, toast } from '../../../../state/app';
import { undo, useProject } from '../../../../state/project';
import { Button, Dialog, Empty, Progress } from '../../../../ui';
import { usedKey } from '../listing';
import { setMedia } from '../store';
import type { Group } from './alike';
import css from './tidy.module.css';
import { canTidy, findDoubles, inWords, putAway } from './work';

export function Doubles({ ids }: { ids: string[] }) {
  const assets = useProject((p) => p.assets);
  const used = useProject(usedKey);
  const inUse = useMemo(() => new Set(used.split(' ')), [used]);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [done, setDone] = useState(0);
  const [away, setAway] = useState<ReadonlySet<string>>(new Set());
  const [files] = useState(() => ids.flatMap((id) => assets[id] ?? []).filter(canTidy));
  useEffect(() => {
    const stop = new AbortController();
    findDoubles(files, { signal: stop.signal, onDone: setDone }).then((found) => {
      setGroups(found);
      // Other takes are worth keeping until somebody has compared them.
      setAway(new Set(found.flatMap((g) => g.members.filter((m) => m.is === 'copy' || m.is === 'same').map((m) => m.id))));
    }).catch((error) => stop.signal.aborted || showError(error, 'The files could not be compared.'));
    return () => stop.abort();
  }, []);

  const again = groups?.filter((g) => g.members.some((m) => m.is === 'copy' || m.is === 'same')) ?? [];
  const takes = groups?.filter((g) => !again.includes(g)) ?? [];

  const close = () => setMedia({ dialog: null });
  const chosen = [...away].filter((id) => assets[id]);
  const toggle = (id: string) => setAway((set) => new Set(set.has(id) ? [...set].filter((other) => other !== id) : [...set, id]));
  const size = chosen.reduce((sum, id) => sum + assets[id]!.sizeBytes, 0);
  const move = () => {
    const folder = putAway(chosen);
    if (!folder) return;
    setMedia({ dialog: null, picked: [], lead: null, anchor: null });
    toast(`${plural(chosen.length, 'file')} moved to "${folder}".`, { tone: 'ok', detail: 'Clips that use them go on working. Delete the folder when you are sure.', action: { label: 'Undo', run: undo } });
  };
  return (
    <Dialog
      open
      onClose={close}
      width={760}
      title="Doubles"
      about="Compared by what they show and how they sound, not by name. Click a file to keep it or to put it away."
      footer={groups?.length ? (
        <>
          <span className={css.sum}>{chosen.length ? `${plural(chosen.length, 'file')}, ${bytes(size)}` : 'Everything stays where it is'}</span>
          <Button variant="ghost" onClick={close}>Cancel</Button>
          <Button variant="primary" icon={<FolderInput size={14} />} disabled={!chosen.length} onClick={move}>Move to a folder "Doubles"</Button>
        </>
      ) : <Button onClick={close}>Close</Button>}
    >
      {!groups ? (
        <div className={css.wait}><p>Comparing {plural(files.length, 'file')}</p><Progress value={files.length ? done / files.length : null} /></div>
      ) : !groups.length ? (
        <Empty icon={<Copy size={22} />} title="No doubles.">{files.length > 1 ? `All ${files.length} files are different from each other.` : 'It takes at least two files that can be played or looked at.'}</Empty>
      ) : (
        [again, takes].map((list, i) => list.length > 0 && (
          <section key={i} className={css.part}>
            {i === 1 && <h3>Takes and versions<small>They look alike and are not the same, so all of them stay until you choose.</small></h3>}
            <ul className={css.groups}>
              {list.map(({ members }) => {
                const these = members.flatMap(({ id, is }) => (assets[id] ? [{ file: assets[id], is }] : []));
                const kept = these[0]?.file;
                return kept && (
                  <li key={kept.id}>
                    {these.map(({ file, is }) => {
                      const goes = away.has(file.id);
                      return (
                        <button key={file.id} type="button" className={css.double} aria-pressed={!goes} aria-label={`${file.name}: ${goes ? 'put away' : 'stays'}`} title={goes ? 'Click to keep it here' : 'Click to put it away'} onClick={() => toggle(file.id)}>
                          <Thumb asset={file} className={css.thumb} fit={file.height > file.width || file.hasAlpha ? 'contain' : 'cover'}>
                            <span className={css.verdict}>{goes ? <><FolderInput size={11} />Put away</> : <><Check size={11} />Stays</>}</span>
                          </Thumb>
                          <b title={file.name}>{file.name}</b>
                          <small>{[file.width ? `${file.width}×${file.height}` : clock(file.duration), bytes(file.sizeBytes), inUse.has(file.id) && 'used'].filter(Boolean).join(' · ')}</small>
                          <small>{is ? inWords(is, file, kept) : inUse.has(file.id) ? 'In use' : file.favorite ? 'A favourite' : 'The best of these'}</small>
                        </button>
                      );
                    })}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </Dialog>
  );
}
