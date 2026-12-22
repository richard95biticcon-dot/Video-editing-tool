import type { AdHook, AdWorkspace } from '@cutroom/core';
import type { HookFamily } from '@cutroom/core/marketing';
import { ArrowDownWideNarrow, BookOpen, Combine, Pencil, Sparkles, Square, Wand2 } from 'lucide-react';
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { create } from 'zustand';
import { actionAt } from '../../../keys/store';
import { plural } from '../../../lib/format';
import { comboOf } from '../../../lib/shortcuts';
import { openSettings } from '../../../state/app';
import { run } from '../../../state/project';
import { Button, Empty, IconButton, Menu, Segmented, Select, Spinner, Tip } from '../../../ui';
import { FAMILY_NAMES } from '../craft/patterns';
import { familyOf, judgePlan } from '../craft/plan';
import { paceOf } from '../craft/script';
import { addHooks, judgeHooks, suggestHooks, writeMoreHooks } from '../flow';
import { angleOf, contextFor, goTo, hookNumber, oneStep, pickedAngles, pickedHooks, scoreIn, setOpen, useAd, useClaude, useDoing, useOpen } from '../state';
import { HookPanel } from './HookPanel';
import { HookRow } from './HookRow';
import css from './hooks.module.css';
import { Mixer } from './Mixer';
import { PatternLibrary } from './PatternLibrary';

type Show = 'all' | 'test' | 'check';
interface Filter {
  family: HookFamily | 'own' | null;
  show: Show;
  sort: 'score' | 'new';
}
/** Kept while the project is open, so coming back from another step finds the same list. */
const useFilter = create<Filter>(() => ({ family: null, show: 'all', sort: 'score' }));
const setFilter = useFilter.setState;

const kindOf = (hook: AdHook): HookFamily | 'own' => familyOf(hook) ?? 'own';
/** Something a person has to look at before this may run. */
const needsLook = (ad: AdWorkspace, hook: AdHook): boolean => scoreIn(ad, hook).issues.length > 0;

function useShown(ad: AdWorkspace): AdHook[] {
  const angleId = useOpen((s) => s.angleId);
  const { family, show, sort } = useFilter();
  const order = useRef<{ key: string; ids: string[] }>({ key: '', ids: [] });
  return useMemo(() => {
    const list = ad.hooks.filter((h) => (!angleId || (angleId === 'none' ? !h.angleId : h.angleId === angleId)) && (!family || kindOf(h) === family) && (show === 'all' || (show === 'test' ? h.picked : needsLook(ad, h))));
    // A row must not jump away while somebody types in it, so the order only changes when hooks come or go.
    const key = `${sort} ${angleId} ${family} ${show} ${list.map((h) => h.id).sort().join()}`;
    if (order.current.key !== key) order.current = { key, ids: [...list].sort((a, b) => (sort === 'new' ? ad.hooks.indexOf(b) - ad.hooks.indexOf(a) : scoreIn(ad, b).total - scoreIn(ad, a).total)).map((h) => h.id) };
    const byId = new Map(list.map((h) => [h.id, h]));
    return order.current.ids.flatMap((id) => byId.get(id) ?? []);
  }, [ad, angleId, family, show, sort]);
}

