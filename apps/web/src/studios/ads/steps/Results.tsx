import type { AdNumbers, AdResults } from '@cutroom/core';
import { BENCHMARKS } from '@cutroom/core/marketing';
import { ArrowDown, ChevronDown, ChevronRight, CircleHelp, Clock, Equal, Link2, MoreHorizontal, Scale, Table2, Trash2, TrendingUp, Trophy, type LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TakeTable } from '../../../kit';
import { ago, plural } from '../../../lib/format';
import { shortNames } from '../../../lib/names';
import { run, useProject } from '../../../state/project';
import { Button, IconButton, Menu, Segmented, Select, Tag, Tip } from '../../../ui';
import { CAUTION, countOf, explain, MEASURES, nextTests, printRates, readResults, testedBy, waysToCompare, type AdReading, type By, type Measure, type NextTest, type Reading, type Tested } from '../craft/results';
import { usePoster } from '../media/posters';
import { shapesTested, startTest, takeReport } from '../report';
import { useAd } from '../state';
import css from './results.module.css';

/** How the ads did: which one won, how sure that is, and what to test next. */
export function Results({ openId, onOpen }: { openId: string | null; onOpen: (sequenceId: string) => void }) {
  const { results } = useAd();
  const [again, setAgain] = useState(false);
  return results && !again ? <Outcome results={results} openId={openId} onOpen={onOpen} onAgain={() => setAgain(true)} /> : <Take onTaken={() => setAgain(false)} onBack={results ? () => setAgain(false) : undefined} />;
}

// ---------------------------------------------------------------------------------------------------------------------
// Where the numbers come from

const SOURCES = [
  { name: 'Meta', where: 'Ads Manager, the list of ads', columns: 'Ad name, Amount spent, Impressions, 3-second video plays, ThruPlays, Link clicks, Purchases' },
  { name: 'TikTok', where: 'Ads Manager, the list of ads', columns: 'Ad name, Cost, Impressions, 2-second video views, 6-second video views, Clicks (destination), Conversions' },
  { name: 'Google', where: 'Google Ads, the list of ads', columns: 'Ad name, Cost, Impr., Clicks, Conversions' },
];

