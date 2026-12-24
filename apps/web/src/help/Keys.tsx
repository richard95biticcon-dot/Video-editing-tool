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
import { openSettings } from '../state/app';
import { Button, Input, Kbd } from '../ui';
import css from './help.module.css';
import { closeHelp } from './store';

const STUDIO: Partial<Record<Mode, string>> = { ads: 'Ads studio', clips: 'Clips studio' };

export function Keys() {
  const [query, setQuery] = useState('');
  const choice = useKeyChoice();
  const map = currentKeys(choice);
  const changed = Object.keys(choice.own).length;
  const name = KEY_SETS.find((s) => s.id === choice.set)?.name;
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
          closeHelp();
          openSettings('shortcuts');
        }}>Change the keys</Button>
      </div>
      <p className={css.which}>{name ? `The keys of ${name}` : 'The standard keys'}{changed > 0 && `, ${plural(changed, 'change')} of your own`}</p>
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
