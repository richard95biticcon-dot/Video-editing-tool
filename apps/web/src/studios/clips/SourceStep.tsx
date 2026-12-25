import { online } from '../../lib/place';
import { cutsOf, exactFps, heardOn, sequenceDuration, shotsOn, wasHeard, type Asset, type Cut, type Feed } from '@cutroom/core';
import { Link, Pause, Play, Upload, Video } from 'lucide-react';
import { useMemo, useState } from 'react';
import { addLines, isLink } from '../../editor/panels/media/actions';
import { Episodes } from '../../editor/panels/media/Episodes';
import { isRunning, useLastTry } from '../../editor/panels/transcript/Listening';
import { Thumb, useDrop } from '../../kit';
import { bytes, clock, cx, plural } from '../../lib/format';
import { openRecorder } from '../../record';
import { showError, toast } from '../../state/app';
import { getProject, run, useProject } from '../../state/project';
import { pickAndImport, RECORDING_TYPES, reportImport } from '../../state/uploads';
import { Button, Empty, IconButton, Input, Popover, Row, Select } from '../../ui';
import { cutNow, useCut, useCutOf } from './cuts';
import { Overview } from './Overview';
import { seekStage, toggleStage, useStage } from './playback';
import { RunningWords, SourcePlayer, StageTime } from './SourcePlayer';
import { AboutCard, GetWords, WordsCard } from './SourceWords';
import css from './source.module.css';
import { canClip, goTo, setClips, sourceOf, useLines, useSource, useSpoken } from './state';
import { SpeakersCard } from './WhoSpeaks';

/** Seconds. */
const LONG = 60;
/** The recording that a transcript with a name of its own is meant for: the one that is open, as long as it has no words. */
const wordless = (source: Asset | undefined): string | undefined => (source && !source.hasTranscript ? source.id : undefined);

function use(assetId: string): void {
  const project = getProject();
  if (project.clip.sourceAssetId === assetId && !cutNow(project)) return;
  // Whoever picks a recording while there is a finished cut of it means the recording.
  const isCut = cutsOf(project).some(({ seq }) => heardOn(project, seq).some((h) => h.assetId === assetId));
  run('set_clip_settings', { sourceAssetId: assetId, ...(isCut ? { fromCut: null } : {}) });
  seekStage(0);
  setClips({ chosen: null });
}
function takeCut({ seq, assetId }: Cut): void {
  if (cutNow(getProject())?.seq.id === seq.id) return;
  run('set_clip_settings', { fromCut: seq.id, sourceAssetId: assetId });
  seekStage(cutNow(getProject())?.toPlay[0]?.start ?? 0);
  setClips({ chosen: null });
}
const recordOne = (): void => void openRecorder({ title: 'Record', kept: ({ files }) => use((files.camera ?? files.screen)!.id) });
const upload = (): void => void pickAndImport({ accept: RECORDING_TYPES, multiple: true, wordsFor: wordless(sourceOf(getProject())) }).then((made) => made[0] && use(made[0].id)).catch(reportImport);

export function SourceStep() {
  const [feed, setFeed] = useState<Feed | null>(null);
  return (
    <>
      <Recordings onFeed={setFeed} />
      {feed && <Episodes feed={feed} binId={null} onAdded={([id]) => id && use(id)} onClose={() => setFeed(null)} />}
    </>
  );
}

