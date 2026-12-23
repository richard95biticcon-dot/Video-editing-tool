import { Bookmark, ChevronDown } from 'lucide-react';
import { belongsEntry } from '../clients/menus';
import { getProject, useProject, useProjectStore } from '../state/project';
import { Menu } from '../ui';
import { versionEntries } from './menus';
import { openWindow } from './windows';

/** Beside the name of the open project: what concerns the project as a whole. */
export function ProjectMenu({ className }: { className?: string | undefined }) {
  const id = useProject((p) => p.id);
  const name = useProject((p) => p.name);
  const kind = useProject((p) => p.kind);
  const client = useProjectStore((s) => s.client);
  const project = { id, name, kind };
  return (
    <Menu
      trigger={<button type="button" className={className} aria-label="Versions, templates, copies and clients" title="Versions, templates, copies and clients"><ChevronDown size={13} /></button>}
      entries={() => [{ label: 'Save a version…', icon: <Bookmark size={14} />, run: () => openWindow({ type: 'version', project }) }, ...versionEntries(project), 'line', belongsEntry({ ...project, ...(client ? { clientId: client.id } : {}) }, getProject().brand.name)]}
    />
  );
}
