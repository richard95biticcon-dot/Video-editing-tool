/** How the files are made and what they are called. Only shows what means something for the chosen format. */
import { ASPECTS, aspectOf, exactFps, type RemovedExports, type Sequence } from '@cutroom/core';
import { Plus, Proportions } from 'lucide-react';
import { useRef } from 'react';
import { LEVELS } from '../lib/loudness';
import { withKeys } from '../lib/shortcuts';
import { useApp } from '../state/app';
import { Button, IconButton, Input, Menu, Row, Segmented, Select, Toggle, type SelectOption } from '../ui';
import { Cover } from './Cover';
import { openDeleting } from './deleting';
import css from './export.module.css';
import type { Form, OutFile } from './form';
import { useExportPage } from './queue';
import { AD_PARTS, FORMATS, FRAME_RATES, NAME_PARTS, SIDES, fits, formatOf, hasCaptions, jointOf, sizeOf, takesFile, unavailable, type ExportSettings, type FormatId } from './settings';

const QUALITY: Record<ExportSettings['quality'], string> = { draft: 'Draft', standard: 'Standard', high: 'High' };
const PRORES: Record<ExportSettings['quality'], string> = { draft: 'LT', standard: '422', high: '422 HQ' };

/** It does not take the place of the switch that platforms show when something is posted. */
const AI_NOTE = 'Platforms look for it, and some then show their AI label.';

export function Options({ form }: { form: Form }) {
  const { settings, format, files, change } = form;
  const ffmpeg = useApp((s) => s.settings?.ffmpeg);
  const { part } = format;
  const picture = part === 'video' || part === 'still';
  const same = FORMATS.filter((f) => f.part === part);
  const pick = (id: string) => {
    const next = formatOf(id as FormatId);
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
        {picture && (
          <Row label="Size">
            <Select label="Size" value={String(settings.side)} onChange={(v) => change({ side: v === 'null' ? null : Number(v) })} options={sides(files)} />
            <Shape form={form} />
          </Row>
        )}
        {part === 'sound' && <Row label="Loudness"><Select label="Loudness" value={files.length && files.every((f) => f.seq.loudness === settings.loudness) ? 'null' : String(settings.loudness)} onChange={(v) => change({ loudness: v === 'null' ? null : Number(v) })} options={levels(files)} /></Row>}
        {format.id === 'mp3' && settings.sound !== 'apart' && <Row label="Podcast"><Toggle label="An episode" about="Podcast apps read the title, the show and the cover from the file." checked={settings.episode} onChange={(episode) => change({ episode })} /></Row>}
        {part === 'video' && <Row label="Frame rate">{format.id === 'gif' ? <Every form={form} /> : <Select label="Frame rate" value={String(settings.fps)} onChange={(v) => change({ fps: v === 'null' ? null : Number(v) })} options={rates(files)} />}</Row>}
      </div>
      <div>
        {(part === 'video' || part === 'sound') && (
          <Row label="Quality">
            {settings.clear && format.id === 'prores' ? <span className={css.fixed} title="The only kind of ProRes that can be see-through">ProRes 4444</span> : (
              <Segmented label="Quality" value={settings.quality} onChange={(quality) => change({ quality })} options={(['draft', 'standard', 'high'] as const).map((value) => ({ value, label: format.id === 'prores' ? PRORES[value] : QUALITY[value], title: format.id === 'prores' ? `ProRes ${PRORES[value]}` : QUALITY[value] }))} />
            )}
          </Row>
        )}
        {part === 'sound' && (
          <Row label="Files">
            <Segmented label="Files" value={settings.sound === 'apart' ? 'apart' : 'all'} onChange={(sound) => change({ sound })} options={[
              { value: 'all', label: 'One', title: 'Everything together, as in the video' },
              { value: 'apart', label: 'Voice, music, effects', title: 'A file of each. They start together, are equally long and add up to the mix' },
            ]} />
          </Row>
        )}
        {picture && <Captions form={form} />}
        {part !== 'still' && part !== 'edit' && <Range form={form} />}
        {part === 'video' && format.id !== 'gif' && files.length > 0 && <Cover form={form} />}
        {format.clear && picture && <Row label="Background"><Toggle label="See-through" about={settings.clear ? 'Only what lies on the timeline is in the file.' : 'Filled with the colour of the sequence.'} checked={settings.clear} onChange={(clear) => change({ clear })} /></Row>}
        {files.some((f) => f.ai) && <Row label="AI note"><Toggle label="Written into the file" about={settings.aiNote ? AI_NOTE : 'The file does not say that AI was used.'} checked={settings.aiNote} onChange={(aiNote) => change({ aiNote })} /></Row>}
      </div>
      <Name form={form} />
    </section>
  );
}

