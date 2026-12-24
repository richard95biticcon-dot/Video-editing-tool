import { beatTimes, changesIn, derivedFrom, exactFps, hasResults, holdsWork, sequenceDuration, timelinesOf, totalSeconds, whyNotBuilt, type AdVariant, type AdWorkspace, type Change, type Project, type Sequence } from '@cutroom/core';
import { Check, Copy, Download, Info, Languages, Layers2, MoreHorizontal, PenLine, RefreshCw, Scissors, Sheet, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { change, openDub } from '../../../editor/dub/work';
import { hasOthers, openSharing } from '../../../editor/endCard/sharing';
import { openShorter } from '../../../editor/shorter/ShorterDialog';
import { openTable } from '../../../editor/table/TableDialog';
import { ahead, expected, updateLabel } from '../../../editor/versions/update';
import { openVersions } from '../../../editor/versions/VersionsDialog';
import { useTableDrop, Working } from '../../../kit';
import { plural } from '../../../lib/format';
import { inOrder, shortNames } from '../../../lib/names';
import { go, projectPath } from '../../../lib/router';
import { listen } from '../../../lib/shortcuts';
import { ReviewButton, useReviews } from '../../../review';
import { toast, useApp } from '../../../state/app';
import { getProject, run, runTogether, undo, useProject } from '../../../state/project';
import { openExport } from '../../../state/view';
import { useVisit } from '../../visit';
import { Button, Dialog, Empty, IconButton, Menu, Segmented, Tag, Tip, type MenuEntry } from '../../../ui';
import { dueFor } from '../craft/due';
import { judgePlan, LESSONS, familyName, familyOf, shapesOf } from '../craft/plan';
import { buildAds, type Work } from '../flow';
import { isMaking } from '../media/card';
import { usePoster } from '../media/posters';
import { Pick, Places, toggled } from '../parts/Places';
import { Screen } from '../parts/Screen';
import { takeReport } from '../report';
import { getAd, goTo, hookNumber, openScript, pickedHooks, scoreIn, showAd, useAd, useDoing, useOpen } from '../state';
import { AdPosts } from './AdPosts';
import { Results } from './Results';
import css from './variants.module.css';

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
  useVisit(shown ? undefined : first);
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
            <Planner ad={ad} />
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

function Planner({ ad }: { ad: AdWorkspace }) {
  const project = useProject((p) => p);
  const hooks = pickedHooks(ad);
  const [without, setWithout] = useState<string[]>([]);
  // The one somebody has just been working on.
  const [scriptIds, setScriptIds] = useState<string[]>(() => ad.scripts.filter((s) => s === openScript(ad, useOpen.getState().scriptId)).map((s) => s.id));
  const aspects = shapesOf(project);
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
            {ad.scripts.map((s) => <Pick key={s.id} on={scriptIds.includes(s.id)} onChange={() => setScriptIds(toggled(scriptIds, s.id))} label={s.title}><span>{s.title}</span><small>{Math.round(totalSeconds(beatTimes(ad, project.assets, s, front[0] ?? null)))} s</small></Pick>)}
            {!ad.scripts.length && <p>There is no script yet. <button type="button" onClick={() => goTo('script')}>Write one</button></p>}
          </fieldset>
          <Places />
        </div>
      </div>
      <div className={css.advice} data-tone={advice.tone}>
        {advice.tone === 'good' ? <Check size={15} /> : <Info size={15} />}
        <p><b>{advice.title}</b> {advice.text}{due.kept.length > 0 && <small>{keptLine(due.kept.length, due.kept.every((k) => k.known), beside)}</small>}</p>
        {building && <Working label={building.label} signal={building.signal} onStop={building.stop} />}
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

interface Renewal {
  short: string;
  label: string;
  about: string;
  cannot: string | null;
  run: () => void;
}
/** How an ad gets what is new: built from the plan again, or through the one it was made from. */
function renewalOf(project: Project, seq: Sequence, again: () => void): Renewal {
  const { original, way } = derivedFrom(project, seq) ?? {};
  if (!original) return { short: 'Build again', label: 'Build it again', about: 'From its hook and script as they are now, with the voices and pictures of today', cannot: whyNotBuilt(project, seq), run: again };
  const { id } = original;
  if (way === 'update') return { short: 'Update', label: 'Update it from its original', about: 'What is in its original now goes into this one as well', cannot: null, run: () => openVersions(id) };
  return {
    short: 'Translate again', label: 'Translate it again', about: 'From its original as that is now. Only what is new is translated and spoken.', cannot: null,
    run: () => {
      showAd(id);
      change(id, { language: seq.language! });
      openDub();
    },
  };
}

function AdCard({ variant, seq, name, open, marked, wrong, onMark, onAgain }: { variant: AdVariant; seq: Sequence; name: string; open: boolean; marked: boolean; wrong: number; onMark: () => void; onAgain: () => void }) {
  const project = useProject((p) => p);
  const poster = usePoster(variant.sequenceId, seq.tracks);
  const hook = project.ad.hooks.find((h) => h.id === variant.hookId);
  const missing = seq.markers.filter((m) => m.kind === 'todo').length;
  const [changes, renewal, newer] = [changesIn(project, seq), renewalOf(project, seq, onAgain), ahead(project, seq)];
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
          {changes.length > 0 && <Tag tone="warn" title={`${derivedFrom(project, seq) ? 'New in its original since then' : 'Different since this ad was built'}: ${inWords(changes)}`}>{CHANGED[changes[0]!]}{changes.length > 1 && `, +${changes.length - 1}`}</Tag>}
          {newer && <button type="button" onClick={() => openVersions(newer.id)}><Tag tone="warn" title={`"${newer.name}" has changes that this one does not have yet`}>Not up to date</Tag></button>}
          {holdsWork(seq, 'plan') && <Tag title="There is work of your own in it. Building the others leaves it alone.">Edited</Tag>}
          {missing > 0 && <Tag tone="warn" title="The ad says what to film in these places">{plural(missing, 'shot')} missing</Tag>}
          {wrong > 0 && !missing && <ReviewButton sequenceId={variant.sequenceId} button={<button type="button" onClick={() => showAd(variant.sequenceId)}><Tag tone="warn"><TriangleAlert size={10} /> {wrong} to check</Tag></button>} />}
        </div>
      </div>
      <div className={css.tools}>
        {changes.length > 0 && !renewal.cannot && <Button size="sm" onClick={renewal.run}>{renewal.short}</Button>}
        <span />
        <IconButton size="sm" label="Open in the editor" icon={<PenLine size={13} />} onClick={() => edit(variant.sequenceId)} />
        <Menu align="end" trigger={<IconButton size="sm" label="More" icon={<MoreHorizontal size={14} />} />} entries={() => [
          { label: 'Export this one', icon: <Download size={14} />, run: () => openExport([variant.sequenceId]) },
          { label: 'Make a shorter version', icon: <Scissors size={14} />, run: here(openShorter) },
          { label: 'Make it in another language', icon: <Languages size={14} />, run: here(openDub) },
          { label: 'Fill from a table', icon: <Sheet size={14} />, run: () => openTable(variant.sequenceId) },
          updateEntry(variant.sequenceId),
          hasOthers() && { label: 'Same end card in other videos', icon: <Copy size={14} />, run: () => openSharing(variant.sequenceId) },
          { label: renewal.label, icon: <RefreshCw size={14} />, ...(renewal.cannot ? { disabled: true, why: renewal.cannot } : {}), run: renewal.run },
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
  const spoken = !ran && changesIn(project, seq).includes('voices');
  const start = (work: Work) => () => {
    onClose();
    void buildAds(work);
  };
  return (
    <Dialog
      open onClose={onClose} title="Build it again?" about={seq.name} width={spoken ? 620 : 520}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          {!ran && <Button variant="danger" onClick={start({ renew: [seq.id], anyway: true })}>Replace it</Button>}
          <Button variant={spoken ? 'secondary' : 'primary'} onClick={start({ make: [variant] })}>Build a new version beside it</Button>
          {spoken && <Button variant="primary" onClick={start({ renew: [seq.id], only: 'voices' })}>Only put in the new voice</Button>}
        </>
      }
    >
      <p className={css.ask}>
        {ran ? 'There are results for it, so it stays the film that people saw. A new version goes beside it, and the numbers of the two stay apart.'
          : seq.built ? 'There is work of your own in it. What you have moved, resized or hidden stays, other changes are lost when it is replaced. A new version beside it leaves it as it is.'
            : 'It is from before the app noted when somebody works on an ad. If you have changed something in it, that is lost when it is replaced. A new version beside it leaves it as it is.'}
        {spoken && ' The new recordings can also go into it on their own: scenes last as long as their line, and everything else stays.'}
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
  const [changes, work, derived] = [changesIn(project, seq), holdsWork(seq, 'plan'), derivedFrom(project, seq)];
  const renewal = renewalOf(project, seq, () => onAgain(seq.id));
  const current = seq.built?.from && !changes.length && !work;
  const state = [
    changes.length > 0 && `${derived ? 'New in its original since then' : 'Not in this ad yet'}: ${inWords(changes).toLowerCase()}.`,
    derived?.original && changesIn(project, derived.original).length > 0 && `Its original is out of date itself, so bring "${derived.original.name}" up to date first.`,
    work && 'There is work of your own in it.',
    !seq.built?.from && !renewal.cannot && 'It is from before the app noted what an ad is built from, so it cannot say whether something is new.',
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
        <Tip label={renewal.cannot ?? (current ? 'It has everything there is so far' : renewal.about)}><span><Button variant="secondary" icon={<RefreshCw size={14} />} disabled={!!renewal.cannot || !!current} onClick={renewal.run}>{renewal.label}</Button></span></Tip>
        {others.length > 0 && <Tip label="Takes what comes after the opening of this ad into the others. Each keeps its own opening."><Button variant="secondary" icon={<Layers2 size={14} />} onClick={() => openVersions(seq.id)}>{updateLabel(others)}</Button></Tip>}
        <Tip label="One ad for every product, price or city in a spreadsheet"><Button variant="secondary" icon={<Sheet size={14} />} onClick={() => openTable(seq.id)}>Fill from a table</Button></Tip>
      </div>
    </aside>
  );
}
