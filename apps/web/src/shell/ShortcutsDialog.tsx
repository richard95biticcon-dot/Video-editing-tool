import { useState } from 'react';
import { APP_SHORTCUTS, EDITOR_SHORTCUTS } from '../editor/shortcuts';
import { printKeys } from '../lib/shortcuts';
import { useApp } from '../state/app';
import { Dialog, Input, Kbd } from '../ui';
import css from './shell.module.css';

const ALL = [...EDITOR_SHORTCUTS, ...APP_SHORTCUTS];

export function ShortcutsDialog() {
  const open = useApp((s) => s.shortcutsOpen);
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = ALL.filter((s) => words.every((w) => `${s.group} ${s.label} ${printKeys(s.keys).join(' ')}`.toLowerCase().includes(w)));
  const groups = [...new Set(found.map((s) => s.group))];
  return (
    <Dialog open={open} onClose={() => useApp.setState({ shortcutsOpen: false })} title="Keyboard shortcuts" width={860}>
      <Input large autoFocus placeholder="Find a shortcut" aria-label="Find a shortcut" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className={css.shortcuts}>
        {groups.map((group) => (
          <section key={group}>
            <h3>{group}</h3>
            {found.filter((s) => s.group === group).map((s) => (
              <div key={s.keys + s.label}>
                <span>{s.label}</span>
                <span>{printKeys(s.keys).map((k) => <Kbd key={k}>{k}</Kbd>)}</span>
              </div>
            ))}
          </section>
        ))}
        {!found.length && <p>No shortcut matches "{query}".</p>}
      </div>
    </Dialog>
  );
}
