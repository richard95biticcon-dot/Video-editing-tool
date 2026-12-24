/** The open sequence, for when nothing is selected: its frame and sound, its markers and versions, and jobs for all of it. */
import { ASPECTS, clipEnd, exactFps, placeName, placementsFor, platformsFor, runsAsAd, sequenceDuration, tempoOf, versionsOf, type CommandInput, type Marker, type Sequence } from '@cutroom/core';
import { PLATFORMS } from '@cutroom/core/marketing';
import { Clapperboard, Copy, Flag, Grid2x2Check, MoreHorizontal, Trash2, X } from 'lucide-react';
import { useMemo } from 'react';
import { openCompare } from '../../compare/store';
import { copyChaptersOf, postsOf } from '../../export/posts';
import { clock, list, plural } from '../../lib/format';
import { levelOptions } from '../../lib/loudness';
import { inOrder, shortNames } from '../../lib/names';
import { withKeys } from '../../lib/shortcuts';
import { openPosting } from '../../posting/store';
import { appName } from '../../review/context';
import { getSequence, liveEdit, run, setFocus, useProject, useSequence } from '../../state/project';
import { seek } from '../../state/transport';
import { setView, useView } from '../../state/view';
import { Button, IconButton, Menu, type MenuEntry } from '../../ui';
import { addChapter, addMarker, cutMarked, deleteTimeline, markRange } from '../actions';
import { LiveCameras } from '../cameras/CamerasSection';
import { CoverSection } from '../cover/CoverSection';
import { lookAsSet } from '../preview/lookAt';
import { copyInShape, cutOffIn, cutOffWords, keepInShot, reshape, showWhole } from '../shape';
import { openTable } from '../table/TableDialog';
import { ahead, behind, countOf, updateLabel } from '../versions/update';
import { openVersions } from '../versions/VersionsDialog';
import { ChoiceRow, ColorRow, PairRow, SelectRow, SliderRow, plain } from './fields';
import { HeadBar, Name, type Finding } from './Head';
import css from './inspector.module.css';
import { SequenceJobs } from './Jobs';
import { LikeSection } from './Like';
import { MARKER_KINDS } from './marks';
import { NotesSection } from './Notes';
import { Part, Section, foldAll } from './section';
import { useWork } from './work';

const live = (key: string, input: CommandInput<'set_sequence'>): void => liveEdit(`sequence ${key}`, [{ name: 'set_sequence', input }]);
const settled = (): void => {};

export function SequencePanel() {
  const seq = useSequence((s) => s);
  return (
    <>
      <SequenceJobs />
      <LiveCameras />
      <LikeSection seq={seq} />
      <FrameSection seq={seq} />
      <PaceSection seq={seq} />
      <SoundSection seq={seq} />
      <CoverSection seq={seq} />
      <RangeSection seq={seq} />
      <NotesSection />
      <MarkerSection markers={seq.markers} fps={exactFps(seq.fps)} />
      <PostsSection seq={seq} />
      <VersionSection seq={seq} />
    </>
  );
}

export function SequenceHead(finding: Finding) {
  const seq = useSequence((s) => s);
  const only = useProject((p) => !Object.values(p.sequences).some((s) => s.id !== seq.id && !s.scene));
  const more = (): MenuEntry[] => [
    { label: 'Duplicate', icon: <Copy size={14} />, run: () => void run('duplicate_sequence', {}) },
    'line',
    { label: 'Open every section', run: () => foldAll(true) },
    { label: 'Fold every section', run: () => foldAll(false) },
    'line',
    { label: only ? 'Delete (this is the only sequence)' : 'Delete', icon: <Trash2 size={14} />, tone: 'danger', disabled: only, run: () => deleteTimeline(seq.id) },
  ];
  return (
    <HeadBar
      {...finding} picture={<Clapperboard size={16} />} title={<Name value={seq.name} label="Name of the sequence" onChange={(name) => run('set_sequence', { name })} />}
      meta={<span>{seq.width} × {seq.height}, {seq.fps} fps, {clock(sequenceDuration(seq) / exactFps(seq.fps))}</span>}
    >
      <Menu align="end" entries={more} trigger={<IconButton size="sm" label="More" icon={<MoreHorizontal size={14} />} />} />
    </HeadBar>
  );
}

