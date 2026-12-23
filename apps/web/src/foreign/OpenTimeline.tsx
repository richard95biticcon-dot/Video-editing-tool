/** The window in which a timeline of another program becomes one of this project. It shows what comes along, and what not, before anything changes. */
import { CommandError, FORMAT_NAMES, readTimelines, timelineFolder, type ForeignTimelines, type Lost, type OpenedTimelines, type Sequence, type TimelineFile } from '@cutroom/core';
import { Copy, TriangleAlert } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { plural } from '../lib/format';
import { toast } from '../state/app';
import { getProject, useProject } from '../state/project';
import { useUploads } from '../state/uploads';
import { Button, Dialog, Field, Select, Tag } from '../ui';
import { Different } from './Different';
import { Files, type FileRow } from './Files';
import { Finder } from './Finder';
import { linkFiles, useFinding } from './finding';
import css from './foreign.module.css';
import { MissingFiles } from './MissingFiles';
import { factsOf, lostAsText, newsIn, NOT_LOOKED_AT, outcomeOf, placesOf, RATES, stayMissing, whereabouts, type Order, type Outcome, type Rate } from './outcome';
import { nextTimeline, useForeign } from './store';
import { takeTimeline } from './take';

export function ForeignHost() {
  const { waiting: [file], done, finding } = useForeign();
  if (file) return <OpenTimeline key={done} file={file} />;
  return finding ? <MissingFiles /> : null;
}

function read({ name, text }: TimelineFile, fps: Rate | undefined): { found: ForeignTimelines } | { problem: string; hint?: string | undefined } {
  try {
    return { found: readTimelines(name, text, fps) };
  } catch (error) {
    if (!(error instanceof CommandError)) throw error;
    return { problem: error.message, hint: error.hint };
  }
}

function OpenTimeline({ file }: { file: TimelineFile }) {
  const [fps, setFps] = useState<Rate>();
  const reading = useMemo(() => read(file, fps), [file, fps]);
  const more = useForeign((s) => s.waiting.length) > 1;
  if ('found' in reading) return <Contents file={file} found={reading.found} fps={fps} onFps={setFps} />;
  return (
    <Dialog open onClose={nextTimeline} width={560} title={`"${file.name}" cannot be opened`} footer={<Button variant="primary" onClick={nextTimeline}>{more ? 'Go on with the next one' : 'Close'}</Button>}>
      <Warning {...reading} />
    </Dialog>
  );
}

const Warning = ({ problem, hint }: { problem: string; hint?: string | undefined }) => <p className={css.warning} role="alert"><TriangleAlert size={14} /><span>{[problem, hint].filter(Boolean).join(' ')}</span></p>;

