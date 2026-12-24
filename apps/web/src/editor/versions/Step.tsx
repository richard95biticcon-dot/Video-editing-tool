import { Layers2 } from 'lucide-react';
import { useDeferredValue, useMemo } from 'react';
import { useProject } from '../../state/project';
import { Button } from '../../ui';
import { ahead, behind, countOf } from './update';
import { openVersions } from './VersionsDialog';
import css from './versions.module.css';

/** Beside the name of the open timeline: that others which belong to it do not have its last changes, or that it does not have theirs. */
export function Step() {
  const project = useDeferredValue(useProject((p) => p));
  const { seq, newer, late } = useMemo(() => {
    const open = project.sequences[project.activeSequenceId]!;
    return { seq: open, newer: ahead(project, open), late: behind(project, open) };
  }, [project]);
  if (newer) return <Button variant="ghost" size="sm" className={css.late} icon={<Layers2 size={14} />} title={`"${newer.name}" has changes that this one does not have yet. Look at what would come over.`} onClick={() => openVersions(newer.id)}>Not up to date</Button>;
  if (!late.length) return null;
  return <Button variant="ghost" size="sm" icon={<Layers2 size={14} />} title={`What was changed here last is not in ${late.length > 1 ? 'them' : `"${late[0]!.name}"`} yet`} onClick={() => openVersions(seq.id)}>Update {countOf(late)}</Button>;
}