// ---------------------------------------------------------------------------------------------------------------------

const RATES = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60] as const;
const RATE_USE: Partial<Record<number, string>> = { 24: 'Film look', 25: 'European television', 30: 'Usual for social video', 60: 'Sport and screen recordings' };
const SHAPE_USE: Record<string, string> = { '9:16': 'Upright, for reels, shorts and stories', '4:5': 'Tall, for feeds', '1:1': 'Square', '16:9': 'Wide, for YouTube and websites', '2:3': 'Tall, for Pinterest' };
const SHAPES = Object.keys(ASPECTS).map((value) => ({ value, label: value, ...(SHAPE_USE[value] ? { title: `${value}. ${SHAPE_USE[value]}` } : {}) }));

const USES = [{ value: 'post', label: 'A post' }, { value: 'ad', label: 'An ad' }];

const appOf = (id: string): string => appName(PLATFORMS.find((p) => p.id === id) ?? { name: id });

const shapeOf = ({ width, height }: Pick<Sequence, 'width' | 'height'>): string | null => Object.entries(ASPECTS).find(([, a]) => a.width * height === a.height * width)?.[0] ?? null;

/** Where a video runs. Somebody may have looked at another app before. */
function setPlace(where: Pick<CommandInput<'set_sequence'>, 'placement' | 'runsAs'>): void {
  if (run('set_sequence', where)) lookAsSet();
}

function FrameSection({ seq }: { seq: Sequence }) {
  const safeZones = useView((s) => s.safeZones);
  const ad = useProject((p) => runsAsAd(p, seq));
  const wanted = useProject((p) => platformsFor(p, seq).join());
  const places = useMemo(() => {
    const fitting = placementsFor(seq, wanted.split(','));
    return fitting.map((p) => ({ value: p.id, label: placeName(p), about: p.maxSeconds ? `Up to ${clock(p.maxSeconds)}` : undefined }));
  }, [seq.width, seq.height, wanted]);
  const range = { min: 16, max: 8192, step: 2, unit: 'px' };
  return (
    <Section id="seq.frame" title="Frame" words="sequence settings" open>
      <ChoiceRow label="Shape" words="aspect ratio vertical square landscape portrait" options={SHAPES} property={plain<string>(shapeOf(seq), reshape, settled)} />
      <PairRow label="Size" words="resolution width height pixels" items={[
        { property: plain<number>(seq.width, (width) => live('width', { width })), prefix: 'W', label: 'Width', ...range },
        { property: plain<number>(seq.height, (height) => live('height', { height })), prefix: 'H', label: 'Height', ...range },
      ]} />
      <SelectRow
        label="Frame rate" words="fps frames per second" title="Cuts move to the nearest frame of the new rate" options={RATES.map((fps) => ({ value: String(fps), label: `${fps} fps`, about: RATE_USE[fps] }))}
        property={plain<string>(String(seq.fps), (fps) => run('set_sequence', { fps: Number(fps) as NonNullable<CommandInput<'set_sequence'>['fps']> }), settled)}
      />
      <ColorRow label="Background" words="colour behind everything" neutral="#000000" property={plain<string>(seq.background, (background) => live('background', { background }))} />
      <SelectRow
        label="Safe zone" words="placement platform margins buttons" title="The place whose buttons and texts must not cover anything" options={[{ value: 'all', label: 'Every platform', about: 'The widest margins of all places it may run' }, ...places]}
        property={plain<string>(seq.placement ?? 'all', (id) => setPlace({ placement: id === 'all' ? null : id }), settled)}
      >
        <IconButton size="sm" label={safeZones ? 'Hide the safe zone in the picture' : 'Show the safe zone in the picture'} icon={<Grid2x2Check size={14} />} on={safeZones} onClick={() => {
          lookAsSet();
          setView({ safeZones: !safeZones });
        }} />
      </SelectRow>
      {!!seq.clearOf?.length && (
        <Part words="safe zone platform margins buttons">
          <p className={css.note}>It keeps clear of the buttons of {list(seq.clearOf.map(appOf))} as well, because it was checked for that.</p>
          <div className={css.actions}><Button size="sm" title="What stands somewhere stays there" onClick={() => void run('set_sequence', { clearOf: [] })}>Only the usual apps</Button></div>
        </Part>
      )}
      <ChoiceRow label="Runs as" words="ad post organic boosted safe zone" title="Apps cover more of an ad: a longer text and a button" options={USES} property={plain<string>(ad ? 'ad' : 'post', (use) => setPlace({ runsAs: use as 'ad' | 'post' }), settled)} />
      <Part words="shape size"><p className={css.note}>Everything keeps its place in the frame when the shape changes. Footage that fills the frame is cropped again.</p></Part>
      <CutOffPart seq={seq} />
    </Section>
  );
}

