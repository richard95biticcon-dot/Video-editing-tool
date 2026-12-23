/** What was paid this month, for what, and the two limits that keep it in hand. */
import { CLAUDE_MODELS, type SpendEntry } from '@cutroom/core';
import { CircleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CAPABILITY_NAMES } from '../ai/generate';
import { api, type ApiFailure } from '../lib/api';
import { money, plural } from '../lib/format';
import { useApp } from '../state/app';
import { Button, NumberField, Spinner, Toggle } from '../ui';
import { change } from './change';
import { DayChart } from './DayChart';
import css from './settings.module.css';
import { companyName, levelOf, linesOf, purposeName, sharesOf, type Share } from './spending';

export function Spending() {
  const settings = useApp((s) => s.settings!);
  const spend = useApp((s) => s.spend);
  const { entries, names, error, again } = useCharges();
  if (!spend) return <div className={css.waiting}><Spinner size={18} /></div>;
  const nameOf = (projectId: string | null) => (projectId === null ? 'No project' : (names?.[projectId] ?? (names ? 'A deleted project' : '')));
  const loose = spend.month - Object.values(spend.byProject).reduce((sum, usd) => sum + usd, 0);
  return (
    <div className={css.page}>
      <Month spent={spend.month} today={spend.today} limit={settings.monthlyBudget} />
      <Limits budget={settings.monthlyBudget} askAbove={settings.askAbove} />
      {error ? <p className={css.answer}><CircleAlert size={14} />{error}<Button size="sm" onClick={again}>Try again</Button></p> : entries && (
        entries.length ? (
          <>
            {spend.month > 0 && <DayChart entries={entries} spend={spend} />}
            {spend.month > 0 && (
              <div className={css.shares}>
                <Shares title="By company" shares={sharesOf(spend.byProvider, (id) => companyName(id as SpendEntry['provider'], settings.providers))} />
                <Shares title="By project" shares={sharesOf({ ...spend.byProject, ...(loose >= 0.005 ? { none: loose } : {}) }, (id) => nameOf(id === 'none' ? null : id))} />
              </div>
            )}
            <Latest entries={entries} projectName={nameOf} />
          </>
        ) : <p className={css.note}>Nothing has been spent yet. Every charge will be listed here, with what it was for.</p>
      )}
    </div>
  );
}

/** The newest charges and the names of the projects they belong to. Read again whenever something new was paid. */
function useCharges() {
  const month = useApp((s) => s.spend?.month);
  const [entries, setEntries] = useState<SpendEntry[] | null>(null);
  const [names, setNames] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let left = false;
    Promise.all([api.spend(), api.projects()]).then(([{ entries: newest }, projects]) => {
      if (left) return;
      setEntries(newest);
      setNames(Object.fromEntries(projects.map((p) => [p.id, p.name])));
      setError(null);
    }, ({ message, hint }: ApiFailure) => left || setError([message, hint].filter(Boolean).join(' ')));
    return () => void (left = true);
  }, [month, round]);
  return { entries, names, error, again: () => setRound((n) => n + 1) };
}

const SAID = {
  ok: null,
  close: 'Close to your limit.',
  over: 'You have reached your limit. Nothing more that costs money will start this month, unless you raise it.',
};

function Month({ spent, today, limit }: { spent: number; today: number; limit: number | null }) {
  const level = limit === null ? 'ok' : levelOf(spent, limit);
  return (
    <section>
      <div className={css.figures}>
        <div><span>This month</span><b>{money(spent)}</b></div>
        <div><span>Today</span><b>{money(today)}</b></div>
        {limit !== null && <div><span>Left until your limit</span><b>{money(Math.max(0, limit - spent))}</b></div>}
      </div>
      {limit !== null && (
        <div className={css.meter} data-level={level} role="meter" aria-label="Spent of the monthly limit" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(spent, limit)} aria-valuetext={`${money(spent)} of ${money(limit)}`}>
          <i style={{ width: `${limit ? Math.min(100, (spent / limit) * 100) : 100}%` }} />
        </div>
      )}
      {SAID[level] && <p className={css.answer} data-level={level}><CircleAlert size={14} />{SAID[level]}</p>}
    </section>
  );
}

