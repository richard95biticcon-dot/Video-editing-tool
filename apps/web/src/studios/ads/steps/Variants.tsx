import { aspectOf, exactFps, sequenceDuration, timelinesOf, type AdVariant, type AdWorkspace } from '@cutroom/core';
import { PLATFORMS } from '@cutroom/core/marketing';
import { Check, Download, Info, Languages, Layers2, MoreHorizontal, PenLine, RefreshCw, Scissors, Sheet, Trash2, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { openDub } from '../../../editor/dub/work';
import { openShorter } from '../../../editor/shorter/ShorterDialog';
import { openTable } from '../../../editor/table/TableDialog';
import { expected, updateLabel } from '../../../editor/versions/update';
import { openVersions } from '../../../editor/versions/VersionsDialog';
import { useTableDrop } from '../../../kit';
import { plural } from '../../../lib/format';
import { inOrder, shortNames } from '../../../lib/names';
import { go, projectPath } from '../../../lib/router';
import { ReviewButton, useReviews } from '../../../review';
import { useApp } from '../../../state/app';
import { getProject, run, runTogether, useProject } from '../../../state/project';
import { openExport } from '../../../state/view';
import { Button, Empty, IconButton, Menu, Segmented, Tag, Tip, type MenuEntry } from '../../../ui';
import { judgePlan, LESSONS, familyName, familyOf, shapesFor } from '../craft/plan';
import { buildAds } from '../flow';
import { isMaking } from '../media/card';
import { usePoster } from '../media/posters';
import { Screen } from '../parts/Screen';
import { takeReport } from '../report';
import { goTo, hookNumber, pickedHooks, scoreIn, setOpen, useAd, useOpen } from '../state';
import { AdPosts } from './AdPosts';
import { Results } from './Results';
import css from './variants.module.css';

const toggled = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export function VariantsStep() {
  const ad = useAd();
  const sequences = useProject((p) => p.sequences);
  const nameOf = (v: AdVariant) => sequences[v.sequenceId]!.name;
  // Sequences can be deleted in the editor.
  const built = ad.variants.filter((v) => sequences[v.sequenceId]).sort((a, b) => inOrder(nameOf(a), nameOf(b)));
  const { view, adId } = useOpen();
  const [marked, setMarked] = useState<string[]>([]);
  const open = built.find((v) => v.sequenceId === adId) ?? built[0];
  const show = (sequenceId: string) => setOpen({ adId: sequenceId });
  const { over, target } = useTableDrop(takeReport);
  return (
    <div className={css.page} data-built={built.length > 0 || undefined} data-over={over || undefined} {...(built.length ? target : {})}>
      <section className={css.main}>
        {built.length > 0 && view === 'results' ? <Results openId={open!.sequenceId} onOpen={show} /> : (
          <>
            <Planner ad={ad} onBuilt={(ids) => show(ids[0]!)} />
            {built.length > 0
              ? <Built built={built} open={open!} marked={marked.filter((id) => built.some((v) => v.id === id))} onOpen={show} onMark={(id) => setMarked((m) => toggled(m, id))} />
              : <div className={css.none}><Empty title="No ads yet.">{ad.scripts.length ? 'Every ad becomes a timeline of its own, with captions, music and your logo. You can change everything in it afterwards.' : 'Write a script first. The hooks go in front of it.'}</Empty></div>}
          </>
        )}
      </section>
      {open && <Preview variant={open} />}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// What to build

function Planner({ ad, onBuilt }: { ad: AdWorkspace; onBuilt: (sequenceIds: string[]) => void }) {
  const hooks = pickedHooks(ad);
  const [without, setWithout] = useState<string[]>([]);
  const [scriptIds, setScriptIds] = useState<string[]>(() => ad.scripts.slice(0, 1).map((s) => s.id));
  const shapes = useMemo(() => shapesFor(ad.platforms), [ad.platforms]);
  const [chosen, setChosen] = useState<string[]>(['9:16']);
  const front = hooks.filter((h) => !without.includes(h.id));
  const scripts = ad.scripts.filter((s) => scriptIds.includes(s.id));
  const count = Math.max(1, front.length) * scripts.length * chosen.length;
  useApp((s) => s.jobs);
  const making = [...front, ...scripts.flatMap((s) => s.beats)].filter(isMaking).length;
  const advice = making
    ? { tone: 'warn', title: `${plural(making, 'picture or voice', 'pictures or voices')} still on the way.`, text: 'Ads that are built now go without. Wait for a moment, or build them again later.' }
    : judgePlan(front, scripts.length, chosen.length);
  const reason = !ad.scripts.length ? 'Write a script first' : !scripts.length ? 'Pick a script' : !chosen.length ? 'Pick a shape' : count > 60 ? 'That is over 60 ads. Pick fewer.' : null;
  const [building, setBuilding] = useState(false);
  const build = async () => {
    setBuilding(true);
    const made = await buildAds({ scriptIds: scripts.map((s) => s.id), hookIds: front.map((h) => h.id), aspects: chosen });
    setBuilding(false);
    if (made.length) onBuilt(made);
  };
  const platform = (id: string) => {
    const platforms = toggled(ad.platforms, id);
    if (platforms.length) run('set_ad_settings', { platforms });
  };
  return (
    <div className={css.plan}>
      <div className={css.choices}>
        <fieldset>
          <legend>Hooks <small>{front.length} of {hooks.length}</small></legend>
          {hooks.map((h) => (
            <Pick key={h.id} on={!without.includes(h.id)} onChange={() => setWithout(toggled(without, h.id))} label={h.verbal}>
              <b>{hookNumber(ad, h.id)}</b><span>{h.verbal}</span><Tip label={`If it wins: ${familyOf(h) ? LESSONS[familyOf(h)!].wins : 'your own line beats the patterns.'}`}><small>{familyName(h)} · {scoreIn(ad, h).total}</small></Tip>
            </Pick>
          ))}
          {!hooks.length && <p>No hook is in the test, so the script keeps its own opening. <button type="button" onClick={() => goTo('hooks')}>Pick hooks</button></p>}
        </fieldset>
        <div>
          <fieldset>
            <legend>Scripts</legend>
            {ad.scripts.map((s) => <Pick key={s.id} on={scriptIds.includes(s.id)} onChange={() => setScriptIds(toggled(scriptIds, s.id))} label={s.title}><span>{s.title}</span><small>{Math.round(s.seconds)} s</small></Pick>)}
            {!ad.scripts.length && <p>There is no script yet. <button type="button" onClick={() => goTo('script')}>Write one</button></p>}
          </fieldset>
          <fieldset>
            <legend>Runs on</legend>
            <div className={css.platforms}>{PLATFORMS.map((p) => <button key={p.id} type="button" aria-pressed={ad.platforms.includes(p.id)} onClick={() => platform(p.id)}>{p.name}</button>)}</div>
          </fieldset>
          <fieldset>
            <legend>Shapes</legend>
            {shapes.map((s) => <Pick key={s.aspect} on={chosen.includes(s.aspect)} onChange={() => setChosen(toggled(chosen, s.aspect))} label={s.label}><b>{s.aspect}</b><span>{s.places.length ? s.places.join(', ') : 'None of the chosen platforms needs it'}</span></Pick>)}
          </fieldset>
        </div>
      </div>
      <div className={css.advice} data-tone={advice.tone}>
        {advice.tone === 'good' ? <Check size={15} /> : <Info size={15} />}
        <p><b>{advice.title}</b> {advice.text}</p>
        <Tip label={reason ?? 'Each one becomes a timeline that you can edit'}><span><Button variant="primary" disabled={!!reason} busy={building} onClick={() => void build()}>{reason ? 'Build the ads' : building ? 'Finding people in your footage' : `Build ${plural(count, 'ad')}`}</Button></span></Tip>
      </div>
    </div>
  );
}

function Pick({ on, label, onChange, children }: { on: boolean; label: string; onChange: () => void; children: React.ReactNode }) {
  return <button type="button" role="checkbox" className={css.pick} aria-checked={on} aria-label={label} onClick={onChange}><i>{on && <Check size={11} strokeWidth={3} />}</i>{children}</button>;
}

// ---------------------------------------------------------------------------------------------------------------------
// What was built

function Built({ built, open, marked, onOpen, onMark }: { built: AdVariant[]; open: AdVariant; marked: string[]; onOpen: (sequenceId: string) => void; onMark: (id: string) => void }) {
  const ids = built.map((v) => v.sequenceId);
  const reviews = useReviews(ids);
  const sequences = useProject((p) => p.sequences);
  const names = useMemo(() => shortNames(built.map((v) => sequences[v.sequenceId]!.name)), [built, sequences]);
  const some = built.filter((v) => marked.includes(v.id));
  const chosen = some.length ? some : built;
  return (
    <div className={css.built}>
      <header>
        <h2>{plural(built.length, 'ad')}</h2>
        <span>{some.length ? `${some.length} marked` : 'Mark some to export only those'}</span>
        <Button variant="secondary" icon={<Download size={14} />} onClick={() => openExport(chosen.map((v) => v.sequenceId))}>{some.length ? `Export ${some.length}` : 'Export all'}</Button>
      </header>
      <ul>{built.map((v, i) => <AdCard key={v.id} variant={v} name={names[i]!} open={v === open} marked={marked.includes(v.id)} wrong={reviews.get(v.sequenceId)?.open.filter((f) => f.severity !== 'tip').length ?? 0} onOpen={onOpen} onMark={() => onMark(v.id)} />)}</ul>
    </div>
  );
}

const edit = (sequenceId: string): void => {
  run('activate_sequence', { sequenceId });
  go(projectPath(getProject().id, 'edit'));
};

function remove({ sequenceId }: AdVariant): void {
  runTogether('Remove an ad', (o) => {
    // A project keeps at least one timeline.
    if (timelinesOf(getProject()).length === 1) run('create_sequence', { name: 'Sequence 1' }, o);
    run('delete_sequence', { sequenceId }, o);
  });
}

/** Nothing to choose from when this is the only one of its kind. */
function updateEntry(sequenceId: string): MenuEntry {
  const others = expected(getProject(), getProject().sequences[sequenceId]!).map((v) => v.seq);
  return others.length > 0 && { label: updateLabel(others), icon: <Layers2 size={14} />, run: () => openVersions(sequenceId) };
}

function AdCard({ variant, name, open, marked, wrong, onOpen, onMark }: { variant: AdVariant; name: string; open: boolean; marked: boolean; wrong: number; onOpen: (sequenceId: string) => void; onMark: () => void }) {
  const ad = useAd();
  const seq = useProject((p) => p.sequences[variant.sequenceId]);
  const poster = usePoster(variant.sequenceId, seq?.tracks);
  if (!seq) return null;
  const hook = ad.hooks.find((h) => h.id === variant.hookId);
  const missing = seq.markers.filter((m) => m.kind === 'todo').length;
  const possible = ad.scripts.some((s) => s.id === variant.scriptId) && (!variant.hookId || !!hook);
  const again = async () => {
    const [made] = await buildAds({ scriptIds: [variant.scriptId], hookIds: variant.hookId ? [variant.hookId] : [], aspects: [aspectOf(seq.width, seq.height)] }, variant.sequenceId);
    if (made) onOpen(made);
  };
  return (
    <li className={css.ad} data-open={open || undefined}>
      <div className={css.picture}>
        <button type="button" className={css.poster} style={{ aspectRatio: `${seq.width} / ${seq.height}` }} aria-label={`Show ${seq.name}`} onClick={() => onOpen(variant.sequenceId)}>{poster && <img src={poster} alt="" />}</button>
        <button type="button" role="checkbox" className={css.mark} aria-checked={marked} aria-label={`Mark ${seq.name}`} onClick={onMark}>{marked && <Check size={12} strokeWidth={3} />}</button>
      </div>
      <div>
        <h3 title={seq.name}><span>{name}</span><small>{Math.round(sequenceDuration(seq) / exactFps(seq.fps))} s</small></h3>
        {hook && <p title={hook.verbal}>{hook.verbal}</p>}
      </div>
      <div className={css.tools}>
        {missing > 0 && <Tag tone="warn" title="The ad says what to film in these places">{plural(missing, 'shot')} missing</Tag>}
        {wrong > 0 && !missing && <Tag tone="warn" title="Open the ad and look at the check"><TriangleAlert size={10} /> {wrong} to check</Tag>}
        <span />
        <IconButton size="sm" label="Open in the editor" icon={<PenLine size={13} />} onClick={() => edit(variant.sequenceId)} />
        <Menu align="end" trigger={<IconButton size="sm" label="More" icon={<MoreHorizontal size={14} />} />} entries={() => [
          { label: 'Export this one', icon: <Download size={14} />, run: () => openExport([variant.sequenceId]) },
          { label: 'Make a shorter version', icon: <Scissors size={14} />, run: () => { run('activate_sequence', { sequenceId: variant.sequenceId }); openShorter(); } },
          { label: 'Make it in another language', icon: <Languages size={14} />, run: () => { run('activate_sequence', { sequenceId: variant.sequenceId }); openDub(); } },
          { label: 'Fill from a table', icon: <Sheet size={14} />, run: () => openTable(variant.sequenceId) },
          updateEntry(variant.sequenceId),
          { label: possible ? 'Build it again' : 'Its hook or script is gone', icon: <RefreshCw size={14} />, disabled: !possible, run: () => void again() },
          'line',
          { label: 'Remove', icon: <Trash2 size={14} />, tone: 'danger', run: () => remove(variant) },
        ]} />
      </div>
    </li>
  );
}

function Preview({ variant }: { variant: AdVariant }) {
  const project = useProject((p) => p);
  const seq = project.sequences[variant.sequenceId];
  const draft = useMemo(() => ({ project, sequenceId: variant.sequenceId }), [project, variant.sequenceId]);
  const others = useMemo(() => (seq ? expected(project, seq).map((v) => v.seq) : []), [project, seq]);
  const [tab, setTab] = useState<'ad' | 'post'>('ad');
  if (!seq) return null;
  const tabs = <Segmented label="About this ad" value={tab} onChange={setTab} options={[{ value: 'ad', label: 'Preview' }, { value: 'post', label: 'Post text' }]} />;
  if (tab === 'post') return <aside className={css.panel}>{tabs}<h3>{seq.name}</h3><AdPosts seq={seq} /></aside>;
  return (
    <aside className={css.panel}>
      {tabs}
      <div className={css.phone}><Screen draft={draft} subject={variant.sequenceId} bar /></div>
      <h3>{seq.name}</h3>
      <div className={css.actions}>
        <Button variant="secondary" icon={<PenLine size={14} />} onClick={() => edit(variant.sequenceId)}>Open in the editor</Button>
        <ReviewButton sequenceId={variant.sequenceId} />
        <Button variant="secondary" icon={<Download size={14} />} onClick={() => openExport([variant.sequenceId])}>Export</Button>
        {others.length > 0 && <Tip label="Takes what comes after the opening of this ad into the others. Each keeps its own opening."><Button variant="secondary" icon={<Layers2 size={14} />} onClick={() => openVersions(seq.id)}>{updateLabel(others)}</Button></Tip>}
        <Tip label="One ad for every product, price or city in a spreadsheet"><Button variant="secondary" icon={<Sheet size={14} />} onClick={() => openTable(seq.id)}>Fill from a table</Button></Tip>
      </div>
    </aside>
  );
}