function Contents({ file, found, fps, onFps }: { file: TimelineFile; found: ForeignTimelines; fps: Rate | undefined; onFps: (fps: Rate) => void }) {
  const project = useDeferredValue(useProject((p) => p));
  const { length: left } = useForeign((s) => s.waiting);
  const place = useForeign((s) => s.done) + 1;
  const [only, setOnly] = useState(() => found.sequences.filter((s) => !found.inside.includes(s.id) && s.tracks.some((t) => t.clips.length)).map((s) => s.id));
  /** Files of the library that somebody chose by hand. */
  const [chosen, setChosen] = useState<Record<string, string | null>>({});
  const [news, setNews] = useState<ReadonlySet<string>>(new Set());
  const finding = useFinding(found.media, timelineFolder(file.name));
  const { here, there, failed, busy } = finding;
  const order = useMemo((): Order => ({ file, fps, only, media: { ...here, ...chosen } }), [file, fps, only, here, chosen]);
  const outcome = useMemo(() => outcomeOf(project, order), [project, order]);
  // Comparing takes a moment when there are hundreds of cuts, so the window does not wait for it.
  const comparable = useDeferredValue<Outcome | null>(outcome, null);
  const opened: OpenedTimelines = 'opened' in outcome ? outcome.opened : { sequenceIds: [], media: [], lost: [] };

  const media = useMemo(() => new Map(found.media.map((m) => [m.key, m])), [found]);
  const whereIs = (m: OpenedTimelines['media'][number]) => (chosen[m.key] === null || failed[m.key] ? (m.missing ? 'nowhere' : 'here') : whereabouts(m, there));
  const rows = opened.media.map((m): FileRow => {
    const [where, asset] = [whereIs(m), project.assets[m.assetId]];
    return {
      media: media.get(m.key)!, kind: asset?.kind ?? media.get(m.key)!.kind, where, doubt: m.doubt, fresh: news.has(`${m.key} ${m.doubt}`),
      line: where === 'here' ? (asset!.name === m.name ? 'In the library' : `"${asset!.name}" in the library`) : where === 'there' ? there[m.key]! : (failed[m.key] ?? (m.path ? `It was at ${m.path}` : 'Only its name is known')),
    };
  });
  const isNew = ({ what, now }: Lost): boolean => news.has(`${what} ${now}`);
  const missing = rows.filter((r) => r.where === 'nowhere').map((r) => r.media);
  const linking = rows.filter((r) => r.where === 'there').map((r) => r.media.key);
  const coming = useUploads((s) => s.items.filter((u) => u.status !== 'failed').length);
  const unread = opened.media.filter((m) => !m.missing && project.assets[m.assetId]!.kind !== 'image' && !project.assets[m.assetId]!.duration).length;
  const waits = missing.length > 0 && coming > 0 ? `${plural(coming, 'file is', 'files are')} still on the way into the library.` : unread ? 'It is being looked up how long the files are.' : null;

  const open = async () => {
    let last = order;
    if (linking.length) {
      const brought = await finding.work('Reading the files', (onDone) => linkFiles(Object.fromEntries(linking.map((key) => [key, there[key]!])), timelineFolder(file.name), onDone));
      if (!brought || useForeign.getState().waiting[0] !== file) return;
      finding.take(brought);
      last = { ...order, media: { ...order.media, ...brought.here } };
      const now = outcomeOf(getProject(), last);
      const fresh = 'opened' in now ? newsIn(opened, now.opened) : new Set<string>();
      setNews(fresh);
      // What nobody could know before the files were here is shown before it is done.
      if (fresh.size || Object.keys(brought.failed).length || 'problem' in now) return;
    }
    if (takeTimeline(last)) nextTimeline();
  };
  const list = () => lostAsText(file, { lost: opened.lost, media: opened.media.map((m, i) => ({ ...m, missing: rows[i]!.where === 'nowhere' })) });
  const copy = () => void navigator.clipboard.writeText(list()).then(() => toast('The list is copied.', { tone: 'ok', life: 4000 }), () => toast('Your browser did not allow copying.', { tone: 'error' }));

  return (
    <Dialog
      open onClose={nextTimeline} width={660} title={`Open "${file.name}"`}
      about={`${FORMAT_NAMES[found.format]}. It becomes ${only.length > 1 ? `${only.length} new timelines` : 'a new timeline'}, and nothing that you have here is changed.`}
      footer={
        <>
          <span className={css.expect}>{[left > 1 || place > 1 ? `${place} of ${place + left - 1}.` : '', waits ?? (missing.length ? stayMissing(missing.length) : '')].filter(Boolean).join(' ')}</span>
          <Button variant="ghost" onClick={nextTimeline}>{left > 1 ? 'Skip this one' : 'Cancel'}</Button>
          <Button variant="primary" busy={busy !== null} disabled={!opened.sequenceIds.length || waits !== null} onClick={() => void open()}>{only.length > 1 ? `Open as ${only.length} new timelines` : 'Open as a new timeline'}</Button>
        </>
      }
    >
      <div className={css.window} inert={busy !== null && linking.length > 0}>
        {'problem' in outcome && <Warning {...outcome} />}
        {news.size > 0 && <Warning problem="The files are here now, and something is different from what this window showed before." hint="It is marked as new below. Open the timeline when that is all right." />}
        {found.guessedFps && (
          <Field label="Frame rate" hint="An EDL does not say it. Choose what the timeline had in the other program, or every cut lands in another place.">
            {(id) => <Select id={id} label="Frame rate" className={css.rate} value={String(fps ?? found.sequences[0]!.fps)} options={RATES.map((r) => ({ value: String(r), label: `${r} fps` }))} onChange={(value) => onFps(Number(value) as Rate)} />}
          </Field>
        )}
        <section>
          <h3>{found.sequences.length > 1 ? 'Timelines' : 'Timeline'}</h3>
          <Timelines found={found} only={only} onChange={setOnly} made={'made' in outcome ? outcome.made : []} />
        </section>
        {comparable && 'made' in comparable && <Different project={project} made={comparable} />}
        {rows.length > 0 && (
          <section>
            <h3>Files<small>{summary(rows)}</small></h3>
            <Files rows={rows} onChoose={(key, assetId) => setChosen({ ...chosen, [key]: assetId })} />
            {missing.length > 0 && <Finder wanted={missing} finding={finding} />}
            {busy && missing.length === 0 && <p role="status" className={css.quiet}>{busy}</p>}
          </section>
        )}
        <section>
          <h3>
            {opened.lost.length ? 'Left out or different here' : 'Everything in it comes along'}
            {opened.lost.length > 0 && <Button size="sm" variant="ghost" icon={<Copy size={13} />} onClick={copy}>Copy the list</Button>}
          </h3>
          {opened.lost.length > 0 && <ul className={css.lost}>{[...opened.lost].sort((a, b) => Number(isNew(b)) - Number(isNew(a))).map((lost) => <LostRow key={`${lost.what} ${lost.now}`} lost={lost} fresh={isNew(lost)} />)}</ul>}
          <p className={css.quiet}>{NOT_LOOKED_AT}</p>
        </section>
      </div>
    </Dialog>
  );
}

