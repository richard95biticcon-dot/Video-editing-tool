import { ChevronDown, RotateCw, X } from 'lucide-react';
import { useState } from 'react';
import { plural } from '../../../lib/format';
import { dismissUpload, useUploads, type Upload } from '../../../state/uploads';
import { Button, IconButton, Progress } from '../../../ui';
import css from './media.module.css';

const AT_ONCE = 60;

/** Files on their way into the project, and those that did not make it. */
export function Uploads() {
  const items = useUploads((s) => s.items);
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  const failed = items.filter((u) => u.status === 'failed');
  const going = items.length - failed.length;
  const progress = items.reduce((sum, u) => sum + (u.status === 'failed' ? 0 : u.progress), 0) / Math.max(1, going);
  const few = items.length <= 3;
  // The ones that need a person come first.
  const rows = few || open ? [...failed, ...items.filter((u) => u.status !== 'failed')] : failed.slice(0, 3);
  return (
    <section className={css.uploads} aria-label="Uploads">
      {!few && (
        <div className={css.uploadHead}>
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            <ChevronDown size={13} />
            {going ? `Adding ${plural(going, 'file')}, ${Math.round(progress * 100)}%` : `${plural(failed.length, 'file')} failed`}
          </button>
          {failed.length > 1 && <Button size="sm" variant="ghost" onClick={() => failed.forEach((u) => u.retry?.())}>Try all again</Button>}
          <Button size="sm" variant="ghost" onClick={() => items.forEach((u) => (u.status === 'failed' ? dismissUpload(u.id) : u.cancel()))}>{going ? 'Stop all' : 'Hide'}</Button>
        </div>
      )}
      {!few && going > 0 && <Progress value={progress} />}
      {rows.length > 0 && <ul>{rows.slice(0, AT_ONCE).map((u) => <Row key={u.id} upload={u} />)}</ul>}
      {rows.length > AT_ONCE && <p>And {rows.length - AT_ONCE} more.</p>}
    </section>
  );
}

function Row({ upload: { id, name, progress, status, error, retry, cancel } }: { upload: Upload }) {
  const bad = status === 'failed';
  return (
    <li data-bad={bad || undefined}>
      <span>
        <b title={name}>{name}</b>
        {bad ? <small>{error}</small> : <Progress value={status === 'waiting' ? 0 : progress >= 1 ? null : progress} />}
      </span>
      {bad && retry && <IconButton size="sm" label="Try again" icon={<RotateCw size={13} />} onClick={retry} />}
      <IconButton size="sm" label={bad ? 'Hide' : 'Stop this upload'} icon={<X size={13} />} onClick={() => (bad ? dismissUpload(id) : cancel())} />
    </li>
  );
}
