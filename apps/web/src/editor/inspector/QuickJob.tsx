/** One press for a change to many clips at once, with its few settings. */
import { Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { create } from 'zustand';
import { showError } from '../../state/app';
import { Button } from '../../ui';
import css from './making.module.css';
import { Group, Part } from './section';

/** Outlives the panel, because some of these listen to a whole recording first. */
const useRunning = create<Record<string, boolean>>(() => ({}));

interface QuickJobProps {
  id: string;
  title: string;
  words: string;
  about: string;
  action: string;
  summary?: string | undefined;
  /** Why it cannot be done at the moment. */
  why?: string | undefined;
  work: () => Promise<unknown>;
  children?: ReactNode;
}

export function QuickJob({ id, title, words, about, action, summary, why, work, children }: QuickJobProps) {
  const busy = useRunning((s) => s[id] ?? false);
  const start = () => {
    useRunning.setState({ [id]: true });
    work().catch(showError).finally(() => useRunning.setState({ [id]: false }));
  };
  return (
    <Group id={id} title={title} words={words} about={about} summary={busy ? 'Working' : summary}>
      <Part><p className={css.about}>{about}</p></Part>
      {children}
      <Part className={css.form}>
        <Button variant="ai" block icon={<Sparkles size={14} />} busy={busy} disabled={!!why} onClick={start}>{action}</Button>
        {why && <p className={css.why}>{why}</p>}
      </Part>
    </Group>
  );
}