function summary(rows: readonly FileRow[]): string {
  const count = (where: FileRow['where']): number => rows.filter((r) => r.where === where).length;
  const [here, there, nowhere] = [count('here'), count('there'), count('nowhere')];
  const every = (n: number): string => (n === rows.length ? (n === 1 ? 'It is' : n === 2 ? 'Both are' : `All ${n} are`) : `${n} ${n === 1 ? 'is' : 'are'}`);
  return `${[here && `${every(here)} in the library`, there && `${every(there)} on this computer and ${there === 1 ? 'stays where it is' : 'stay where they are'}`, nowhere && `${every(nowhere)} missing`].filter(Boolean).join(', ')}.`;
}

function Timelines({ found: { sequences, inside }, only, onChange, made }: { found: ForeignTimelines; only: string[]; onChange: (only: string[]) => void; made: Sequence[] }) {
  const shown = sequences.filter((s) => s.tracks.some((t) => t.clips.length));
  if (shown.length < 2) return <ul className={css.rows}>{(made.length ? made : shown).map((seq) => <li key={seq.id}><span><b title={seq.name}>{seq.name}</b><small>{factsOf(seq)}</small></span></li>)}</ul>;
  return (
    <ul className={css.rows}>
      {shown.map((seq) => (
        <li key={seq.id}>
          <label>
            <input type="checkbox" checked={only.includes(seq.id)} onChange={(e) => onChange(shown.filter((s) => (s.id === seq.id ? e.target.checked : only.includes(s.id))).map((s) => s.id))} />
            <span><b title={seq.name}>{seq.name}</b><small>{inside.includes(seq.id) ? 'Lies in another one and comes along with it. ' : ''}{factsOf(made[only.indexOf(seq.id)] ?? seq)}</small></span>
          </label>
        </li>
      ))}
    </ul>
  );
}

const LostRow = ({ lost, fresh }: { lost: Lost; fresh: boolean }) => (
  <li>
    <b>{lost.what}{fresh && <Tag tone="warn">New</Tag>}</b>
    <span>{lost.now}</span>
    {placesOf(lost) && <small>{placesOf(lost)}</small>}
  </li>
);