export function HooksStep() {
  const ad = useAd();
  const writing = useDoing((s) => s.hooks);
  const wanted = useOpen((s) => s.hookId);
  const [mixing, setMixing] = useState(false);
  const [library, setLibrary] = useState(false);
  const shown = useShown(ad);
  const list = useRef<HTMLUListElement>(null);
  const open = ad.hooks.find((h) => h.id === wanted) ?? shown[0] ?? ad.hooks[0];
  const writeOwn = () => {
    const angleId = useOpen.getState().angleId;
    const [id] = addHooks([{ patternId: null, verbal: '', onScreen: '', visual: '', shotId: null }], angleId && angleId !== 'none' ? angleId : (pickedAngles(ad)[0]?.id ?? null), oneStep('Write a hook'));
    if (!id) return;
    setFilter({ family: null, show: 'all', sort: 'new' });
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
  if (!ad.hooks.length && !writing) return <><NoHooks onOwn={writeOwn} onLibrary={() => setLibrary(true)} />{library && <PatternLibrary onClose={() => setLibrary(false)} />}</>;
  return (
    <div className={css.page}>
      <Rail ad={ad} onLibrary={() => setLibrary(true)} onMix={() => setMixing(true)} onOwn={writeOwn} />
      <section className={css.main}>
        <TestStrip ad={ad} />
        <Toolbar ad={ad} shown={shown} />
        <Working />
        <ul ref={list} className={css.list} tabIndex={0} aria-label="Hooks" onKeyDown={keys}>
          {shown.map((h) => <HookRow key={h.id} hook={h} number={hookNumber(ad, h.id)} score={scoreIn(ad, h)} facts={contextFor(ad, angleOf(ad, h.angleId)).facts} angle={angleOf(ad, h.angleId)?.title ?? null} pace={paceOf(ad.voice.speed)} open={h === open} />)}
          {!shown.length && writing && [0, 1, 2, 3].map((n) => <li key={n} className={css.waiting} style={{ animationDelay: `${n * 120}ms` }} />)}
          {!shown.length && !writing && <li className={css.none}><Empty title="No hook fits this filter.">Take a filter off, or write more.</Empty></li>}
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
          {claude && <Button size="lg" variant="ai" icon={<Sparkles size={15} />} onClick={() => void writeMoreHooks({ by: 'claude' })}>Write hooks with Claude</Button>}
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

// ---------------------------------------------------------------------------------------------------------------------
// The filters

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
        {row('all', 'All angles', ad.hooks.length, !angleId, () => setOpen({ angleId: null }))}
        {angles.map((a) => row(a.id, a.title, ad.hooks.filter((h) => h.angleId === a.id).length, angleId === a.id, () => setOpen({ angleId: a.id })))}
        {loose > 0 && angles.length > 0 && row('none', 'Without an angle', loose, angleId === 'none', () => setOpen({ angleId: 'none' }))}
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
      <Tip label="The strongest hook of each kind, five in all"><Button size="sm" onClick={() => suggestHooks(oneStep('Suggest a test'), true)}>Suggest</Button></Tip>
    </div>
  );
}

function Toolbar({ ad, shown }: { ad: AdWorkspace; shown: AdHook[] }) {
  const { show, sort } = useFilter();
  const angleId = useOpen((s) => s.angleId);
  const claude = useClaude();
  const writing = useDoing((s) => s.hooks);
  const judging = useDoing((s) => s.judge);
  const [wish, setWish] = useState('');
  const only = angleId && angleId !== 'none' ? { angleId } : {};
  const check = ad.hooks.filter((h) => needsLook(ad, h)).length;
  const write = (by: 'claude' | 'library') => void writeMoreHooks({ by, ...only, ...(wish.trim() ? { wish } : {}) }).then(() => setWish(''));
  return (
    <div className={css.toolbar}>
      <Segmented label="Which hooks" value={show} onChange={(v) => setFilter({ show: v })} options={[{ value: 'all', label: 'All' }, { value: 'test', label: `In the test ${pickedHooks(ad).length}` }, { value: 'check', label: `To check ${check}`, title: 'A platform might reject these, or they need proof' }]} />
      <Select className={css.sort!} label="Order" value={sort} options={[{ value: 'score', label: 'Best first' }, { value: 'new', label: 'Newest first' }]} onChange={(v) => setFilter({ sort: v as Filter['sort'] })} />
      <span className={css.push} />
      {claude && <Tip label="Claude compares all hooks in this list and scores them again"><Button size="sm" variant="ghost" busy={!!judging} disabled={!shown.length} icon={<ArrowDownWideNarrow size={13} />} onClick={() => void judgeHooks(shown.map((h) => h.id))}>Judge</Button></Tip>}
      {claude ? (
        <form className={css.write} onSubmit={(e) => { e.preventDefault(); write('claude'); }}>
          <input value={wish} aria-label="What the new hooks should be about" placeholder="Something about the weight" onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
          <Button type="submit" variant="ai" busy={!!writing} icon={<Sparkles size={14} />}>Write more</Button>
          <Menu align="end" trigger={<IconButton label="Other ways to get hooks" icon={<Wand2 size={14} />} />} entries={[{ label: 'Eight more from the library, free', icon: <Wand2 size={14} />, run: () => write('library') }]} />
        </form>
      ) : <Button icon={<Wand2 size={14} />} onClick={() => write('library')}>More from the library</Button>}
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