function Take({ onTaken, onBack }: { onTaken: () => void; onBack: (() => void) | undefined }) {
  const [text, setText] = useState('');
  const take = (table: string, file: string): boolean => {
    const taken = takeReport(table, file);
    if (taken) onTaken();
    return taken;
  };
  return (
    <div className={css.take}>
      <h1>How did they do?</h1>
      <p>Bring the table from your ad account. You see which opening won, how sure that is, and what to test next. The numbers stay on this computer.</p>
      <TakeTable take={take} text={text} onText={setText} example={'Ad name\tImpressions\t3-second video plays\tLink clicks\tPurchases\nH1 9:16\t8,200\t2,130\t96\t4\nH2 9:16\t8,050\t3,010\t141\t9'}>
        <b>Drop the exported file here</b>, CSV or Excel, or select the rows in the ad account, copy them and paste them below, together with the names of the columns.
      </TakeTable>
      <div className={css.buttons}>
        <Button variant="primary" disabled={!text.trim()} onClick={() => take(text, '')}>Read these cells</Button>
        {onBack && <Button onClick={onBack}>Back to the results</Button>}
      </div>
      <ul>{SOURCES.map((s) => <li key={s.name}><b>{s.name}</b><span>{s.where}</span><small>Columns: {s.columns}.</small></li>)}</ul>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// What they say

const WAYS: Record<By, { label: string; title: string }> = {
  hook: { label: 'Hooks', title: 'All ads with the same hook together' }, angle: { label: 'Angles', title: 'All ads with the same angle together' },
  script: { label: 'Scripts', title: 'All ads with the same script together' }, ad: { label: 'Single ads', title: 'Every ad on its own' },
};

function Outcome({ results, openId, onOpen, onAgain }: { results: AdResults; openId: string | null; onOpen: (sequenceId: string) => void; onAgain: () => void }) {
  const ad = useAd();
  const sequences = useProject((p) => p.sequences);
  const project = useMemo(() => ({ ad, sequences }), [ad, sequences]);
  const [way, setWay] = useState<By | null>(null);
  const [wanted, setWanted] = useState<Measure | null>(null);
  const ways = useMemo(() => waysToCompare(project, results), [project, results]);
  const by = way && ways.includes(way) ? way : (ways[0] ?? 'ad');
  const tested = useMemo(() => testedBy(project, results, by), [project, results, by]);
  const reading = useMemo(() => readResults(tested, wanted ?? undefined), [tested, wanted]);
  const next = useMemo(() => nextTests(project, by, tested, reading), [project, by, tested, reading]);
  return (
    <div className={css.outcome}>
      <header className={css.bar}>
        {ways.length > 1 && <label>Compare<Segmented label="Compare" value={by} onChange={setWay} options={ways.map((w) => ({ value: w, ...WAYS[w] }))} /></label>}
        {reading.measures.length > 1 && <label>by<Segmented label="Compare by" value={reading.measure} onChange={setWanted} options={reading.measures.map((m) => ({ value: m, label: MEASURES[m].label, title: MEASURES[m].about }))} /></label>}
        <p title={results.source}>{results.source || 'Pasted table'}, {ago(results.readAt)}</p>
        <Button size="sm" onClick={onAgain}>New table</Button>
        <Menu align="end" trigger={<IconButton size="sm" label="More" icon={<MoreHorizontal size={14} />} />} entries={[{ label: 'Remove the results', icon: <Trash2 size={14} />, tone: 'danger', run: () => run('set_ad_results', { rows: [] }) }]} />
      </header>
      {tested.length > 1 ? (
        <>
          <Verdict reading={reading} />
          <Bars reading={reading} tested={tested} openId={openId} onOpen={onOpen} />
          <section className={css.next}>
            <h2>What to do next</h2>
            <ul>{next.map((n) => <Next key={n.title} next={n} />)}</ul>
          </section>
          <Numbers tested={tested} reading={reading} />
        </>
      ) : (
        <div className={css.verdict}>
          <Link2 size={20} />
          <div>
            <h1>{tested.length ? 'Only one ad here has numbers' : 'No row belongs to an ad here yet'}</h1>
            <p>{tested.length ? 'A verdict needs at least two to compare.' : 'The names in the table are not the names of these ads.'} Say below which row is which ad.</p>
          </div>
        </div>
      )}
      <Names results={results} few={tested.length < 2} />
    </div>
  );
}

const SIGNS: Record<Reading['state'], LucideIcon> = { won: Trophy, ahead: TrendingUp, same: Equal, uneven: Scale, open: CircleHelp, early: Clock };

function Verdict({ reading: { state, title, text, sure } }: { reading: Reading }) {
  const Sign = SIGNS[state];
  return (
    <div className={css.verdict} data-state={state}>
      <Sign size={20} />
      <div>
        <h1>{title}</h1>
        <p>{text}</p>
        {sure && <p className={css.sure}><b>How sure is that?</b> {sure}</p>}
        {state === 'won' && <p className={css.caution}>{CAUTION}</p>}
      </div>
    </div>
  );
}

const STATES: Partial<Record<AdReading['state'], { label: string; sign: LucideIcon }>> = { won: { label: 'Won', sign: Trophy }, behind: { label: 'Clearly behind', sign: ArrowDown }, early: { label: 'Too early', sign: Clock } };
const percent = (part: number): string => `${Math.max(0, Math.min(100, part * 100))}%`;

function Bars({ reading: { measure, ads, by }, tested, openId, onOpen }: { reading: Reading; tested: Tested[]; openId: string | null; onOpen: (sequenceId: string) => void }) {
  // The range of one that was hardly seen is so wide that it would squeeze all the others.
  const widest = Math.max(...ads.map((a) => (a.state === 'early' ? (a.rate ?? 0) : (a.range?.[1] ?? 0)))) || 1;
  const printed = printRates(measure, ...ads.map((a) => a.rate ?? 0));
  return (
    <section className={css.bars}>
      <header><h2>{MEASURES[measure].label}</h2><p>{by} The thin line shows how far off a number can still be.</p></header>
      <ul>
        {ads.map((a, i) => {
          const t = tested.find((x) => x.id === a.id)!;
          const state = STATES[a.state];
          const [from, to] = (a.range ?? [0, 0]).map((r) => Math.min(1, r / widest)) as [number, number];
          return (
            <li key={a.id}>
              <button type="button" data-open={t.sequenceIds.includes(openId ?? '') || undefined} onClick={() => onOpen(t.sequenceIds[0]!)}>
                <Poster sequenceId={t.sequenceIds[0]!} />
                <span className={css.what}><span><b>{t.label}</b>{t.about}</span>{a.text && <small>{a.text}</small>}</span>
                <Tip label={explain(measure, a)}>
                  <span className={css.plot} data-state={a.state}>
                    {a.rate !== null && <><i style={{ width: percent(a.rate / widest) }} /><em style={{ left: percent(from), width: percent(to - from) }} /><strong style={{ left: percent(Math.max(to, a.rate / widest)) }}>{printed[i]}{measure === 'sales' && a.rate > 0 && ' a sale'}</strong></>}
                  </span>
                </Tip>
                <span className={css.state} data-state={a.state}>{state && <><state.sign size={12} />{state.label}</>}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Poster({ sequenceId }: { sequenceId: string }) {
  const seq = useProject((p) => p.sequences[sequenceId]);
  const poster = usePoster(sequenceId, seq?.tracks);
  return <span className={css.poster}>{poster && <img src={poster} alt="" />}</span>;
}

function Next({ next }: { next: NextTest }) {
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    await startTest(next);
    setBusy(false);
  };
  const label = { vary: 'Write them', picture: 'Choose a picture', hooks: 'Open the hooks', ending: 'Open the script', drop: 'Leave out', scripts: `Build ${plural((next.ids.length - 1) * (next.does === 'scripts' ? shapesTested(next.ids[0]!).length : 1), 'ad')}` };
  return (
    <li>
      <div><b>{next.title}</b><p>{next.why}</p></div>
      {next.does && <Button size="sm" busy={busy} onClick={() => void start()}>{label[next.does]}</Button>}
    </li>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Every number

const total = (rows: readonly AdNumbers[], id: keyof AdNumbers): number | null => {
  const known = rows.flatMap((r) => (r[id] === null ? [] : [r[id]]));
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
};
const whole = (n: number | null): string => (n === null ? '–' : Math.round(n).toLocaleString('en'));
const share = (rows: readonly AdNumbers[], part: keyof AdNumbers, of: keyof AdNumbers, digits: number): string => {
  const count = countOf(rows, part, of);
  return count?.whole ? `${((count.part / count.whole) * 100).toFixed(digits)}%` : '–';
};
const good = (metric: string): string => {
  const known = BENCHMARKS.find((b) => b.metric.startsWith(metric));
  return known ? ` Good on Meta: ${known.good}.` : '';
};
const COLUMNS: { label: string; about: string; value: (rows: Tested['rows']) => string }[] = [
  { label: 'Spent', about: 'In the currency of the account.', value: (rows) => whole(total(rows, 'spend')) },
  { label: 'Views', about: 'How often it was shown.', value: (rows) => whole(total(rows, 'impressions')) },
  { label: 'Stopped', about: `How many of those who saw it watched for 3 seconds, 2 on TikTok.${good('Hook rate on Meta')}`, value: (rows) => share(rows, 'stopped', 'impressions', 0) },
  { label: 'Stayed', about: `How many of those who stopped watched on, for 15 seconds or to the end, 6 seconds on TikTok.${good('Hold rate on Meta')}`, value: (rows) => share(rows, 'stayed', 'stopped', 0) },
  { label: 'Clicked', about: 'How many of those who saw it went to the page.', value: (rows) => share(rows, 'clicks', 'impressions', 1) },
  { label: 'Sales', about: 'Or whatever else the campaign is for.', value: (rows) => whole(total(rows, 'sales')) },
  { label: 'A sale costs', about: 'What was spent for each sale.', value: (rows) => { const count = countOf(rows, 'sales', 'spend'); return count?.part ? (count.whole / count.part).toFixed(2) : '–'; } },
];

function Numbers({ tested, reading }: { tested: Tested[]; reading: Reading }) {
  const [shown, setShown] = useState(false);
  return (
    <section>
      <button type="button" className={css.fold} aria-expanded={shown} onClick={() => setShown(!shown)}>{shown ? <ChevronDown size={13} /> : <ChevronRight size={13} />}<Table2 size={13} />Every number</button>
      {shown && (
        <table className={css.numbers}>
          <thead><tr><th scope="col" aria-label="What" />{COLUMNS.map((c) => <th key={c.label} scope="col"><Tip label={c.about}><span>{c.label}</span></Tip></th>)}</tr></thead>
          <tbody>
            {reading.ads.map((a) => {
              const t = tested.find((x) => x.id === a.id)!;
              return <tr key={a.id}><th scope="row" title={t.about || t.label}>{t.label}</th>{COLUMNS.map((c) => <td key={c.label}>{c.value(t.rows)}</td>)}</tr>;
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Which row is which ad

/** Never the id of a timeline. */
const NONE = 'none';

function Names({ results, few }: { results: AdResults; few: boolean }) {
  const { variants } = useAd();
  const sequences = useProject((p) => p.sequences);
  const [shown, setShown] = useState(few);
  const names = [...new Set(results.rows.map((r) => r.name))].map((name) => ({ name, id: results.rows.find((r) => r.name === name)!.sequenceId }));
  const lost = names.filter((n) => !n.id || !sequences[n.id]);
  const ads = variants.flatMap((v) => sequences[v.sequenceId] ?? []);
  const short = shortNames(ads.map((s) => s.name));
  const options = [{ value: NONE, label: 'None of these' }, ...ads.map((s, i) => ({ value: s.id, label: short[i]! }))];
  return (
    <section>
      <button type="button" className={css.fold} aria-expanded={shown} onClick={() => setShown(!shown)}>{shown ? <ChevronDown size={13} /> : <ChevronRight size={13} />}<Link2 size={13} />Which row is which ad{lost.length > 0 && <Tag tone="warn">{plural(lost.length, 'row')} open</Tag>}</button>
      {shown && (
        <ul className={css.names}>
          {[...lost, ...names.filter((n) => !lost.includes(n))].map(({ name, id }) => (
            <li key={name}><span title={name}>{name}</span><Select label={`The ad for ${name}`} value={id && sequences[id] ? id : NONE} options={options} onChange={(to) => run('match_ad_result', { name, sequenceId: to === NONE ? null : to })} /></li>
          ))}
        </ul>
      )}
    </section>
  );
}