/** Upright films in a wide video and the like: how much of them is gone, and two ways out. */
function CutOffPart({ seq }: { seq: Sequence }) {
  const project = useProject((p) => p);
  const cut = useMemo(() => cutOffIn(project, seq), [project, seq]);
  const [busy, start] = useWork('jobs.follow');
  if (!cut) return null;
  return (
    <Part words="cut off cropped whole blur blurred background bars sides upright vertical follow people">
      <p className={css.note}>{cutOffWords(cut)}</p>
      <div className={css.actions}>
        <Button size="sm" title="A blurred copy of each shot fills the rest of the frame" onClick={() => showWhole()}>Show them whole</Button>
        <Button size="sm" title="Moves the picture with whoever is in it, and with what moves where no face is seen" busy={busy} onClick={() => start(keepInShot)}>Follow people</Button>
      </div>
    </Part>
  );
}

const PACES = [1, 1.1, 1.2, 1.3, 1.5];

/** The whole video faster or slower. Voices keep their pitch, music its speed. */
function PaceSection({ seq }: { seq: Sequence }) {
  const pace = tempoOf(seq);
  if (pace === null) return null;
  const length = clock(sequenceDuration(seq) / exactFps(seq.fps));
  const property = plain<number>(pace, (to) => liveEdit('pace', [{ name: 'set_pace', input: { to } }]));
  return (
    <Section id="seq.pace" title="Pace" words="speed faster slower tempo whole video" about="Everything together: shots, voices, titles, captions and cuts. Music keeps its own speed and ends with the video" summary={`${Math.round(pace * 100) / 100}×`} changed={Math.abs(pace - 1) > 1e-3} onReset={() => run('set_pace', { to: 1 })}>
      <ChoiceRow label="Pace" words="faster speed up talk" options={PACES.map((p) => ({ value: String(p), label: `${p}×` }))} property={plain<string>(PACES.map(String).find((p) => Math.abs(Number(p) - pace) < 1e-3) ?? null, (value) => run('set_pace', { to: Number(value) }), settled)} />
      <SliderRow label="Exactly" words="faster slower speed" title={`The video is ${length} long now`} neutral={1} min={0.7} max={1.6} limits={[0.4, 3]} step={0.01} digits={2} unit="×" property={property} />
    </Section>
  );
}

function SoundSection({ seq }: { seq: Sequence }) {
  const { loudness, masterVolume } = seq;
  return (
    <Section id="seq.sound" title="Sound" words="loudness master volume" summary={`${loudness} LUFS`} changed={loudness !== -14 || masterVolume !== 0} onReset={() => run('set_sequence', { loudness: -14, masterVolume: 0 })}>
      <ChoiceRow label="Made for" words="loudness target" options={levelOptions} property={plain<string>(levelOptions.find((l) => Number(l.value) === loudness)?.value ?? null, (value) => run('set_sequence', { loudness: Number(value) }), settled)} />
      <SliderRow label="Loudness" words="target lufs normalise" title="The finished file is brought to this loudness, in LUFS" neutral={-14} min={-24} max={-9} limits={[-30, -6]} step={0.5} digits={1} property={plain<number>(loudness, (value) => live('loudness', { loudness: value }))} />
      <SliderRow label="Volume" words="master level output" title="How loud everything plays together, before the loudness is matched" neutral={0} min={-40} max={12} limits={[-60, 12]} step={0.1} digits={1} unit="dB" property={plain<number>(masterVolume, (value) => live('master', { masterVolume: value }))} />
    </Section>
  );
}

