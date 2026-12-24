/** Whether the paid models still take what Cutroom sends, before any money is spent on finding out. */
import type { ModelCheck, ModelFinding, ServiceCheck } from '@cutroom/core';
import { CircleAlert, CircleCheck, Copy, ListChecks, Minus, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { ago, list, plural } from '../lib/format';
import { showError, toast } from '../state/app';
import { Button } from '../ui';
import { asWork, verdict, whenOf } from './findings';
import css from './settings.module.css';

export function Published() {
  const [last, setLast] = useState<ModelCheck | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let open = true;
    api.modelCheck().then((check) => open && setLast(check), () => {});
    return () => void (open = false);
  }, []);
  const compare = () => {
    setBusy(true);
    api.checkModels().then(setLast).catch((error: unknown) => showError(error, 'The models could not be compared.')).finally(() => setBusy(false));
  };
  const copy = () => navigator.clipboard.writeText(asWork(last!)).then(() => toast('Copied. Paste it into Claude Code, in the folder of Cutroom.', { tone: 'ok' }), () => toast('Your browser did not allow copying.', { tone: 'error' }));
  return (
    <section data-part="published">
      <h4>Before you pay for the first time</h4>
      <p>Services rename settings and retire models at short notice. This compares everything Cutroom would send with what each of them publishes today. It is free, starts nothing, and sends nothing of yours.</p>
      <div className={css.compare}>
        <Button icon={<ListChecks size={14} />} busy={busy} onClick={compare}>{last ? 'Compare again' : 'Compare now'}</Button>
        {last?.services.some((s) => s.findings.length) && <Button variant="ghost" icon={<Copy size={14} />} title="Everything that does not fit, and where it stands in the code. Claude Code can bring it up to date." onClick={() => void copy()}>Copy for Claude Code</Button>}
        {last && <span className={css.note}>Last compared {ago(last.at)}.</span>}
      </div>
      {last && <ul className={css.services}>{last.services.map((s) => <Service key={s.id} service={s} />)}</ul>}
    </section>
  );
}

const SIGNS = { refused: <CircleAlert size={14} />, look: <TriangleAlert size={14} />, fine: <CircleCheck size={14} />, silent: <Minus size={14} /> };
const FEW = 4;

function Service({ service }: { service: ServiceCheck }) {
  const { name, depth, findings } = service;
  const [all, setAll] = useState(false);
  const state = findings.some((f) => f.level === 'refused') ? 'refused' : findings.length ? 'look' : depth === 'nothing' ? 'silent' : 'fine';
  return (
    <li data-state={state}>
      {SIGNS[state]}
      <p><b>{name}</b> {verdict(service)}</p>
      {findings.length > 0 && <ul>{(all ? findings : findings.slice(0, FEW)).map((f) => <Finding key={`${f.modelId} ${f.text}`} finding={f} />)}</ul>}
      {findings.length > FEW && !all && <Button size="sm" variant="ghost" onClick={() => setAll(true)}>Show {plural(findings.length - FEW, 'more', 'more')}</Button>}
    </li>
  );
}

const Finding = ({ finding: f }: { finding: ModelFinding }) => (
  <li><b>{f.name}</b>{f.when.length > 0 && <span title={whenOf(f)}>{f.when.length > 3 ? `${list(f.when.slice(0, 2), 'or')} and ${f.when.length - 2} other settings` : whenOf(f)}</span>}{f.text}</li>
);
