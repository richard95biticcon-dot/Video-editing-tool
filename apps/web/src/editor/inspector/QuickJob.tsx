/** One press for a change to many clips at once, with its few settings. */
import { Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { Working } from '../../kit';
import { toast } from '../../state/app';
import { getSequence, run } from '../../state/project';
import { Button } from '../../ui';
import css from './making.module.css';
import { Group, Part } from './section';
import { startWork, useWorkNow } from './work';

interface QuickJobProps {
  id: string;
  title: string;
  words: string;
  about: string;
  action: string;
  summary?: string | undefined;
  /** Why it cannot be done at the moment. */
  why?: string | undefined;
  /** Some of these listen to a whole recording first, and can be stopped as long as they do. `on`: the timeline this was pressed on. False: there was nothing to do. */
  work: (signal: AbortSignal, on: string) => Promise<unknown>;
  children?: ReactNode;
}

export function QuickJob({ id, title, words, about, action, summary, why, work, children }: QuickJobProps) {
  const now = useWorkNow(id);
  const press = () => {
    const { id: on, name } = getSequence();
    startWork(id, async (signal) => {
      if ((await work(signal, on)) === false || getSequence().id === on) return;
      toast(`"${title}" is done in "${name}".`, { tone: 'ai', action: { label: 'Open it', run: () => run('activate_sequence', { sequenceId: on }) } });
    });
  };
  return (
    <Group id={id} title={title} words={words} about={about} summary={now ? 'Working' : summary}>
      <Part><p className={css.about}>{about}</p></Part>
      {children}
      <Part className={css.form}>
        <Button variant="ai" block icon={<Sparkles size={14} />} busy={!!now} disabled={!!why} onClick={press}>{action}</Button>
        {now ? <Working label="Working on it" signal={now.signal} onStop={now.stop} /> : why && <p className={css.why}>{why}</p>}
      </Part>
    </Group>
  );
}
