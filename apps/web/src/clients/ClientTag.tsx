import { useProject, useProjectStore } from '../state/project';
import { Menu } from '../ui';
import { ClientDot } from './ClientDot';
import css from './clients.module.css';
import { whoseEntries } from './menus';
import { useClients } from './store';

/** For whom the open project is, beside its name. Nothing while it is for nobody in particular. */
export function ClientTag() {
  const id = useProject((p) => p.id);
  const name = useProject((p) => p.name);
  const kind = useProject((p) => p.kind);
  const client = useProjectStore((s) => s.client);
  // Read here for every menu of the project that names them.
  useClients();
  if (!client) return null;
  return (
    <Menu
      trigger={<button type="button" className={css.tag} title={`This project is for ${client.name}`} aria-label={`This project is for ${client.name}. Change that`}><ClientDot client={client} /><span>{client.name}</span></button>}
      entries={() => [{ heading: 'This project belongs to' }, ...whoseEntries({ id, name, kind, clientId: client.id })]}
    />
  );
}
