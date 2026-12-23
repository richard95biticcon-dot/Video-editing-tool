/** Shows that another assistant is working in this window: what it does, how to stop it, and its questions about money. */
import { Sparkles, Undo2, X } from 'lucide-react';
import { money, plural } from '../lib/format';
import { useRecorderOpen } from '../record';
import { useProjectStore } from '../state/project';
import { Button, IconButton, Spinner } from '../ui';
import { hideOutside, stopOutside, undoOutside, useOutside } from './agent/outside';
import css from './outside.module.css';

export function Outside() {
  const { shown, client, calls, group, question } = useOutside();
  const newest = useProjectStore((s) => s.history.past.at(-1));
  const recording = useRecorderOpen();
  // The recording window says itself who opened it, and has its buttons in this place.
  if (!shown || recording) return null;
  const changes = newest?.group === group ? newest.count : 0;
  const doing = calls.at(-1)?.title;
  return (
    <aside className={css.sign} role="status" aria-label={`${client} works here`}>
      {question && <Question {...question} client={client} />}
      <div className={css.line}>
        {calls.length ? <Spinner size={13} /> : <Sparkles size={13} />}
        <span><b>{client}</b> {doing ? (question ? 'waits for your answer' : doing) : changes ? `made ${plural(changes, 'change')}` : 'has looked at the project'}</span>
        {changes > 0 && !calls.length && <Button size="sm" variant="ghost" icon={<Undo2 size={13} />} onClick={undoOutside}>Undo</Button>}
        {calls.length ? <Button size="sm" onClick={stopOutside}>Stop</Button> : <IconButton size="sm" label="Hide" icon={<X size={13} />} onClick={hideOutside} />}
      </div>
    </aside>
  );
}

function Question({ client, title, lines, before, answer }: { client: string } & NonNullable<ReturnType<typeof useOutside.getState>['question']>) {
  const total = lines.reduce((sum, line) => sum + (line.usd ?? 0), 0);
  const unknown = lines.some((line) => line.usd === null);
  return (
    <section className={css.question} role="alertdialog" aria-label="Approve a price">
      <h4>{client} wants to make: {title}</h4>
      <ul>
        {lines.map((line, i) => (
          <li key={i}>
            <span>{line.name}<small>{line.explain}</small></span>
            <b>{line.usd === null ? 'unknown' : money(line.usd)}</b>
          </li>
        ))}
      </ul>
      {unknown && <p>The vendor does not publish a price for this. It is billed to your own account there.</p>}
      {before > 0 && <p>Smaller things for {money(before)} were made before this without asking.</p>}
      <div>
        <Button onClick={() => answer(false)}>Not now</Button>
        <Button variant="ai" icon={<Sparkles size={13} />} onClick={() => answer(true)}>{unknown ? 'Make it' : `Spend ${money(total)}`}</Button>
      </div>
    </section>
  );
}
