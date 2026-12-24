/** Everything about the next export: which sequences, how, under what name, and what the check says about them. */
import { aspectOf, exactFps, sequenceDuration, type Project, type Sequence, type TimelineFormat } from '@cutroom/core';
import { ChevronDown, TriangleAlert } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Thumb } from '../kit';
import { ahead } from '../editor/versions/update';
import { openVersions } from '../editor/versions/VersionsDialog';
import { bytes, clock, plural } from '../lib/format';
import { go, projectPath } from '../lib/router';
import { ReviewList, ReviewSummary, useReviews } from '../review';
import { run, useProject } from '../state/project';
import { Button } from '../ui';
import { CaptionsFile } from './CaptionsFile';
import { Chapters } from './Chapters';
import { Episode } from './Episode';
import css from './export.module.css';
import { wholeSequences, type Form, type OutFile } from './form';
import { Moment } from './Moment';
import { Notice } from './Notice';
import { Options } from './Options';
import { printLimits, printShapes, shapeFor, type Limits, type Preset } from './presets';
import { lostIn } from './run';

export function NewExport({ form, onClose }: { form: Form; onClose: () => void }) {
  const { preset, format: { part }, files, putBack } = form;
  return (
    <>
      <div className={css.head}>
        <h3>{preset.name}</h3>
        <p>{preset.about}{preset.limits && ` Made for ${printLimits(preset.limits)}.`}</p>
        {putBack && <p>You changed some of its settings. <Button size="sm" variant="ghost" onClick={putBack}>Put them back</Button></p>}
      </div>
      <Which form={form} />
      <Late form={form} />
      <Options form={form} />
      <Episode form={form} />
      <Versions form={form} onClose={onClose} />
      {preset.limits && <Misfits form={form} limits={preset.limits} />}
      {part === 'still' && files.length > 0 && <Moment form={form} />}
      {part === 'edit' && <Lost form={form} />}
      <Chapters form={form} />
      {part === 'video' ? <Check files={files} preset={preset} onClose={onClose} /> : <Stops files={files} />}
      {part === 'captions' && <CaptionsFile form={form} />}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Which sequences

/** The first picture people will see, near enough. */
function openingOf(project: Project, seq: Sequence) {
  const clips = seq.tracks.filter((t) => t.kind === 'video' && !t.hidden).flatMap((t) => t.clips).filter((c) => c.assetId && c.enabled).sort((a, b) => a.start - b.start);
  return clips[0] && { asset: project.assets[clips[0].assetId!], at: clips[0].sourceIn };
}

function Which({ form: { chosen, choose } }: { form: Form }) {
  const project = useProject((p) => p);
  const listed = useMemo(() => {
    const whole = wholeSequences(project);
    // Someone may have asked for a nested one by opening it.
    return [...chosen.flatMap((id) => (whole.some((s) => s.id === id) ? [] : (project.sequences[id] ?? []))), ...whole];
  }, [project, chosen]);
  const list = useRef<HTMLUListElement>(null);
  // What is ticked when the window opens may be far down.
  useLayoutEffect(() => {
    const [ul, first] = [list.current, list.current?.querySelector('input:checked')?.closest('li')];
    if (ul && first) ul.scrollTop += first.getBoundingClientRect().top - ul.getBoundingClientRect().top - ul.clientHeight / 2 + first.clientHeight / 2;
  }, []);
  const row = (seq: Sequence, box: ReactNode) => {
    const opening = openingOf(project, seq);
    return (
      <>
        {box}
        <Thumb asset={opening?.asset} {...(opening?.asset?.kind === 'video' ? { at: opening.at } : {})} scrub={false} badge={false} className={css.thumb} />
        <span><b title={seq.name}>{seq.name}</b><small>{seq.width} × {seq.height}, {clock(sequenceDuration(seq) / exactFps(seq.fps))}</small></span>
      </>
    );
  };
  if (listed.length === 1) return <div className={css.only}>{row(listed[0]!, null)}</div>;
  const toggle = (id: string) => choose(chosen.includes(id) ? chosen.filter((c) => c !== id) : listed.filter((s) => s.id === id || chosen.includes(s.id)).map((s) => s.id));
  return (
    <section>
      <div className={css.title}>
        <h4>Sequences</h4>
        <small>{chosen.length} of {listed.length}</small>
        <Button size="sm" variant="ghost" disabled={chosen.length === listed.length} onClick={() => choose(listed.map((s) => s.id))}>All</Button>
        <Button size="sm" variant="ghost" disabled={!chosen.length} onClick={() => choose([])}>None</Button>
      </div>
      <ul ref={list} className={css.which}>
        {listed.map((seq) => (
          <li key={seq.id}>
            <label>{row(seq, <input type="checkbox" checked={chosen.includes(seq.id)} onChange={() => toggle(seq.id)} />)}</label>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// What speaks against it

const named = (names: string[]): string => (names.length === 1 ? `"${names[0]!}"` : plural(names.length, 'video'));
const nameOf = ({ seq }: OutFile): string => seq.name;

/** Versions that were just made here have not been seen by anyone yet. */
function Versions({ form: { versions }, onClose }: { form: Form; onClose: () => void }) {
  const projectId = useProject((p) => p.id);
  if (!versions.length) return null;
  const open = () => {
    run('activate_sequence', { sequenceId: versions[0]!.id });
    go(projectPath(projectId, 'edit'));
    onClose();
  };
  const [them, sit] = versions.length > 1 ? ['them', 'they go'] : ['it', 'it goes'];
  return (
    <Notice quiet action={<Button size="sm" onClick={open}>Open {versions.length > 1 ? 'the first' : 'it'}</Button>}>
      Made {named(versions.map((v) => v.name))}. Look at {them} before {sit} out: text and people sit differently in another shape.
    </Notice>
  );
}

/** Videos that do not have what was changed in another version last. They would go out with the old price in them. */
function Late({ form: { chosen } }: { form: Form }) {
  const project = useProject((p) => p);
  const groups = useMemo(() => {
    const by = new Map<Sequence, Sequence[]>();
    for (const id of chosen) {
      const seq = project.sequences[id];
      const from = seq && ahead(project, seq);
      if (from) by.set(from, [...(by.get(from) ?? []), seq]);
    }
    return [...by];
  }, [project, chosen]);
  return groups.map(([from, seqs]) => (
    <Notice key={from.id} action={<Button size="sm" onClick={() => openVersions(from.id)}>Update {seqs.length > 1 ? 'them' : 'it'}</Button>}>
      {named(seqs.map((s) => s.name))} {seqs.length > 1 ? 'do' : 'does'} not have the last changes of "{from.name}" yet.
    </Notice>
  ));
}

/** Where the videos do not suit the platform. */
function Misfits({ form: { files: all, preset, settings, change, reshape }, limits }: { form: Form; limits: Limits }) {
  const files = all.filter((f) => !f.stop);
  const groups = new Map<string, OutFile[]>();
  for (const file of files) {
    const shape = shapeFor(file.seq, limits);
    if (shape) groups.set(shape, [...(groups.get(shape) ?? []), file]);
  }
  const seconds = ({ plan: { request: { frames, fps: [num, den] } } }: OutFile) => (frames * den) / num;
  const long = files.filter((f) => limits.seconds !== null && seconds(f) > limits.seconds + 0.05);
  const heavy = files.filter((f) => limits.megabytes !== null && (f.expected?.bytes ?? 0) > limits.megabytes * 1e6);
  return (
    <>
      {[...groups].map(([shape, group]) => (
        <Notice key={shape} action={<Button size="sm" onClick={() => reshape(group.map((f) => f.seq), shape)}>Make {group.length > 1 ? `${group.length} versions` : 'a version'} in {shape}</Button>}>
          {named(group.map(nameOf))} {group.length > 1 ? 'have' : 'has'} the shape {printShapes([...new Set(group.map((f) => aspectOf(f.seq.width, f.seq.height)))])}, and {preset.name} wants {printShapes(limits.shapes!)}. It would add bars or cut the edges off.
        </Notice>
      ))}
      {long.length > 0 && <Notice>{named(long.map(nameOf))} {long.length > 1 ? 'run up to' : 'runs'} {clock(Math.max(...long.map(seconds)))}. {preset.name} takes up to {clock(limits.seconds!)}.</Notice>}
      {heavy.length > 0 && (
        <Notice action={settings.quality === 'high' && <Button size="sm" onClick={() => change({ quality: 'standard' })}>Use standard quality</Button>}>
          {named(heavy.map(nameOf))} will probably be larger than the {limits.megabytes} MB that {preset.name} takes, at about {bytes(Math.max(...heavy.map((f) => f.expected!.bytes)))}.
        </Notice>
      )}
    </>
  );
}

/** How it is opened over there. */
const WAY_IN: Record<TimelineFormat, string> = {
  xmeml: 'In Premiere Pro: File, Import. In DaVinci Resolve: File, Import, Timeline. Final Cut Pro cannot read it: choose its own format above.',
  fcpxml: 'In Final Cut Pro: File, Import, XML. In DaVinci Resolve: File, Import, Timeline.',
  otio: 'In DaVinci Resolve: File, Import, Timeline. Elsewhere look for OpenTimelineIO or OTIO among the files that can be imported.',
  edl: 'In Premiere Pro: File, Import. In DaVinci Resolve: File, Import, Timeline.',
};

/** Another editor does not know everything this one can do. */
function Lost({ form: { format, files } }: { form: Form }) {
  const project = useProject((p) => p);
  const going = files.filter((f) => !f.stop).map((f) => f.seq);
  const ids = going.map((seq) => seq.id).join();
  const lost = useMemo(() => [...new Set(ids.split(',').filter(Boolean).flatMap((id) => lostIn(project, id, format)))], [project, ids, format]);
  const rates = [...new Set(going.map((seq) => seq.fps))].join(' or ');
  return (
    <>
      <Notice quiet>{WAY_IN[format.timeline!]}{format.timeline === 'edl' && rates && ` The list does not say how many frames a second it counts: where you are asked, choose ${rates}.`}</Notice>
      {lost.length > 0 && <Notice>These do not come along, because the format cannot hold them. Export a finished video as well, to compare.{lost.map((what) => <span key={what} className={css.entry}>{what}</span>)}</Notice>}
    </>
  );
}

const Stops = ({ files }: { files: OutFile[] }) => files.filter((f) => f.stop).map((f) => <Notice key={f.seq.id}><b>{f.seq.name}</b> cannot be exported like this. {f.stop}</Notice>);
const CHECK = 'export-check';

/** Beside the button that exports, because the list itself may lie below the edge of the window. */
export function ToLookAt({ files, runsOn }: { files: OutFile[]; runsOn: string | undefined }) {
  const reviews = useReviews(files.map((f) => f.seq.id), runsOn);
  const found = files.flatMap((f) => reviews.get(f.seq.id)?.open ?? []).filter((f) => f.severity !== 'tip').length;
  if (!found) return null;
  return <Button variant="ghost" icon={<TriangleAlert size={14} className={css.warn} />} onClick={() => document.getElementById(CHECK)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{plural(found, 'thing')} to look at first</Button>;
}

function Check({ files, preset: { name, runsOn }, onClose }: { files: OutFile[]; preset: Preset; onClose: () => void }) {
  if (!files.length) return null;
  const [only] = files.length === 1 ? files : [];
  return (
    <section id={CHECK}>
      <div className={css.title}>
        <h4>Before it goes out</h4>
        {runsOn && <small>checked for {name}</small>}
        {only && <ReviewSummary sequenceId={only.seq.id} runsOn={runsOn} />}
      </div>
      {only ? <ReviewList sequenceId={only.seq.id} runsOn={runsOn} onJump={onClose} /> : <Several files={files} runsOn={runsOn} onClose={onClose} />}
    </section>
  );
}

const RANK = ['blocker', 'problem', 'tip'];

/** What needs a look comes first, and the first of it is open. A video keeps the place that it had when it came in, so that nothing jumps while somebody works through the list. */
function Several({ files, runsOn, onClose }: { files: OutFile[]; runsOn: string | undefined; onClose: () => void }) {
  const reviews = useReviews(files.map((f) => f.seq.id), runsOn);
  const [places] = useState(() => new Map<string, number>());
  for (const { seq, stop } of files) if (!places.has(seq.id)) places.set(seq.id, stop ? 0 : (reviews.get(seq.id)?.open ?? []).reduce((worst, f) => Math.min(worst, RANK.indexOf(f.severity)), RANK.length));
  const sorted = files.toSorted((a, b) => places.get(a.seq.id)! - places.get(b.seq.id)!);
  return sorted.map((f, i) => <Checked key={f.seq.id} file={f} runsOn={runsOn} first={!i && places.get(f.seq.id)! < 2} onClose={onClose} />);
}

function Checked({ file: { seq, stop }, runsOn, first, onClose }: { file: OutFile; runsOn: string | undefined; first: boolean; onClose: () => void }) {
  const [open, setOpen] = useState(!!stop || first);
  return (
    <div className={css.checked}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <b title={seq.name}>{seq.name}</b>
        <ReviewSummary sequenceId={seq.id} runsOn={runsOn} />
        <ChevronDown size={13} />
      </button>
      {open && <ReviewList sequenceId={seq.id} runsOn={runsOn} onJump={onClose} />}
    </div>
  );
}
