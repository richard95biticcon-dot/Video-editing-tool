/** The keys as they are really set, for every part of the app. The part somebody works in comes first. */
import { Keyboard } from 'lucide-react';
import { Fragment, useState } from 'react';
import { ACTIONS } from '../keys/catalog';
import { foundBy } from '../keys/find';
import { KEY_SETS } from '../keys/sets';
import { currentKeys, useKeyChoice } from '../keys/store';
import { plural } from '../lib/format';
import { useRoute, type Mode } from '../lib/router';
import { printKeys } from '../lib/shortcuts';
import { openSettings, useApp } from '../state/app';
import { Button, Dialog, Input, Kbd } from '../ui';
import css from './shell.module.css';

const STUDIO: Partial<Record<Mode, string>> = { ads: 'Ads studio', clips: 'Clips studio' };

const close = () => useApp.setState({ shortcutsOpen: false });

export function ShortcutsDialog() {
  const open = useApp((s) => s.shortcutsOpen);
  const { set, own } = useKeyChoice();
  const changed = Object.keys(own).length;
  const name = KEY_SETS.find((s) => s.id === set)?.name;
  return (
    <Dialog open={open} onClose={close} title="Keyboard shortcuts" width={860} about={`${name ? `The keys of ${name}` : 'The standard keys'}${changed ? `, ${plural(changed, 'change')} of your own` : ''}`}>
      <Keys />
    </Dialog>
  );
}

function Keys() {
  const [query, setQuery] = useState('');
  const map = currentKeys(useKeyChoice());
  const route = useRoute();
  const studio = route.page === 'project' ? STUDIO[route.mode] : undefined;
  const found = ACTIONS.filter((a) => (query.trim() || map.get(a.id)!.length > 0) && foundBy(query, a, map));
  const first = (group: string): number => (studio && group.startsWith(studio) ? 0 : 1);
  const groups = [...new Set(found.map((a) => a.group))].sort((a, b) => first(a) - first(b));
  return (
    <>
      <div className={css.find}>
        <Input large autoFocus placeholder="Find a function or a key" aria-label="Find a function or a key" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button icon={<Keyboard size={14} />} onClick={() => {
          close();
          openSettings('shortcuts');
        }}>Change the keys</Button>
      </div>
      <div className={css.shortcuts} data-found={(found.length > 0 && found.length <= 20) || undefined}>
        {groups.map((group) => (
          <section key={group}>
            <h3>{group}</h3>
            {found.filter((a) => a.group === group).map(({ id, label, fixed }) => {
              const keys = map.get(id)!;
              return (
                <div key={id}>
                  <span>{label}</span>
                  <span>
                    {keys.length ? keys.slice(0, fixed ? 4 : 2).map((combo, i) => <Fragment key={combo}>{i > 0 && !fixed && <small>or</small>}{printKeys(combo).map((k) => <Kbd key={k}>{k}</Kbd>)}</Fragment>) : <small>No key</small>}
                  </span>
                </div>
              );
            })}
          </section>
        ))}
        {!found.length && <p>Nothing here matches "{query}".</p>}
      </div>
    </>
  );
}