function RangeSection({ seq }: { seq: Sequence }) {
  const fps = exactFps(seq.fps);
  const end = sequenceDuration(seq) / fps;
  const { inPoint, outPoint } = seq;
  const marked = inPoint !== null || outPoint !== null;
  const set = (key: 'in' | 'out') => (seconds: number) => liveEdit(`range ${key}`, [{ name: 'set_range', input: { [key]: seconds } }]);
  const from = inPoint === null ? 0 : inPoint / fps;
  const to = outPoint === null ? end : outPoint / fps;
  const range = { min: 0, max: Math.max(end, to), step: 1 / fps, digits: 2, unit: 's' };
  return (
    <Section id="seq.range" title="In and out" words="range mark work area" about="The part that plays in a loop, that is exported on its own, or that is cut out" summary={marked ? `${clock(from)} to ${clock(to)}` : undefined} changed={marked} onReset={() => markRange('clear')}>
      <PairRow label="Range" words="in out point" items={[{ property: plain<number>(from, set('in')), prefix: 'In', label: 'In point', ...range }, { property: plain<number>(to, set('out')), prefix: 'Out', label: 'Out point', ...range }]} />
      <Part words="mark in out clear cut remove delete extract">
        <div className={css.actions}>
          <Button size="sm" title={`Marks the start at the playhead${withKeys('edit.mark-in')}`} onClick={() => markRange('in')}>In here</Button>
          <Button size="sm" title={`Marks the end at the playhead${withKeys('edit.mark-out')}`} onClick={() => markRange('out')}>Out here</Button>
          {marked && <Button size="sm" title={`Takes this part out of every track and closes the gap${withKeys('edit.ripple-delete')}`} onClick={() => cutMarked()}>Cut it out</Button>}
          {marked && <Button size="sm" variant="ghost" onClick={() => markRange('clear')}>Clear</Button>}
        </div>
      </Part>
    </Section>
  );
}

function MarkerSection({ markers, fps }: { markers: Marker[]; fps: number }) {
  const sorted = useMemo(() => markers.filter((m) => !m.feedback).sort((a, b) => a.at - b.at), [markers]);
  return (
    <Section id="seq.markers" title="Markers" words="notes chapters to do" summary={sorted.length || undefined} aside={<IconButton size="sm" label="Add a marker at the playhead" shortcut="edit.marker" icon={<Flag size={13} />} onClick={addMarker} />}>
      <Part words={sorted.map((m) => m.name).join(' ')}>
        {!sorted.length && <p className={css.note}>Notes and chapters at a moment of the video. Drop them while it plays{withKeys('edit.marker')}. Chapters go into the file you export.</p>}
        <div className={css.list}>
          {sorted.map((m) => (
            <div key={m.id}>
              <button type="button" onClick={() => {
                seek(m.at);
                setFocus({ type: 'marker', id: m.id });
              }}>
                <i style={{ background: m.color }} />
                <span title={m.name}>{m.name || MARKER_KINDS[m.kind]}</span>
                <small>{clock(m.at / fps)}</small>
              </button>
              <IconButton size="sm" label={`Delete ${m.name ? `"${m.name}"` : 'this marker'}`} icon={<X size={12} />} onClick={() => run('remove_markers', { markerIds: [m.id] })} />
            </div>
          ))}
        </div>
        <div className={css.actions}>
          <Button size="sm" title="Sets a marker of the kind Chapter at the playhead and asks for its name" onClick={() => addChapter()}>Chapter here</Button>
          {sorted.some((m) => m.kind === 'chapter') && <Button size="sm" title="Copies their times and names, to paste into the text under the video" onClick={() => copyChaptersOf(getSequence())}>Copy chapters</Button>}
          {sorted.length > 1 && <Button size="sm" variant="ghost" onClick={() => run('remove_markers', {})}>Delete all</Button>}
        </div>
      </Part>
    </Section>
  );
}

