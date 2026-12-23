import { changesIn, exactFps, hasResults, holdsWork, sequenceDuration, timelinesOf, whyNotBuilt, type AdVariant, type AdWorkspace, type Change, type Sequence } from '@cutroom/core';
import { PLATFORMS } from '@cutroom/core/marketing';
import { Check, Download, Info, Languages, Layers2, MoreHorizontal, PenLine, RefreshCw, Scissors, Sheet, Square, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { openDub } from '../../../editor/dub/work';
import { openShorter } from '../../../editor/shorter/ShorterDialog';
import { openTable } from '../../../editor/table/TableDialog';
import { expected, updateLabel } from '../../../editor/versions/update';
import { openVersions } from '../../../editor/versions/VersionsDialog';
import { useTableDrop } from '../../../kit';
import { plural } from '../../../lib/format';
import { inOrder, shortNames } from '../../../lib/names';
import { go, projectPath } from '../../../lib/router';
import { listen } from '../../../lib/shortcuts';
import { ReviewButton, useReviews } from '../../../review';
import { toast, useApp } from '../../../state/app';
import { getProject, run, runTogether, undo, useProject } from '../../../state/project';
import { openExport } from '../../../state/view';
import { Button, Dialog, Empty, IconButton, Menu, Segmented, Spinner, Tag, Tip, type MenuEntry } from '../../../ui';
import { dueFor } from '../craft/due';
import { judgePlan, LESSONS, familyName, familyOf, shapesFor } from '../craft/plan';
import { buildAds, type Work } from '../flow';
import { isMaking } from '../media/card';
import { usePoster } from '../media/posters';
import { Screen } from '../parts/Screen';
import { takeReport } from '../report';
import { getAd, goTo, hookNumber, pickedHooks, scoreIn, showAd, useAd, useDoing, useOpen } from '../state';
import { AdPosts } from './AdPosts';
import { Results } from './Results';
import css from './variants.module.css';

const toggled = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export function VariantsStep() {
  const ad = useAd();
  const sequences = useProject((p) => p.sequences);
  const active = useProject((p) => p.activeSequenceId);
  const nameOf = (v: AdVariant) => sequences[v.sequenceId]!.name;
  // Sequences can be deleted in the editor.
  const built = ad.variants.filter((v) => sequences[v.sequenceId]).sort((a, b) => inOrder(nameOf(a), nameOf(b)));
  const view = useOpen((s) => s.view);
  const [marked, setMarked] = useState<string[]>([]);
  /** The ad to ask about, because building it again would lose something. */
  const [asked, setAsked] = useState<string | null>(null);
  const shown = built.find((v) => v.sequenceId === active);
  const open = shown ?? built[0];
  const first = built[0]?.sequenceId;
  // What is shown here is the open timeline, so the editor and the copilot work on the same one.
  useEffect(() => {
    if (!shown && first) showAd(first);
  }, [shown, first]);
  useEffect(() => (view === 'results' ? undefined : listen([
    { id: 'ads.edit', run: () => edit(getProject().activeSequenceId) },
    { id: 'ads.remove', run: () => {
      const some = getAd().variants.filter((v) => marked.includes(v.id));
      if (some.length) remove(some);
      else toast('Mark the ads that should go first.');
    } },
  ])), [marked, view]);
  const again = (sequenceId: string) => {
    const project = getProject();
    if (hasResults(project, sequenceId) || holdsWork(project.sequences[sequenceId]!, 'plan') !== false) setAsked(sequenceId);
    else void buildAds({ renew: [sequenceId] });
  };
  const { over, target } = useTableDrop(takeReport);
  return (
    <div className={css.page} data-built={built.length > 0 || undefined} data-over={over || undefined} {...(built.length ? target : {})}>
      <section className={css.main}>
        {built.length > 0 && view === 'results' ? <Results openId={open!.sequenceId} onOpen={showAd} /> : (
          <>
            <Planner ad={ad} built={built} />
            {built.length > 0
              ? <Built built={built} open={open!} marked={marked.filter((id) => built.some((v) => v.id === id))} onMark={(id) => setMarked((m) => toggled(m, id))} onAgain={again} />
              : <div className={css.none}><Empty title="No ads yet.">{ad.scripts.length ? 'Every ad becomes a timeline of its own, with captions, music and your logo. You can change everything in it afterwards.' : 'Write a script first. The hooks go in front of it.'}</Empty></div>}
          </>
        )}
      </section>
      {open && <Preview variant={open} onAgain={again} />}
      {built.some((v) => v.sequenceId === asked) && <BuildAgain variant={built.find((v) => v.sequenceId === asked)!} onClose={() => setAsked(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// What to build

const PLAIN_SHAPE = ['9:16'];

function Planner({ ad, built }: { ad: AdWorkspace; built: AdVariant[] }) {
  const project = useProject((p) => p);
  const hooks = pickedHooks(ad);
  const [without, setWithout] = useState<string[]>([]);
  const [scriptIds, setScriptIds] = useState<string[]>(() => ad.scripts.slice(0, 1).map((s) => s.id));
  const shapes = useMemo(() => shapesFor(ad.platforms), [ad.platforms]);
  const aspects = ad.aspects ?? (built.length ? [...new Set(built.map((v) => v.aspect))] : PLAIN_SHAPE);
  const front = hooks.filter((h) => !without.includes(h.id));
  const scripts = ad.scripts.filter((s) => scriptIds.includes(s.id));
  const due = dueFor(project, { scriptIds: scripts.map((s) => s.id), hookIds: front.map((h) => h.id), aspects });
  // When all that is left are ads with somebody's work in them, the press makes new ones beside those.
  const beside = !due.make.length && !due.renew.length;
  const work: Required<Pick<Work, 'make' | 'renew'>> = beside ? { make: due.kept.map((k) => k.combination), renew: [] } : due;
  const [news, old] = [work.make.length, work.renew.length];
  useApp((s) => s.jobs);
  const making = [...front, ...scripts.flatMap((s) => s.beats)].filter(isMaking).length;
  const building = useDoing((s) => s.build);
  const advice = making
    ? { tone: 'warn', title: `${plural(making, 'picture or voice', 'pictures or voices')} still on the way.`, text: 'Ads that are built now go without. Wait for a moment, or build them again later.' }
    : judgePlan(front, scripts.length, aspects.length);
  const reason = !ad.scripts.length ? 'Write a script first' : !scripts.length ? 'Pick a script' : !aspects.length ? 'Pick a shape' : !news && !old ? 'These ads have everything there is so far' : news + old > 60 ? 'That is over 60 ads. Pick fewer.' : null;
  const label = !news && !old ? (scripts.length && aspects.length ? 'Up to date' : 'Build the ads') : !news ? `Renew ${plural(old, 'ad')}` : beside ? `Build ${plural(news, 'new version')}` : `Build ${old ? news : plural(news, 'ad')}${old ? `, renew ${old}` : ''}`;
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
            {shapes.map((s) => <Pick key={s.aspect} on={aspects.includes(s.aspect)} onChange={() => run('set_ad_settings', { aspects: toggled(aspects, s.aspect) })} label={s.label}><b>{s.aspect}</b><span>{s.places.length ? s.places.join(', ') : 'None of the chosen platforms needs it'}</span></Pick>)}
          </fieldset>
        </div>
      </div>
      <div className={css.advice} data-tone={advice.tone}>
        {advice.tone === 'good' ? <Check size={15} /> : <Info size={15} />}
        <p><b>{advice.title}</b> {advice.text}{due.kept.length > 0 && <small>{keptLine(due.kept.length, due.kept.every((k) => k.known), beside)}</small>}</p>
        {building && <span className={css.working}><Spinner size={12} />{building.label}<button type="button" onClick={building.stop}><Square size={9} fill="currentColor" />Stop</button></span>}
        <Tip label={reason ?? (old ? 'Those that are there get what is new, in their place. New ones become timelines of their own.' : 'Each one becomes a timeline that you can edit')}><span><Button variant="primary" disabled={!!reason} busy={!!building} onClick={() => void buildAds(work)}>{label}</Button></span></Tip>
      </div>
    </div>
  );
}

/** Why some ads are left out, and how to get what is new into them. */
function keptLine(count: number, known: boolean, beside: boolean): string {
  const many = count > 1;
  const why = known ? `${plural(count, 'ad')} ${many ? 'hold' : 'holds'} work of your own` : `${plural(count, 'ad')} may hold work of your own, from before the app noted that`;
  return beside ? `${why}. ${many ? 'They stay as they are, and new versions go' : 'It stays as it is, and a new version goes'} beside ${many ? 'them' : 'it'}.` : `${why} and ${many ? 'stay as they are' : 'stays as it is'}.`;
}

function Pick({ on, label, onChange, children }: { on: boolean; label: string; onChange: () => void; children: React.ReactNode }) {
  return <button type="button" role="checkbox" className={css.pick} aria-checked={on} aria-label={label} onClick={onChange}><i>{on && <Check size={11} strokeWidth={3} />}</i>{children}</button>;
}

// ---------------------------------------------------------------------------------------------------------------------
// What was built

/** What is different by now from what an ad was built from, short enough for a small tag. */
const CHANGED: Record<Change, string> = { hook: 'Changed hook', script: 'Changed script', voices: 'New voice', pictures: 'New picture', brand: 'Changed brand', music: 'Other music', captions: 'Other captions' };
const inWords = (changes: readonly Change[]): string => changes.map((c, i) => (i ? CHANGED[c].toLowerCase() : CHANGED[c])).join(', ');

function Built({ built, open, marked, onMark, onAgain }: { built: AdVariant[]; open: AdVariant; marked: string[]; onMark: (id: string) => void; onAgain: (sequenceId: string) => void }) {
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
        <span>{some.length ? `${some.length} marked` : 'Mark some to export or remove only those'}</span>
        {some.length > 0 && <Tip label="Undo brings them back" shortcut="ads.remove"><Button variant="ghost" icon={<Trash2 size={14} />} onClick={() => remove(some)}>Remove {some.length}</Button></Tip>}
        <Button variant="secondary" icon={<Download size={14} />} onClick={() => openExport(chosen.map((v) => v.sequenceId))}>{some.length ? `Export ${some.length}` : 'Export all'}</Button>
      </header>
      <ul>{built.map((v, i) => <AdCard key={v.id} variant={v} seq={sequences[v.sequenceId]!} name={names[i]!} open={v === open} marked={marked.includes(v.id)} wrong={reviews.get(v.sequenceId)?.open.filter((f) => f.severity !== 'tip').length ?? 0} onMark={() => onMark(v.id)} onAgain={() => onAgain(v.sequenceId)} />)}</ul>
    </div>
  );
}

const edit = (sequenceId: string): void => {
  showAd(sequenceId);
  go(projectPath(getProject().id, 'edit'));
};

function remove(some: readonly AdVariant[]): void {
  const ids = some.map((v) => v.sequenceId);
  const gone = runTogether(some.length > 1 ? `Remove ${some.length} ads` : 'Remove an ad', (o) => {
    // A project keeps at least one timeline.
    if (timelinesOf(getProject()).every((s) => ids.includes(s.id))) run('create_sequence', { name: 'Sequence 1' }, o);
    for (const sequenceId of ids) run('delete_sequence', { sequenceId }, o);
  });
  if (gone) toast(`${plural(some.length, 'ad')} removed.`, { action: { label: 'Undo', run: undo } });
}

/** Nothing to choose from when this is the only one of its kind. */
function updateEntry(sequenceId: string): MenuEntry {
  const others = expected(getProject(), getProject().sequences[sequenceId]!).map((v) => v.seq);
  return others.length > 0 && { label: updateLabel(others), icon: <Layers2 size={14} />, run: () => openVersions(sequenceId) };
}

function AdCard({ variant, seq, name, open, marked, wrong, onMark, onAgain }: { variant: AdVariant; seq: Sequence; name: string; open: boolean; marked: boolean; wrong: number; onMark: () => void; onAgain: () => void }) {
  const project = useProject((p) => p);
  const poster = usePoster(variant.sequenceId, seq.tracks);
  const hook = project.ad.hooks.find((h) => h.id === variant.hookId);
  const missing = seq.markers.filter((m) => m.kind === 'todo').length;
  const [changes, cannot] = [changesIn(project, seq), whyNotBuilt(project, seq)];
  const here = (work: () => void) => () => {
    showAd(variant.sequenceId);
    work();
  };
  return (
    <li className={css.ad} data-open={open || undefined}>
      <div className={css.picture}>
        <button type="button" className={css.poster} style={{ aspectRatio: `${seq.width} / ${seq.height}` }} aria-label={`Show ${seq.name}`} onClick={() => showAd(variant.sequenceId)}>{poster && <img src={poster} alt="" />}</button>
        <button type="button" role="checkbox" className={css.mark} aria-checked={marked} aria-label={`Mark ${seq.name}`} onClick={onMark}>{marked && <Check size={12} strokeWidth={3} />}</button>
      </div>
      <div>
        <h3 title={seq.name}><span>{name}</span><small>{Math.round(sequenceDuration(seq) / exactFps(seq.fps))} s</small></h3>
        {hook && <p title={hook.verbal}>{hook.verbal}</p>}
        <div className={css.tags}>
          {changes.length > 0 && <Tag tone="warn" title={`Different since this ad was built: ${inWords(changes)}`}>{CHANGED[changes[0]!]}{changes.length > 1 && `, +${changes.length - 1}`}</Tag>}
          {holdsWork(seq, 'plan') && <Tag title="There is work of your own in it. Building the others leaves it alone.">Edited</Tag>}
          {missing > 0 && <Tag tone="warn" title="The ad says what to film in these places">{plural(missing, 'shot')} missing</Tag>}
          {wrong > 0 && !missing && <Tag tone="warn" title="Open the ad and look at the check"><TriangleAlert size={10} /> {wrong} to check</Tag>}
        </div>
      </div>
      <div className={css.tools}>
        {changes.length > 0 && !cannot && <Button size="sm" onClick={onAgain}>Build again</Button>}
        <span />
        <IconButton size="sm" label="Open in the editor" icon={<PenLine size={13} />} onClick={() => edit(variant.sequenceId)} />
        <Menu align="end" trigger={<IconButton size="sm" label="More" icon={<MoreHorizontal size={14} />} />} entries={() => [
          { label: 'Export this one', icon: <Download size={14} />, run: () => openExport([variant.sequenceId]) },
          { label: 'Make a shorter version', icon: <Scissors size={14} />, run: here(openShorter) },
          { label: 'Make it in another language', icon: <Languages size={14} />, run: here(openDub) },
          { label: 'Fill from a table', icon: <Sheet size={14} />, run: () => openTable(variant.sequenceId) },
          updateEntry(variant.sequenceId),
          { label: 'Build it again', icon: <RefreshCw size={14} />, ...(cannot ? { disabled: true, why: cannot } : {}), run: onAgain },
          'line',
          { label: 'Remove', icon: <Trash2 size={14} />, tone: 'danger', run: () => remove([variant]) },
        ]} />
      </div>
    </li>
  );
}

/** Asked before anything is lost. Without an answer the ad stays as it is. */
function BuildAgain({ variant, onClose }: { variant: AdVariant; onClose: () => void }) {
  const project = useProject((p) => p);
  const seq = project.sequences[variant.sequenceId]!;
  const ran = hasResults(project, seq.id);
  const start = (work: Work) => () => {
    onClose();
    void buildAds(work);
  };
  return (
    <Dialog
      open onClose={onClose} title="Build it again?" about={seq.name}
      footer={<><Button onClick={onClose}>Cancel</Button>{!ran && <Button variant="danger" onClick={start({ renew: [seq.id], anyway: true })}>Replace it</Button>}<Button variant="primary" onClick={start({ make: [variant] })}>Build a new version beside it</Button></>}
    >
      <p className={css.ask}>
        {ran ? 'There are results for it, so it stays the film that people saw. A new version goes beside it, and the numbers of the two stay apart.'
          : seq.built ? 'There is work of your own in it, which is lost when it is replaced. A new version beside it leaves it as it is.'
            : 'It is from before the app noted when somebody works on an ad. If you have changed something in it, that is lost when it is replaced. A new version beside it leaves it as it is.'}
      </p>
    </Dialog>
  );
}

function Preview({ variant, onAgain }: { variant: AdVariant; onAgain: (sequenceId: string) => void }) {
  const project = useProject((p) => p);
  const seq = project.sequences[variant.sequenceId];
  const draft = useMemo(() => ({ project, sequenceId: variant.sequenceId }), [project, variant.sequenceId]);
  const others = useMemo(() => (seq ? expected(project, seq).map((v) => v.seq) : []), [project, seq]);
  const [tab, setTab] = useState<'ad' | 'post'>('ad');
  if (!seq) return null;
  const tabs = <Segmented label="About this ad" value={tab} onChange={setTab} options={[{ value: 'ad', label: 'Preview' }, { value: 'post', label: 'Post text' }]} />;
  if (tab === 'post') return <aside className={css.panel}>{tabs}<h3>{seq.name}</h3><AdPosts seq={seq} /></aside>;
  const [changes, cannot, work] = [changesIn(project, seq), whyNotBuilt(project, seq), holdsWork(seq, 'plan')];
  const current = seq.built?.from && !changes.length && !work;
  const state = [
    changes.length > 0 && `Not in this ad yet: ${inWords(changes).toLowerCase()}.`,
    work && 'There is work of your own in it.',
    !seq.built?.from && !cannot && 'It is from before the app noted what an ad is built from, so it cannot say whether something is new.',
  ].filter(Boolean).join(' ');
  return (
    <aside className={css.panel}>
      {tabs}
      <div className={css.phone}><Screen draft={draft} subject={variant.sequenceId} bar /></div>
      <h3>{seq.name}</h3>
      {state && <p className={css.state} data-old={changes.length > 0 || undefined}>{state}</p>}
      <div className={css.actions}>
        <Button variant="secondary" icon={<PenLine size={14} />} onClick={() => edit(variant.sequenceId)}>Open in the editor</Button>
        <ReviewButton sequenceId={variant.sequenceId} />
        <Button variant="secondary" icon={<Download size={14} />} onClick={() => openExport([variant.sequenceId])}>Export</Button>
        <Tip label={cannot ?? (current ? 'It has everything there is so far' : 'From its hook and script as they are now, with the voices and pictures of today')}><span><Button variant="secondary" icon={<RefreshCw size={14} />} disabled={!!cannot || !!current} onClick={() => onAgain(seq.id)}>Build it again</Button></span></Tip>
        {others.length > 0 && <Tip label="Takes what comes after the opening of this ad into the others. Each keeps its own opening."><Button variant="secondary" icon={<Layers2 size={14} />} onClick={() => openVersions(seq.id)}>{updateLabel(others)}</Button></Tip>}
        <Tip label="One ad for every product, price or city in a spreadsheet"><Button variant="secondary" icon={<Sheet size={14} />} onClick={() => openTable(seq.id)}>Fill from a table</Button></Tip>
      </div>
    </aside>
  );
}
