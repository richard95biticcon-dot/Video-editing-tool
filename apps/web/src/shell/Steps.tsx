import type { LogLine } from '@cutroom/core';
import { FileText, Sparkles } from 'lucide-react';
import { dayAndTime } from '../shelf/versions';
import { Button, Tip } from '../ui';
import css from './shell.module.css';
import { said, saveSteps } from './who';

export function Step(line: LogLine) {
  return (
    <>
      {line.actor === 'ai' ? <Sparkles size={12} /> : <i />}
      <span title={line.title}>{line.title}</span>
      <small title={dayAndTime(line.at)}>{said(line)}</small>
    </>
  );
}

/** What is only remembered. */
export function OlderSteps({ lines }: { lines: readonly LogLine[] | undefined }) {
  if (!lines?.length) return null;
  return (
    <>
      <li className={css.older}>Done before that. It cannot be undone from here. An earlier version of the project takes you back.</li>
      {[...lines].reverse().map((line, i) => <li key={i}><div><Step {...line} /></div></li>)}
    </>
  );
}

export const SaveSteps = () => (
  <Tip label="Saves who did what and when, for your records or for somebody else">
    <Button size="sm" variant="ghost" icon={<FileText size={13} />} onClick={saveSteps}>Save as text</Button>
  </Tip>
);