const shortSide = ({ width, height }: Sequence): number => Math.min(width, height);

const printLufs = (lufs: number): string => `${lufs} LUFS`.replace('-', '−');

function levels(files: OutFile[]): SelectOption[] {
  const own = [...new Set(files.map((f) => f.seq.loudness))];
  return [
    { value: 'null', label: own.length === 1 ? printLufs(own[0]!) : 'As edited', ...(own.length === 1 ? { about: 'As edited' } : {}) },
    ...LEVELS.filter(({ lufs }) => !(own.length === 1 && own[0] === lufs)).map(({ lufs, where }) => ({ value: String(lufs), label: printLufs(lufs), about: `For ${where}` })),
  ];
}

/** With several shapes at once only the shorter side can be named. */
function sides(files: OutFile[]): SelectOption[] {
  const seqs = files.map((f) => f.seq);
  const print = (side: number | null): string => {
    const sizes = [...new Set(seqs.map((s) => Object.values(sizeOf(s, side)).join(' × ')))];
    return sizes.length === 1 ? sizes[0]! : side === null ? 'As edited' : `${side} on the shorter side`;
  };
  const own = new Set(seqs.map(shortSide));
  return [
    { value: 'null', label: print(null), ...(own.size ? { about: 'As edited' } : {}) },
    ...SIDES.filter((side) => !(own.size === 1 && own.has(side)) && seqs.every((s) => fits(s, side))).map((side) => ({
      value: String(side), label: print(side), about: seqs.every((s) => side > shortSide(s)) ? 'Larger than the edit, which adds no detail' : 'Smaller file',
    })),
  ];
}

/** A size keeps the shape. For another shape text and people have to be moved, so it becomes a version of its own. */
function Shape({ form: { files, reshape } }: { form: Form }) {
  const seqs = files.map((f) => f.seq);
  const own = new Set(seqs.map((s) => aspectOf(s.width, s.height)));
  return (
    <Menu align="end" trigger={<IconButton label="Make a version in another shape" icon={<Proportions size={14} />} variant="secondary" disabled={!seqs.length} />} entries={[
      { heading: 'Make a version in another shape' },
      ...Object.entries(ASPECTS).filter(([shape]) => !(own.size === 1 && own.has(shape))).map(([shape, { label }]) => ({ label: `${shape} ${label.toLowerCase()}`, run: () => reshape(seqs, shape) })),
    ]} />
  );
}

const printRate = (fps: number): string => String(Math.round(fps * 1000) / 1000);

function rates(files: OutFile[]): SelectOption[] {
  const own = [...new Set(files.map((f) => f.seq.fps))];
  return [
    { value: 'null', label: own.length === 1 ? printRate(own[0]!) : 'As edited', ...(own.length === 1 ? { about: 'As edited' } : {}) },
    ...FRAME_RATES.filter((fps) => !(own.length === 1 && own[0] === fps)).map((fps) => ({ value: String(fps), label: printRate(fps), ...(own.every((o) => fps > o) ? { about: 'More than the edit has: frames are shown twice' } : {}) })),
  ];
}

const EVERY = ['Every frame', 'Every 2nd frame', 'Every 3rd frame', 'Every 4th frame'];
/** Viewers play faster GIFs at the wrong speed. */
const FASTEST_GIF = 50;

/** GIFs have to stay small, and leaving out frames is the way to do it. */
function Every({ form: { settings, files, change } }: { form: Form }) {
  const own = [...new Set(files.map((f) => exactFps(f.seq.fps)))];
  const options = [1, 2, 3, 4].filter((n) => Math.max(0, ...own) / n <= FASTEST_GIF);
  return <Select label="Frame rate" value={String(settings.every)} onChange={(v) => change({ every: Number(v) })} options={options.map((n) => ({ value: String(n), label: own.length === 1 ? `${printRate(own[0]! / n)} a second` : EVERY[n - 1]!, ...(own.length === 1 ? { about: EVERY[n - 1]! } : {}) }))} />;
}