/** What stands beside the video where it is posted. */
function PostsSection({ seq }: { seq: Sequence }) {
  const texts = postsOf(seq);
  return (
    <Section id="seq.posts" title="Texts for the post" words="caption description title hashtags primary text headline copy" summary={texts.length || undefined}>
      {texts.map(({ id, name, title, text }) => <Part key={id} words={name}><p className={css.told}><b>{name}</b><span title={text}>{title || text}</span></p></Part>)}
      <Part words="write change">
        <div className={css.actions}><Button size="sm" title="What stands beside this video when it is posted or runs as an ad, for every app" onClick={() => openPosting(seq.id)}>{texts.length ? 'Change them' : 'Write them'}</Button></div>
      </Part>
    </Section>
  );
}

function VersionSection({ seq }: { seq: Sequence }) {
  const project = useProject((p) => p);
  const versions = useMemo(() => versionsOf(project, seq).filter((v) => v.related), [project, seq]);
  const others = versions.map((v) => v.seq).sort((a, b) => inOrder(a.name, b.name));
  const [, ...names] = shortNames([seq, ...others].map((s) => s.name));
  const [newer, late] = useMemo(() => [ahead(project, seq), behind(project, seq)], [project, seq]);
  const shape = shapeOf(seq);
  const { angles, hooks, scripts } = project.ad;
  const { variant } = seq;
  const facts = variant ? [
    ['Angle', angles.find((a) => a.id === variant.angleId)?.title], ['Hook', hooks.find((h) => h.id === variant.hookId)?.verbal], ['Script', scripts.find((s) => s.id === variant.scriptId)?.title],
  ].filter((fact): fact is [string, string] => !!fact[1]) : [];
  return (
    <Section id="seq.versions" title="Versions" words="variant duplicate format hook angle" summary={others.length ? plural(others.length, 'other') : undefined}>
      {facts.map(([label, text]) => <Part key={label} words={`${label} ${text}`}><p className={css.told}><b>{label}</b><span title={text}>{text}</span></p></Part>)}
      {others.length > 0 && (
        <Part words={others.map((s) => s.name).join(' ')} className={css.list}>
          {others.map((s, i) => <div key={s.id}><button type="button" title={`Open "${s.name}"`} onClick={() => run('activate_sequence', { sequenceId: s.id })}><span>{names[i]}</span><small>{shapeOf(s) ?? `${s.width} × ${s.height}`}, {clock(Math.max(0, ...s.tracks.flatMap((t) => t.clips.map(clipEnd))) / exactFps(s.fps))}</small></button></div>)}
        </Part>
      )}
      {others.length > 0 && (
        <Part words="update versions body opening keep together">
          {newer ? <p className={css.note}>"{newer.name}" has changes that are not in here yet.</p> : late.length > 0 && <p className={css.note}>{countOf(late)} {late.length > 1 ? 'do' : 'does'} not have the last changes of this one yet.</p>}
          <div className={css.actions}>
            {newer && <Button size="sm" onClick={() => openVersions(newer.id)}>Bring this one up to date</Button>}
            <Button size="sm" title="Takes over what was changed in this one. Other openings keep their own opening." onClick={() => openVersions(seq.id)}>{updateLabel(versions.filter((v) => v.expected).map((v) => v.seq))}</Button>
          </div>
        </Part>
      )}
      <Part words="what changed compare difference before after earlier version take back">
        <div className={css.actions}><Button size="sm" title="Beside an earlier version of the project, or another timeline: what is new, gone, moved or looks different. Single changes can be taken back." onClick={() => openCompare()}>What changed</Button></div>
      </Part>
      <Part words="make a version in another shape duplicate aspect">
        <p className={css.note}>A copy in another shape:</p>
        <div className={css.actions}>{SHAPES.filter((s) => s.value !== shape).map((s) => <Button key={s.value} size="sm" title={s.title} onClick={() => copyInShape(s.value)}>{s.value}</Button>)}</div>
      </Part>
      <Part words="fill from a table csv spreadsheet rows products prices">
        <div className={css.actions}><Button size="sm" title="One version for every product, price or city in a spreadsheet" onClick={() => openTable(seq.id)}>Fill from a table</Button></div>
      </Part>
    </Section>
  );
}
