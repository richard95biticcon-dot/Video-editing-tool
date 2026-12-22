/** Everything about the next export: which sequences, how, under what name, and what the check says about them. */
import { ASPECTS, aspectOf, exactFps, sequenceDuration, type Project, type Sequence } from '@cutroom/core';
import { ChevronDown, Info, Plus, TriangleAlert } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Thumb } from '../kit';
import { bytes, clock, cx, plural } from '../lib/format';
import { ReviewList, ReviewSummary } from '../review';
import { go as goTo, projectPath } from '../lib/router';
import { useApp } from '../state/app';
import { run, runTogether, useProject } from '../state/project';
import { currentSeconds } from '../state/transport';
import { Button, Input, Menu, NumberField, Row, Segmented, Select, Toggle, type SelectOption } from '../ui';
import css from './export.module.css';
import { useChoice, wholeSequences, type Form, type OutFile } from './form';
import { printLimits, shapeFor, type Limits } from './presets';
import { lostIn } from './run';
import { FORMATS, FRAME_RATES, NAME_PARTS, SIDES, fits, hasCaptions, sizeOf, unavailable, type ExportSettings, type FormatId } from './settings';

export function NewExport({ form, onClose }: { form: Form; onClose: () => void }) {
  const { preset, format, files } = form;
  return (
    <>
      <div className={css.head}>
        <h3>{preset.name}</h3>
        <p>{preset.about}{preset.limits && ` Made for ${printLimits(preset.limits)}.`}</p>
      </div>
      <Which form={form} />
      <Settings form={form} />
      {preset.limits && <Misfits form={form} limits={preset.limits} onClose={onClose} />}
      {format.part === 'edit' ? <Lost files={files} /> : format.part === 'video' ? <Check files={files} onClose={onClose} /> : <Stops files={files} />}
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

const facts = (seq: Sequence): string => `${seq.width} × ${seq.height}, ${clock(sequenceDuration(seq) / exactFps(seq.fps))}`;

function Which({ form: { chosen, choose } }: { form: Form }) {
  const project = useProject((p) => p);
  const listed = useMemo(() => {
    const whole = wholeSequences(project);
    // Someone may have asked for a nested one by opening it.
    return [...chosen.flatMap((id) => (whole.some((s) => s.id === id) ? [] : (project.sequences[id] ?? []))), ...whole];
  }, [project, chosen]);
  const row = (seq: Sequence, box: ReactNode) => {
    const opening = openingOf(project, seq);
    return (
      <>
        {box}
        <Thumb asset={opening?.asset} {...(opening?.asset?.kind === 'video' ? { at: opening.at } : {})} scrub={false} badge={false} className={css.thumb} />
        <span><b title={seq.name}>{seq.name}</b><small>{facts(seq)}</small></span>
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
      <ul className={css.which}>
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
// How

const QUALITY: Record<ExportSettings['quality'], string> = { draft: 'Draft', standard: 'Standard', high: 'High' };
const PRORES: Record<ExportSettings['quality'], string> = { draft: 'LT', standard: '422', high: '422 HQ' };

function Settings({ form }: { form: Form }) {
  const { settings, format, files, change } = form;
  const ffmpeg = useApp((s) => s.settings?.ffmpeg);
  const { part } = format;
  const picture = part === 'video' || part === 'still';
  const same = FORMATS.filter((f) => f.part === part);
  const pick = (id: string) => {
    const next = FORMATS.find((f) => f.id === (id as FormatId))!;
    change({ format: next.id, ...(next.clear ? {} : { clear: false }), ...(next.id === 'gif' && settings.side === null ? { side: 480, every: 2 } : {}) });
  };
  return (
    <section className={css.settings}>
      <div>
        {same.length > 1 && (
          <Row label="Format">
            <Select label="Format" value={format.id} onChange={pick} options={same.map((f) => ({ value: f.id, label: f.name, about: unavailable(f, ffmpeg) ?? f.about, disabled: !!unavailable(f, ffmpeg) }))} />
          </Row>
        )}
        {picture && <Row label="Size"><Select label="Size" value={String(settings.side)} onChange={(v) => change({ side: v === 'null' ? null : Number(v) })} options={sides(files)} /></Row>}
        {part === 'video' && <Row label="Frame rate">{format.id === 'gif' ? <Every form={form} /> : <Select label="Frame rate" value={String(settings.fps)} onChange={(v) => change({ fps: v === 'null' ? null : Number(v) })} options={rates(files)} />}</Row>}
        {part === 'still' && (
          <Row label="Moment" title="Seconds on the timeline">
            <NumberField label="Moment" unit="s" min={0} step={0.1} digits={2} value={settings.at} onChange={(at) => change({ at })} />
            <Button size="sm" onClick={() => change({ at: currentSeconds() })}>Playhead</Button>
          </Row>
        )}
      </div>
      <div>
        {(part === 'video' || part === 'sound') && (
          <Row label="Quality">
            {settings.clear && format.id === 'prores' ? <span className={css.fixed} title="The only kind of ProRes that can be see-through">ProRes 4444</span> : (
              <Segmented label="Quality" value={settings.quality} onChange={(quality) => change({ quality })} options={(['draft', 'standard', 'high'] as const).map((value) => ({ value, label: format.id === 'prores' ? PRORES[value] : QUALITY[value], title: format.id === 'prores' ? `ProRes ${PRORES[value]}` : QUALITY[value] }))} />
            )}
          </Row>
        )}
        {picture && <Captions form={form} />}
        {part !== 'still' && part !== 'edit' && <Range form={form} />}
        {format.clear && picture && <Row label="Background"><Toggle label="See-through" about={settings.clear ? 'Only what lies on the timeline is in the file.' : 'Filled with the colour of the sequence.'} checked={settings.clear} onChange={(clear) => change({ clear })} /></Row>}
      </div>
      <Name form={form} />
    </section>
  );
}

const shortSide = ({ width, height }: Sequence): number => Math.min(width, height);

/** With several shapes at once only the shorter side can be named. */
function sides(files: OutFile[]): SelectOption[] {
  const seqs = files.map((f) => f.seq);
  const print = (side: number | null): string => {
    const sizes = [...new Set(seqs.map((s) => Object.values(sizeOf(s, side)).join(' × ')))];
    return sizes.length === 1 ? sizes[0]! : side === null ? 'As edited' : `${side} on the shorter side`;
  };
  const own = new Set(seqs.map(shortSide));
  return [
    { value: 'null', label: print(null), about: 'As edited' },
    ...SIDES.filter((side) => !(own.size === 1 && own.has(side)) && seqs.every((s) => fits(s, side))).map((side) => ({
      value: String(side), label: print(side), about: seqs.every((s) => side > shortSide(s)) ? 'Larger than the edit, which adds no detail' : 'Smaller file',
    })),
  ];
}

const printRate = (fps: number): string => String(Math.round(fps * 1000) / 1000);

function rates(files: OutFile[]): SelectOption[] {
  const own = [...new Set(files.map((f) => f.seq.fps))];
  return [
    { value: 'null', label: own.length === 1 ? printRate(own[0]!) : 'As edited', about: 'As edited' },
    ...FRAME_RATES.filter((fps) => !(own.length === 1 && own[0] === fps)).map((fps) => ({ value: String(fps), label: printRate(fps), ...(own.every((o) => fps > o) ? { about: 'More than the edit has: frames are shown twice' } : {}) })),
  ];
}

/** GIFs have to stay small, and leaving out frames is the way to do it. */
function Every({ form: { settings, files, change } }: { form: Form }) {
  const own = [...new Set(files.map((f) => exactFps(f.seq.fps)))];
  const highest = Math.max(0, ...own);
  // Viewers play GIFs above 50 frames a second at the wrong speed.
  const options = [1, 2, 3, 4].filter((n) => highest / n <= 50);
  const names = ['Every frame', 'Every 2nd frame', 'Every 3rd frame', 'Every 4th frame'];
  return <Select label="Frame rate" value={String(settings.every)} onChange={(v) => change({ every: Number(v) })} options={options.map((n) => ({ value: String(n), label: own.length === 1 ? `${printRate(own[0]! / n)} a second` : names[n - 1]!, ...(own.length === 1 ? { about: names[n - 1]! } : {}) }))} />;
}

function Captions({ form: { settings, format, files, change } }: { form: Form }) {
  const some = files.some((f) => hasCaptions(f.seq));
  if (files.length && !some) return <Row label="Captions"><span className={css.fixed}>There are none{files.length > 1 ? ' in these' : ' in this video'}</span></Row>;
  const beside = format.part === 'video' && format.id !== 'gif';
  const options = [
    { value: 'picture' as const, label: 'In the picture', title: 'Drawn into the picture, always visible (burned in)' },
    ...(beside ? [
      { value: 'file' as const, label: 'As a file', title: 'As an .srt file beside the video, not in the picture' },
      { value: 'both' as const, label: 'Both', title: 'In the picture, and as an .srt file beside it' },
    ] : []),
    { value: 'none' as const, label: 'None', title: 'Leave them out' },
  ];
  const value = options.some((o) => o.value === settings.captions) ? settings.captions : 'picture';
  return <Row label="Captions"><Segmented label="Captions" value={value} onChange={(captions) => change({ captions })} options={options} /></Row>;
}

function Range({ form: { settings, files, change } }: { form: Form }) {
  const marked = files.some(({ seq }) => seq.inPoint !== null || seq.outPoint !== null);
  return (
    <Row label="Stretch">
      <Segmented label="Stretch" value={marked ? settings.range : 'all'} onChange={(range) => change({ range })} options={[
        { value: 'all', label: 'Everything', title: 'From the first frame to the last' },
        { value: 'marked', label: 'In to out', disabled: !marked, title: marked ? 'Only what lies between the in and out marks' : 'Mark the start and end on the timeline first, with I and O' },
      ]} />
    </Row>
  );
}

function Name({ form: { files, format } }: { form: Form }) {
  const pattern = useChoice((s) => s.pattern);
  const input = useRef<HTMLInputElement>(null);
  const several = files.length > 1;
  const value = pattern ?? (several ? '{sequence}' : (files[0]?.seq.name ?? ''));
  const set = (text: string) => useChoice.setState({ pattern: text.trim() && text !== files[0]?.seq.name ? text : null });
  const insert = (part: string) => {
    const at = input.current?.selectionStart ?? value.length;
    set(`${value.slice(0, at)}{${part}}${value.slice(input.current?.selectionEnd ?? at)}`);
  };
  const names = files.map((f) => `${f.name}.${format.ext}`);
  return (
    <div className={css.name}>
      <Row label="File name" {...(pattern !== null ? { changed: true, onReset: () => useChoice.setState({ pattern: null }) } : {})}>
        <Input ref={input} aria-label="File name" value={value} onChange={(e) => set(e.target.value)} />
        <Menu align="end" trigger={<Button icon={<Plus size={13} />}>Insert</Button>} entries={Object.entries(NAME_PARTS).map(([part, label]) => ({ label, run: () => insert(part) }))} />
      </Row>
      {(several || value !== files[0]?.name) && names.length > 0 && <p title={names.join('\n')}>{names.slice(0, 2).join(', ')}{names.length > 2 && ` and ${names.length - 2} more`}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// What speaks against it

export function Notice({ children, action, quiet }: { children: ReactNode; action?: ReactNode; quiet?: boolean }) {
  return (
    <div className={cx(css.notice, quiet && css.quiet)}>
      {quiet ? <Info size={14} /> : <TriangleAlert size={14} />}
      <p>{children}</p>
      {action}
    </div>
  );
}

const named = (files: { name: string }[]): string => (files.length === 1 ? `"${files[0]!.name}"` : plural(files.length, 'video'));

/** "Launch film 9x16" in 4:5 is "Launch film 4x5". */
const renamed = (name: string, from: string, to: string): string => {
  const next = name.replace(from.replace(':', 'x'), to.replace(':', 'x')).replace(from, to);
  return next === name ? `${name} ${to}` : next;
};

/** Where the videos do not suit the platform. */
function Misfits({ form: { files, preset, settings, chosen, choose, change }, limits, onClose }: { form: Form; limits: Limits; onClose: () => void }) {
  const projectId = useProject((p) => p.id);
  const [made, setMade] = useState<{ id: string; name: string }[]>([]);
  const groups = new Map<string, OutFile[]>();
  for (const file of files) {
    const shape = shapeFor(file.seq, limits);
    if (shape) groups.set(shape, [...(groups.get(shape) ?? []), file]);
  }
  const makeVersions = (shape: string, from: OutFile[]) => {
    const swapped = new Map<string, { id: string; name: string }>();
    const done = runTogether(`Make ${plural(from.length, `${shape} version`)}`, (options) => {
      for (const { seq } of from) {
        const { output } = run('duplicate_sequence', { sequenceId: seq.id, name: renamed(seq.name, aspectOf(seq.width, seq.height), shape), aspect: shape as '9:16', activate: false }, options);
        swapped.set(seq.id, { id: output.sequenceId as string, name: output.name as string });
      }
    });
    if (!done) return;
    choose(chosen.map((id) => swapped.get(id)?.id ?? id));
    setMade([...swapped.values()]);
  };
  const seconds = (f: OutFile) => (f.plan.request.frames * f.plan.request.fps[1]) / f.plan.request.fps[0];
  const long = files.filter((f) => limits.seconds !== null && seconds(f) > limits.seconds + 0.05);
  const heavy = files.filter((f) => limits.megabytes !== null && (f.expected?.bytes ?? 0) > limits.megabytes * 1e6);
  const fresh = made.filter((m) => chosen.includes(m.id));
  return (
    <>
      {[...groups].map(([shape, group]) => (
        <Notice key={shape} action={<Button size="sm" onClick={() => makeVersions(shape, group)}>Make {group.length > 1 ? `${group.length} versions` : 'a version'} in {shape}</Button>}>
          {named(group)} {group.length > 1 ? 'have' : 'has'} the shape {[...new Set(group.map((f) => aspectOf(f.seq.width, f.seq.height)))].join(' or ')}, and {preset.name} wants {limits.shapes!.join(', ')}. It would add bars or cut the edges off.
        </Notice>
      ))}
      {fresh.length > 0 && (
        <Notice quiet action={<Button size="sm" onClick={() => { run('activate_sequence', { sequenceId: fresh[0]!.id }); goTo(projectPath(projectId, 'edit')); onClose(); }}>Open {fresh.length > 1 ? 'the first' : 'it'}</Button>}>
          Made {named(fresh)}. Look at {fresh.length > 1 ? 'them' : 'it'} before {fresh.length > 1 ? 'they go' : 'it goes'} out: text and people sit differently in another shape.
        </Notice>
      )}
      {long.length > 0 && <Notice>{named(long)} {long.length > 1 ? 'run' : 'runs'} up to {clock(Math.max(...long.map(seconds)))}. {preset.name} takes up to {clock(limits.seconds!)}.</Notice>}
      {heavy.length > 0 && (
        <Notice action={settings.quality === 'high' && <Button size="sm" onClick={() => change({ quality: 'standard' })}>Use standard quality</Button>}>
          {named(heavy)} will probably be larger than the {limits.megabytes} MB that {preset.name} takes, at about {bytes(Math.max(...heavy.map((f) => f.expected!.bytes)))}.
        </Notice>
      )}
    </>
  );
}

/** Another editor does not know everything this one can do. */
function Lost({ files }: { files: OutFile[] }) {
  const project = useProject((p) => p);
  const lost = useMemo(() => [...new Set(files.flatMap((f) => lostIn(project, f.seq.id)))], [project, files]);
  return (
    <>
      <Notice quiet>In Premiere Pro: File, Import. In DaVinci Resolve: File, Import, Timeline. Final Cut Pro cannot read it directly: open it in Resolve and export it from there for Final Cut.</Notice>
      {lost.length > 0 && <Notice>These stay behind, because the format cannot hold them: {lost.join(', ')}. Export a finished video as well, to compare.</Notice>}
      <Stops files={files} />
    </>
  );
}

function Stops({ files }: { files: OutFile[] }) {
  const stopped = files.filter((f) => f.stop);
  return stopped.map((f) => <Notice key={f.seq.id}><b>{f.seq.name}</b> cannot be exported like this. {f.stop}</Notice>);
}

function Check({ files, onClose }: { files: OutFile[]; onClose: () => void }) {
  if (!files.length) return null;
  return (
    <section>
      <div className={css.title}>
        <h4>Before it goes out</h4>
        {files.length === 1 && <ReviewSummary sequenceId={files[0]!.seq.id} />}
      </div>
      {files.length === 1 ? <ReviewList sequenceId={files[0]!.seq.id} onJump={onClose} /> : files.map((f) => <Checked key={f.seq.id} file={f} onClose={onClose} />)}
    </section>
  );
}

function Checked({ file: { seq, stop }, onClose }: { file: OutFile; onClose: () => void }) {
  const [open, setOpen] = useState(!!stop);
  return (
    <div className={css.checked}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <b title={seq.name}>{seq.name}</b>
        <ReviewSummary sequenceId={seq.id} />
        <ChevronDown size={13} />
      </button>
      {open && <ReviewList sequenceId={seq.id} onJump={onClose} />}
    </div>
  );
}