function Recordings({ onFeed }: { onFeed: (feed: Feed) => void }) {
  const assets = useProject((p) => p.assets);
  const [showAll, setShowAll] = useState(false);
  const source = useSource();
  const cut = useCut();
  const sequences = useProject((p) => p.sequences);
  const cuts = useMemo(() => cutsOf(getProject()), [assets, sequences]);
  const files = useMemo(() => Object.values(assets).filter((a) => canClip(a) || (a.duration === 0 && (a.kind === 'video' || a.kind === 'audio'))).sort((a, b) => b.duration - a.duration || b.createdAt - a.createdAt), [assets]);
  // Everything too short to hold several clips: b-roll, voiceovers.
  const long = files.filter((a) => a.id === source?.id || a.duration >= LONG || (a.duration === 0 && a.status !== 'error'));
  const shown = showAll ? files : long;
  const { over, target } = useDrop({ kinds: ['video', 'audio'], onAssets: ([id]) => id && use(id), wordsFor: wordless(source) });
  if (!files.length) {
    return (
      <div className={cx(css.drop, over && css.over)} {...target}>
        <Empty
          icon={<Upload size={26} strokeWidth={1.6} />}
          title="Start with a long video"
          actions={<><Button variant="primary" size="lg" icon={<Upload size={15} />} onClick={upload}>Choose a file</Button><LinkButton large onFeed={onFeed} /><Button size="lg" icon={<Video size={15} />} onClick={recordOne}>Record</Button></>}
        >
          Drop a podcast, talk, stream, interview or webinar here. Sound-only recordings work too. Very long files are best linked: they stay where they are and nothing is copied. An episode of a podcast can come from the web page of the show. A transcript you have (.srt, .vtt) can come along.
        </Empty>
      </div>
    );
  }
  return (
    <div className={css.source}>
      <section className={cx(css.files, over && css.over)} aria-label="Recordings" {...target}>
        <header><h2>{cuts.length ? 'Finished cuts' : 'Recordings'}</h2></header>
        <ul>
          {cuts.map((c) => <li key={c.seq.id}><CutFile cut={c} on={c.seq.id === cut?.seq.id} /></li>)}
          {cuts.length > 0 && <li className={css.heading}><h2>Recordings as they are</h2></li>}
          {shown.map((a) => <li key={a.id}><File asset={a} on={!cut && a.id === source?.id} /></li>)}
          {files.length > long.length && <li><button type="button" className={css.more} aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? 'Hide shorter files' : plural(files.length - long.length, 'shorter file')}</button></li>}
        </ul>
        <footer><Button icon={<Upload size={14} />} onClick={upload}>Upload</Button><LinkButton onFeed={onFeed} /><IconButton variant="secondary" label="Record camera or screen" icon={<Video size={14} />} onClick={recordOne} /></footer>
      </section>
      {source && <Recording key={source.id} asset={source} />}
    </div>
  );
}

function File({ asset, on }: { asset: Asset; on: boolean }) {
  const found = useProject((p) => p.clip.candidates.reduce((n, c) => n + +(c.assetId === asset.id && c.status !== 'rejected'), 0));
  const listening = isRunning(useLastTry([asset]));
  const state = asset.status === 'error' ? 'Could not be read' : asset.status === 'offline' ? 'File missing' : asset.duration === 0 ? 'Being read' : listening ? 'Getting the words' : found ? plural(found, 'moment') : asset.hasTranscript ? 'Words are ready' : wasHeard(asset) ? 'Nobody speaks in it' : 'No words yet';
  return (
    <button type="button" className={css.file} aria-current={on || undefined} onClick={() => use(asset.id)}>
      <Thumb asset={asset} scrub={false} className={css.thumb} />
      <span><strong title={asset.name}>{asset.name}</strong><small>{state}</small></span>
    </button>
  );
}

/** A timeline on which somebody has cut a recording already: clips of it have its cameras, its sound and its titles. */
function CutFile({ cut, on }: { cut: Cut; on: boolean }) {
  const { seq } = cut;
  const assets = useProject((p) => p.assets);
  const [first] = useMemo(() => shotsOn({ assets }, cut), [assets, cut]);
  return (
    <button type="button" className={css.file} aria-current={on || undefined} title="Clips of a finished cut have its cameras, its sound and its titles, and what was cut out stays out" onClick={() => takeCut(cut)}>
      <Thumb asset={assets[first?.assetId ?? cut.assetId]!} {...(first ? { at: first.at + 1 } : {})} badge={false} scrub={false} className={css.thumb} />
      <span><strong title={seq.name}>{seq.name}</strong><small>Your cut, {clock(sequenceDuration(seq) / exactFps(seq.fps))}</small></span>
    </button>
  );
}