/** What is said can go beside a video as a file, also when nothing of it is in the picture. */
function Captions({ form: { settings: { captions }, format, files, change } }: { form: Form }) {
  const drawn = !files.length || files.some((f) => hasCaptions(f.seq));
  const beside = takesFile(format) && (!files.length || files.some((f) => f.said));
  if (!drawn && !beside) return <Row label="Captions"><span className={css.fixed}>There are none{files.length > 1 ? ' in these' : ' in this video'}</span></Row>;
  const options = [
    ...(drawn ? [{ value: 'picture' as const, label: 'In the picture', title: 'Drawn into the picture, always visible (burned in)' }] : []),
    ...(beside ? [{ value: 'file' as const, label: 'As a file', title: 'What is said, in whole lines, as an .srt file beside the video. Viewers switch it on and off' }] : []),
    ...(drawn && beside ? [{ value: 'both' as const, label: 'Both', title: 'In the picture, and in whole lines as an .srt file beside it' }] : []),
    { value: 'none' as const, label: 'None', title: drawn ? 'Leave them out' : 'There are none in the picture' },
  ];
  const wanted = options.some((o) => o.value === captions);
  return <Row label="Captions"><Segmented label="Captions" value={wanted ? captions : drawn ? 'picture' : captions === 'both' ? 'file' : 'none'} onChange={(next) => change({ captions: next })} options={options} /></Row>;
}

function Range({ form: { settings, files, change } }: { form: Form }) {
  const marked = files.some(({ seq }) => seq.inPoint !== null || seq.outPoint !== null);
  return (
    <Row label="Stretch">
      <Segmented label="Stretch" value={marked ? settings.range : 'all'} onChange={(range) => change({ range })} options={[
        { value: 'all', label: 'Everything', title: 'From the first frame to the last' },
        { value: 'marked', label: 'In to out', disabled: !marked, title: marked ? 'Only what lies between the in and out marks' : `Mark the start and end on the timeline first${withKeys('edit.mark-in', 'edit.mark-out')}` },
      ]} />
    </Row>
  );
}

/** Says what else would only be seen on the finished files. A second round is a new version, or takes the place of the first. */
function Taken({ form: { files, taken, rename } }: { form: Form }) {
  if (!taken) return null;
  const { count, older, next } = taken;
  const one = files.length === 1;
  const there = one ? 'There is a file with this name already' : count === files.length ? 'There are files with these names already' : `${count} of these names ${count === 1 ? 'is' : 'are'} there already`;
  // Back to where the question came from, unless something has to be said about files that stayed.
  const back = ({ left }: Pick<RemovedExports, 'left'>) => void (left.length || useExportPage.setState({ page: 'new' }));
  const remove = () => openDeleting({ jobIds: older, answer: (removed) => (removed ? void removed.then(back, () => {}) : back({ left: [] })) });
  return (
    <div className={css.taken}>
      <p>{there}, so the new {count === 1 ? 'one gets' : 'ones get'} a number at the end.</p>
      {next && <Button size="sm" onClick={() => rename(next.pattern)}>Call {one ? 'it' : 'all'} {next.version}</Button>}
      {older.length > 0 && <Button size="sm" onClick={remove}>Delete the older {older.length === 1 ? 'one' : 'ones'}…</Button>}
    </div>
  );
}

function Name({ form }: { form: Form }) {
  const { files, format, name, rename } = form;
  const input = useRef<HTMLInputElement>(null);
  const single = files[0] && files.every((f) => f.seq === files[0]!.seq) ? files[0].seq.name : null;
  const value = name ?? single ?? '{sequence}';
  const set = (text: string) => rename(text === (single ?? '{sequence}') ? null : text);
  const insert = (part: string) => {
    // Added to the name of a sequence, the part should go for every sequence.
    const text = name ?? '{sequence}';
    const [start, end] = name === null ? [text.length, text.length] : [input.current?.selectionStart ?? text.length, input.current?.selectionEnd ?? text.length];
    const before = text.slice(0, start);
    set(`${before}${/[^\s_-]$/.test(before) ? jointOf(text) : ''}{${part}}${text.slice(end)}`);
  };
  const names = files.map((f) => `${f.name}.${format.ext}`);
  return (
    <div className={css.name}>
      <Row label="File name" {...(name === null ? {} : { changed: true, onReset: () => rename(null) })}>
        <Input ref={input} aria-label="File name" value={value} onChange={(e) => set(e.target.value)} />
        <Menu align="end" trigger={<Button icon={<Plus size={13} />}>Insert</Button>} entries={Object.entries({ ...NAME_PARTS, ...(files.some((f) => f.seq.variant) ? AD_PARTS : {}) }).map(([part, label]) => ({ label, run: () => insert(part) }))} />
      </Row>
      {names.length > 0 && (names.length > 1 || value !== files[0]!.name) && <ul aria-label="What the files are called">{names.map((n) => <li key={n} title={n}>{n}</li>)}</ul>}
      <Taken form={form} />
    </div>
  );
}