const USUAL_LIMIT = 50;

function Limits({ budget, askAbove }: { budget: number | null; askAbove: number }) {
  return (
    <section className={css.limits}>
      <div>
        <Toggle label="Stop at a monthly limit" about="What would pass it is not started. Work that is still running counts too." checked={budget !== null} onChange={(on) => void change({ monthlyBudget: on ? USUAL_LIMIT : null })} />
        {budget !== null && <Dollars label="Limit per month" value={budget} step={1} onSave={(monthlyBudget) => void change({ monthlyBudget })} />}
      </div>
      <div>
        <p>Ask me before anything that costs more than this<small>{askAbove ? 'Except' : 'At $0 every time, except'} where the price stands on the button: pressing that is your yes. What the copilot makes in one reply counts together. Texts by Claude start without a question, because their exact price is only known afterwards.</small></p>
        <Dollars label="Ask me above" value={askAbove} step={0.05} onSave={(amount) => void change({ askAbove: amount })} />
      </div>
    </section>
  );
}

/** Saved when the typing or dragging ends, not on every step of it. */
function Dollars({ label, value, step, onSave }: { label: string; value: number; step: number; onSave: (usd: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null);
  // The end of typing comes in the same moment as its value, before a new state is there to read.
  const typed = useRef<number | null>(null);
  return (
    <span className={css.dollars}>
      <NumberField
        label={`${label}, in dollars`} prefix="$" min={0} max={100_000} step={step} digits={2} value={draft ?? value}
        onChange={(usd) => setDraft((typed.current = Math.round(usd * 100) / 100))}
        onDone={() => { if (typed.current !== null && typed.current !== value) onSave(typed.current); typed.current = null; setDraft(null); }}
      />
    </span>
  );
}

function Shares({ title, shares }: { title: string; shares: Share[] }) {
  return (
    <section>
      <h4>{title}</h4>
      <ul>{shares.map(({ id, name, usd }) => <li key={id}><span title={name}>{name}</span><b>{money(usd)}</b></li>)}</ul>
    </section>
  );
}

const AT_FIRST = 12;

function Latest({ entries, projectName }: { entries: SpendEntry[]; projectName: (id: string | null) => string }) {
  const providers = useApp((s) => s.settings!.providers);
  const models = useApp((s) => s.models);
  const [all, setAll] = useState(false);
  const lines = useMemo(() => linesOf(entries), [entries]);
  const modelName = (id: string) => [...CLAUDE_MODELS, ...(models ?? [])].find((m) => m.id === id)?.name ?? id.split('/').at(-1)!;
  return (
    <section>
      <h4>Latest</h4>
      <table className={css.latest}>
        <thead><tr><th>When</th><th>For</th><th>With</th><th>Project</th><th>Cost</th></tr></thead>
        <tbody>
          {(all ? lines : lines.slice(0, AT_FIRST)).map((line) => (
            <tr key={line.id}>
              <td title={new Date(line.at).toLocaleString()}>{when(line.at)}</td>
              <td>{purposeName(line.purpose, CAPABILITY_NAMES)}{line.count > 1 && <small> {plural(line.count, 'answer')}</small>}</td>
              <td title={modelName(line.modelId)}>{companyName(line.provider, providers)}, {modelName(line.modelId)}</td>
              <td title={projectName(line.projectId)}>{projectName(line.projectId)}</td>
              <td>{!line.exact && line.usd >= 0.01 && 'about '}{money(line.usd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={css.note}>"About" is worked out from the company's price list. What counts in the end is their own bill.</p>
      {lines.length > AT_FIRST && <Button size="sm" variant="ghost" className={css.more} onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${lines.length}`}</Button>}
    </section>
  );
}

function when(at: number): string {
  const date = new Date(at);
  const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return date.toDateString() === new Date().toDateString() ? `Today, ${time}` : `${date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${time}`;
}
