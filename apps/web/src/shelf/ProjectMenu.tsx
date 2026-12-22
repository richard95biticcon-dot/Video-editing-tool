import { Bookmark, ChevronDown } from 'lucide-react';
import { useProject } from '../state/project';
import { Menu } from '../ui';
import { versionEntries } from './menus';
import { openWindow } from './windows';

/** Beside the name of the open project: what concerns the project as a whole. */
export function ProjectMenu({ className }: { className?: string | undefined }) {
  const id = useProject((p) => p.id);
  const name = useProject((p) => p.name);
  const kind = useProject((p) => p.kind);
  const project = { id, name, kind };
  return (
    <Menu
      trigger={<button type="button" className={className} aria-label="Versions, templates and copies" title="Versions, templates and copies"><ChevronDown size={13} /></button>}
      entries={[{ label: 'Save a version…', icon: <Bookmark size={14} />, run: () => openWindow({ type: 'version', project }) }, ...versionEntries(project)]}
    />
  );
}