function LinkButton({ large, onFeed }: { large?: boolean; onFeed: (feed: Feed) => void }) {
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const line = path.trim().replace(/^["']|["']$/g, '');
  const add = async () => {
    setBusy(true);
    setProblem('');
    try {
      const { assetIds, failed: [failed], feeds: [feed] } = await addLines([line], null);
      const fresh = assetIds.find((id) => ['video', 'audio'].includes(getProject().assets[id]?.kind ?? ''));
      if (!fresh && !feed) setProblem(failed?.reason ?? 'That is not a video or a sound recording.');
      else {
        if (feed) onFeed(feed);
        else toast(isLink(line) ? 'It is being downloaded into the project.' : 'Linked. The file stays where it is.', { tone: 'ok' });
        if (fresh) use(fresh);
        setOpen(false);
        setPath('');
      }
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Popover open={open} onOpenChange={setOpen} width={360} trigger={<Button size={large ? 'lg' : 'md'} icon={<Link size={14} />}>{online ? 'From a link' : 'Link a file'}</Button>}>
      <form
        className={css.linking}
        onSubmit={(e) => {
          e.preventDefault();
          if (path.trim()) void add();
        }}
      >
        <p>{online ? 'Paste a web address' : 'Uses a file on this computer without copying it. Paste where it is. Or paste a web address'}: of a file, a sharing link of Google Drive or Dropbox, or the web page or feed of a podcast.</p>
        <Input value={path} autoFocus invalid={!!problem} aria-label={online ? 'Web address' : 'Path or address'} placeholder={online ? 'https://example.com/episode-41.mp4' : '/Users/you/Movies/episode-41.mp4'} onChange={(e) => setPath(e.target.value)} />
        {problem && <p data-bad role="alert">{problem}</p>}
        <Button type="submit" variant="primary" busy={busy} disabled={!path.trim()}>{online || isLink(line) ? 'Get it' : 'Link it'}</Button>
      </form>
    </Popover>
  );
}

function Recording({ asset }: { asset: Asset }) {
  const words = useSpoken(asset);
  const lines = useLines(asset);
  const playing = useStage((s) => s.playing);
  const cut = useCutOf(asset);
  const assets = useProject((p) => p.assets);
  // Everybody can have a microphone of their own, and whoever nobody has listened to yet is missing from the words.
  const unheard = cut ? heardOn({ assets }, cut.seq).flatMap(({ assetId }) => (assetId !== asset.id && assets[assetId] && !wasHeard(assets[assetId]) ? assets[assetId] : [])) : [];
  const facts = cut ? `As it is on "${cut.seq.name}". What was cut out there stays out.` : [asset.height ? `${asset.width}×${asset.height}` : 'Sound only', asset.sizeBytes ? bytes(asset.sizeBytes) : '', asset.linkedPath ? 'linked' : ''].filter(Boolean).join(', ');
  return (
    <>
      <section className={css.main} aria-label={asset.name}>
        <div className={css.screen}><SourcePlayer asset={asset} /></div>
        <div className={css.controls}>
          <IconButton label={playing ? 'Pause' : 'Play'} variant="secondary" icon={playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />} onClick={() => toggleStage(cut?.toPlay)} />
          <StageTime of={asset.duration} />
          <h2 title={cut ? facts : asset.linkedPath ?? asset.name}>{facts}</h2>
        </div>
        {cut && cut.others.length > 0 && (
          <Row label="Moments out of">
            <Select label="Moments out of" value={asset.id} options={[asset.id, ...cut.others].map((id) => ({ value: id, label: assets[id]?.name ?? '' }))} onChange={(id) => run('set_clip_settings', { fromCut: cut.seq.id, sourceAssetId: id })} />
          </Row>
        )}
        <Overview asset={asset} />
        <div className={css.now}>
          {lines && words ? <RunningWords lines={lines} words={words} />
            : !asset.hasTranscript && asset.duration > 0 && <p className={css.hand}>Moments can also be <button type="button" onClick={() => goTo('moments')}>marked by hand</button>, without any words.</p>}
        </div>
      </section>
      <aside className={css.side}>
        <WordsCard asset={asset} words={words} />
        {unheard.map((a) => (
          <section key={a.id} className={css.card}>
            <header><h3>{a.name} is heard there as well</h3></header>
            <GetWords asset={a} />
          </section>
        ))}
        {words && words.length > 0 && <SpeakersCard asset={asset} words={words} />}
        <AboutCard />
      </aside>
    </>
  );
}