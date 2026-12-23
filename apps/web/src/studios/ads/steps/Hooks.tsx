import type { AdHook, AdWorkspace } from '@cutroom/core';
import type { HookFamily } from '@cutroom/core/marketing';
import { ArrowDownWideNarrow, BookOpen, Combine, Pencil, Square, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { create } from 'zustand';
import { actionAt } from '../../../keys/store';
import { ClaudeButton, useClaudePrice } from '../../../kit';
import { plural } from '../../../lib/format';
import { comboOf } from '../../../lib/shortcuts';
import { openSettings } from '../../../state/app';
import { perProject } from '../../../state/perProject';
import { run, useProject, useProjectStore } from '../../../state/project';
import { Button, Empty, IconButton, Menu, Segmented, Select, Spinner, Tip } from '../../../ui';
import { listed, type Listed } from '../craft/listed';
import { undersOf, type Need } from '../craft/makeable';
import { FAMILY_NAMES } from '../craft/patterns';
import { familyOf, judgePlan } from '../craft/plan';
import { paceOf } from '../craft/script';
import { addHooks, hooksPrice, judgeHooks, judgePrice, needsNow, openWithFiles, suggestHooks, varyPrice, writeMoreHooks } from '../flow';
import { angleOf, contextFor, getAd, goTo, hookNumber, oneStep, pickedAngles, pickedHooks, scoreIn, setOpen, useAd, useClaude, useDoing, useOpen } from '../state';
import { HookPanel } from './HookPanel';
import { HookRow } from './HookRow';
import css from './hooks.module.css';
import { Mixer } from './Mixer';
import { PatternLibrary } from './PatternLibrary';

type Show = 'all' | 'files' | 'test' | 'check';
interface Filter {
  family: HookFamily | 'own' | null;
  show: Show;
  sort: 'score' | 'new';
  /** The hooks there were when this was chosen. Null: nothing was chosen yet. */
  seen: ReadonlySet<string> | null;
}
/** Kept while the project is open, so coming back from another step finds the same list. */
const useFilter = create<Filter>(() => ({ family: null, show: 'all', sort: 'score', seen: null }));
perProject(useFilter);
const setFilter = (change: Partial<Omit<Filter, 'seen'>> = {}): void => useFilter.setState({ ...change, seen: new Set(getAd().hooks.map((h) => h.id)) });
const setAngle = (angleId: string | null): void => {
  setOpen({ angleId });
  setFilter();
};
const showAll = (): void => {
  setOpen({ angleId: null });
  setFilter({ family: null, show: 'all' });
};

const kindOf = (hook: AdHook): HookFamily | 'own' => familyOf(hook) ?? 'own';
/** Something a person has to look at before this may run. */
const needsLook = (ad: AdWorkspace, hook: AdHook): boolean => scoreIn(ad, hook).issues.length > 0;

type Needs = ReadonlyMap<string, Need>;
function useNeeds(ad: AdWorkspace): Needs {
  const assets = useProject((p) => p.assets);
  const transcripts = useProjectStore((s) => s.transcripts);
  return useMemo(() => needsNow({ ad, assets }, transcripts), [ad, assets, transcripts]);
}

/** Of the angle and the kind that are chosen at the side. */
const inRail = (angleId: string | null, family: Filter['family']) => (h: AdHook): boolean => (!angleId || (angleId === 'none' ? !h.angleId : h.angleId === angleId)) && (!family || kindOf(h) === family);

function useShown(ad: AdWorkspace, needs: Needs): Listed & { hidden: boolean } {
  const angleId = useOpen((s) => s.angleId);
  const hookId = useOpen((s) => s.hookId);
  const { family, show, sort, seen } = useFilter();
  const order = useRef<{ filter: string; key: string; ids: string[] }>({ filter: '', key: '', ids: [] });
  return useMemo(() => {
    const filter = `${sort} ${angleId} ${family} ${show}`;
    const asked = (h: AdHook) => show === 'all' || (show === 'test' ? h.picked : show === 'files' ? needs.get(h.id) === 'nothing' : needsLook(ad, h));
    const fits = (h: AdHook) => inRail(angleId, family)(h) && asked(h);
    // A row must not go or jump away while somebody types in it, so the open one stays, and the order only changes when hooks come or go.
    const typedIn = order.current.filter === filter && order.current.ids.includes(hookId ?? '') ? hookId : null;
    const { fresh, rest: list } = listed(ad.hooks, seen, (h) => fits(h) || h.id === typedIn);
    const key = `${filter} ${list.map((h) => h.id).sort().join()}`;
    if (order.current.key !== key) order.current = { filter, key, ids: [...list].sort((a, b) => (sort === 'new' ? ad.hooks.indexOf(b) - ad.hooks.indexOf(a) : scoreIn(ad, b).total - scoreIn(ad, a).total)).map((h) => h.id) };
    const byId = new Map(list.map((h) => [h.id, h]));
    return { fresh, rest: order.current.ids.flatMap((id) => byId.get(id) ?? []), hidden: !fresh.every(fits) };
  }, [ad, needs, angleId, hookId, family, show, sort, seen]);
}

export function HooksStep() {
  const ad = useAd();
  const writing = useDoing((s) => s.hooks);
  const wanted = useOpen((s) => s.hookId);
  const [mixing, setMixing] = useState(false);
  const [library, setLibrary] = useState(false);
  const needs = useNeeds(ad);
  const { fresh, rest, hidden } = useShown(ad, needs);
  const shown = [...fresh, ...rest];
  const list = useRef<HTMLUListElement>(null);
  // Only what comes in from now on is new.
  useEffect(() => {
    if (writing) setFilter();
  }, [!!writing]);
  const open = ad.hooks.find((h) => h.id === wanted) ?? shown[0] ?? ad.hooks[0];
  const claude = useClaude();
  // It differs by next to nothing from one hook to the next.
  const price = useClaudePrice(() => (claude && open ? varyPrice(open) : 0));
  const writeOwn = () => {
    const { angleId } = useOpen.getState();
    setFilter();
    const [id] = addHooks([{ patternId: null, verbal: '', onScreen: '', visual: '', shotId: null }], angleId && angleId !== 'none' ? angleId : (pickedAngles(ad)[0]?.id ?? null), oneStep('Write a hook'));
    if (!id) return;
    setOpen({ hookId: id });
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-hook="${id}"] textarea`)?.focus());
  };
  const keys = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('textarea, input') || !open) return;
    const at = shown.indexOf(open);
    const action = actionAt('hooks', comboOf(e.nativeEvent));
    const next = action === 'hooks.next' ? shown[at + 1] : action === 'hooks.previous' ? shown[at - 1] : undefined;
    if (next) setOpen({ hookId: next.id });
    else if (action === 'hooks.remove') run('remove_ideas', { ids: [open.id] });
    else if (action === 'hooks.pick') run('set_hook', { hookId: open.id, picked: !open.picked });
    else return;
    e.preventDefault();
    if (next) list.current?.querySelector(`[data-hook="${next.id}"]`)?.scrollIntoView({ block: 'nearest' });
  };
  const row = (h: AdHook) => <HookRow key={h.id} hook={h} number={hookNumber(ad, h.id)} score={scoreIn(ad, h)} facts={contextFor(ad, angleOf(ad, h.angleId)).facts} angle={angleOf(ad, h.angleId)?.title ?? null} pace={paceOf(ad.voice.speed)} open={h === open} price={price} />;
  if (!ad.hooks.length && !writing) return <><NoHooks onOwn={writeOwn} onLibrary={() => setLibrary(true)} />{library && <PatternLibrary onClose={() => setLibrary(false)} />}</>;
  return (
    <div className={css.page}>
      <Rail ad={ad} onLibrary={() => setLibrary(true)} onMix={() => setMixing(true)} onOwn={writeOwn} />
      <section className={css.main}>
        <TestStrip ad={ad} />
        <Toolbar ad={ad} shown={shown} needs={needs} />
        <Working />
        <FromFiles ad={ad} needs={needs} />
        <ul ref={list} className={css.list} tabIndex={0} aria-label="Hooks" onKeyDown={keys}>
          {fresh.length > 0 && <li className={css.fresh}><b>{plural(fresh.length, 'new hook')}</b>{hidden && <span>Shown here although {fresh.length > 1 ? 'they do' : 'it does'} not fit the filter.</span>}<button type="button" onClick={hidden ? showAll : () => setFilter()}>{hidden ? 'Show all hooks' : `Sort ${fresh.length > 1 ? 'them' : 'it'} in`}</button></li>}
          {fresh.map(row)}
          {fresh.length > 0 && rest.length > 0 && <li className={css.fresh}><b>The others</b></li>}
          {rest.map(row)}
          {!shown.length && writing && [0, 1, 2, 3].map((n) => <li key={n} className={css.waiting} style={{ animationDelay: `${n * 120}ms` }} />)}
          {!shown.length && !writing && <li className={css.none}><Nothing ad={ad} /></li>}
        </ul>
      </section>
      {open && <HookPanel key={open.id} hook={open} />}
      {mixing && <Mixer onClose={() => setMixing(false)} />}
      {library && <PatternLibrary onClose={() => setLibrary(false)} />}
    </div>
  );
}

function NoHooks({ onOwn, onLibrary }: { onOwn: () => void; onLibrary: () => void }) {
  const claude = useClaude();
  const ad = useAd();
  return (
    <div className={css.empty}>
      <div>
        <h1>The first two seconds decide</h1>
        <p>Most people never see second three. So this step makes many openings, says how each one works and where it is weak, and lets you pick a few that are worth testing against each other.</p>
        <div className={css.starts}>
          {claude && <ClaudeButton size="lg" cost={hooksPrice} onClick={() => void writeMoreHooks({ by: 'claude' })}>Write hooks with Claude</ClaudeButton>}
          <Button size="lg" variant={claude ? 'secondary' : 'primary'} icon={<Wand2 size={15} />} onClick={() => void writeMoreHooks({ by: 'library' })}>{claude ? 'From the library' : 'Write hooks'}</Button>
          <Button size="lg" variant="ghost" icon={<Pencil size={15} />} onClick={onOwn}>Write my own</Button>
        </div>
        <small>
          {ad.product.name ? 'The library fills proven patterns with the facts of your product. It is free and works offline.' : <>Without a product the lines stay general. <button type="button" onClick={() => goTo('product')}>Add your product</button></>}
          {' '}<button type="button" onClick={onLibrary}>Look at all patterns</button>
          {!claude && <> With a Claude key you also get lines nobody has written before. <button type="button" onClick={() => openSettings('keys')}>Add a key</button></>}
        </small>
      </div>
    </div>
  );
}

/** Says why the list is empty, and what to do about it. */
function Nothing({ ad }: { ad: AdWorkspace }) {
  const claude = useClaude();
  const { show } = useFilter();
  const angleId = useOpen((s) => s.angleId);
  const order = { fromFiles: true, ...(angleId && angleId !== 'none' ? { angleId } : {}) };
  const all = <Button onClick={showAll}>Show all {ad.hooks.length}</Button>;
  if (show !== 'files') return <Empty title="No hook fits these filters." actions={all}>The others are still there.</Empty>;
  const write = { variant: 'primary', onClick: () => { setFilter(); void writeMoreHooks(order); } } as const;
  return (
    <Empty title="None of these can be made from your files alone." actions={<>{claude ? <ClaudeButton {...write} cost={() => hooksPrice(order)}>Write some that can</ClaudeButton> : <Button {...write}>Write some that can</Button>}{all}</>}>
      The others want something filmed, or somebody who has lived it.
    </Empty>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The filters

/** Many lines work over any picture. Only the first frame that goes with them would have to be filmed. */
function FromFiles({ ad, needs }: { ad: AdWorkspace; needs: Needs }) {
  const { show, family } = useFilter();
  const angleId = useOpen((s) => s.angleId);
  const assets = useProject((p) => p.assets);
  const transcripts = useProjectStore((s) => s.transcripts);
  if (show !== 'files') return null;
  if (!undersOf({ assets, ad }, transcripts).length) return <p className={css.files}><span><b>There are no films and no pictures of the product yet.</b> They are what hooks can be made from.</span><Button size="sm" onClick={() => goTo('product')}>Add them</Button></p>;
  const more = ad.hooks.filter((h) => needs.get(h.id) === 'frame' && inRail(angleId, family)(h));
  if (!more.length) return null;
  const one = more.length === 1;
  return (
    <p className={css.files}>
      <span><b>{more.length} more could be.</b> Anybody can say {one ? 'it' : 'them'}, and your films or pictures can run underneath.</span>
      <Button size="sm" onClick={() => openWithFiles(more.map((h) => h.id))}>Open {one ? 'it' : 'them'} with my files</Button>
    </p>
  );
}

function Rail({ ad, onLibrary, onMix, onOwn }: { ad: AdWorkspace; onLibrary: () => void; onMix: () => void; onOwn: () => void }) {
  const angleId = useOpen((s) => s.angleId);
  const { family } = useFilter();
  const angles = ad.angles.filter((a) => a.picked || ad.hooks.some((h) => h.angleId === a.id));
  const loose = ad.hooks.filter((h) => !h.angleId).length;
  const inAngle = ad.hooks.filter((h) => !angleId || (angleId === 'none' ? !h.angleId : h.angleId === angleId));
  const kinds = [...new Set(inAngle.map(kindOf))].map((id) => ({ id, name: id === 'own' ? 'Your own' : FAMILY_NAMES[id], count: inAngle.filter((h) => kindOf(h) === id).length })).sort((a, b) => b.count - a.count);
  const row = (key: string, name: string, count: number, on: boolean, press: () => void) => <li key={key}><button type="button" aria-pressed={on} onClick={press} title={name}><span>{name}</span><em>{count}</em></button></li>;
  return (
    <aside className={css.rail}>
      <h2>Angle</h2>
      <ul>
        {row('all', 'All angles', ad.hooks.length, !angleId, () => setAngle(null))}
        {angles.map((a) => row(a.id, a.title, ad.hooks.filter((h) => h.angleId === a.id).length, angleId === a.id, () => setAngle(a.id)))}
        {loose > 0 && angles.length > 0 && row('none', 'Without an angle', loose, angleId === 'none', () => setAngle('none'))}
      </ul>
      <h2>How it opens</h2>
      <ul>
        {row('any', 'Any way', inAngle.length, !family, () => setFilter({ family: null }))}
        {kinds.map((k) => row(k.id, k.name, k.count, family === k.id, () => setFilter({ family: k.id })))}
      </ul>
      <div className={css.railTools}>
        <Button size="sm" variant="ghost" icon={<Pencil size={13} />} onClick={onOwn}>Write my own</Button>
        <Button size="sm" variant="ghost" icon={<Combine size={13} />} disabled={ad.hooks.length < 2} onClick={onMix}>Mix two hooks</Button>
        <Button size="sm" variant="ghost" icon={<BookOpen size={13} />} onClick={onLibrary}>All patterns</Button>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Above the list

/** What is in the test, and whether that test can teach anything. */
function TestStrip({ ad }: { ad: AdWorkspace }) {
  const test = pickedHooks(ad);
  const advice = judgePlan(test, 1, 1);
  return (
    <div className={css.test} data-tone={advice.tone}>
      <div>
        <b>{test.length ? `For the test: ${advice.title.charAt(0).toLowerCase()}${advice.title.slice(1)}` : 'Pick three to six hooks for the test'}</b>
        <span>{test.length ? advice.text : 'They run with the same script behind them, so the numbers show which opening works.'}</span>
      </div>
      <Tip label="The strongest hook of each kind, five in all, first those that nobody has to film"><Button size="sm" onClick={() => suggestHooks(oneStep('Suggest a test'), true)}>Suggest</Button></Tip>
    </div>
  );
}

function Toolbar({ ad, shown, needs }: { ad: AdWorkspace; shown: AdHook[]; needs: Needs }) {
  const { show, sort } = useFilter();
  const angleId = useOpen((s) => s.angleId);
  const claude = useClaude();
  const writing = useDoing((s) => s.hooks);
  const judging = useDoing((s) => s.judge);
  const [wish, setWish] = useState('');
  const fromFiles = show === 'files';
  const only = { fromFiles, ...(angleId && angleId !== 'none' ? { angleId } : {}) };
  const check = ad.hooks.filter((h) => needsLook(ad, h)).length;
  const write = (by: 'claude' | 'library') => {
    setFilter();
    void writeMoreHooks({ by, ...only, ...(wish.trim() ? { wish } : {}) }).then(() => setWish(''));
  };
  return (
    <div className={css.toolbar}>
      <Segmented label="Which hooks" value={show} onChange={(v) => setFilter({ show: v })} options={[{ value: 'all', label: 'All' }, { value: 'files', label: `From my files ${ad.hooks.filter((h) => needs.get(h.id) === 'nothing').length}`, title: 'Hooks that can be made with the films and pictures you have: nobody has to film anything, and nobody has to have lived it' }, { value: 'test', label: `In the test ${pickedHooks(ad).length}` }, { value: 'check', label: `To check ${check}`, title: 'A platform might reject these, or they need proof' }]} />
      <Select className={css.sort!} label="Order" value={sort} options={[{ value: 'score', label: 'Best first' }, { value: 'new', label: 'Newest first' }]} onChange={(v) => setFilter({ sort: v as Filter['sort'] })} />
      <span className={css.push} />
      {claude && <Tip label="Claude compares all hooks in this list and scores them again"><ClaudeButton size="sm" variant="ghost" title={undefined} cost={() => judgePrice(shown.map((h) => h.id))} busy={!!judging} disabled={!shown.length} icon={<ArrowDownWideNarrow size={13} />} onClick={() => void judgeHooks(shown.map((h) => h.id))}>Judge</ClaudeButton></Tip>}
      {claude ? (
        <form className={css.write} onSubmit={(e) => { e.preventDefault(); write('claude'); }}>
          <input value={wish} aria-label="What the new hooks should be about" placeholder="Something about the weight" onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
          <ClaudeButton type="submit" cost={() => hooksPrice(only)} busy={!!writing}>{fromFiles ? 'Write more for my files' : 'Write more'}</ClaudeButton>
          <Menu align="end" trigger={<IconButton label="Other ways to get hooks" icon={<Wand2 size={14} />} />} entries={[{ label: fromFiles ? 'Eight more for my files from the library, free' : 'Eight more from the library, free', icon: <Wand2 size={14} />, run: () => write('library') }]} />
        </form>
      ) : <Button icon={<Wand2 size={14} />} onClick={() => write('library')}>{fromFiles ? 'More for my files' : 'More from the library'}</Button>}
    </div>
  );
}

function Working() {
  const writing = useDoing((s) => s.hooks);
  const judging = useDoing((s) => s.judge);
  const now = writing ?? judging;
  if (!now) return null;
  return <p className={css.working}><Spinner size={12} /><span>{now.label}{now.count ? `, ${writing ? plural(now.count, 'hook') : `${now.count} done`}` : ''}</span><button type="button" onClick={now.stop}><Square size={9} fill="currentColor" />Stop</button></p>;
}

