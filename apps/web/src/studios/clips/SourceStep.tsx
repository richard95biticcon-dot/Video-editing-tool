import type { Asset, Feed } from '@cutroom/core';
import { Link, Pause, Play, Upload, Video } from 'lucide-react';
import { useMemo, useState } from 'react';
import { addLines, isLink } from '../../editor/panels/media/actions';
import { Episodes } from '../../editor/panels/media/Episodes';
import { isRunning, useLastTry } from '../../editor/panels/transcript/Listening';
import { Thumb, useDrop } from '../../kit';
import { bytes, cx, plural } from '../../lib/format';
import { openRecorder } from '../../record';
import { showError, toast } from '../../state/app';
import { getProject, run, useProject } from '../../state/project';
import { pickAndImport, RECORDING_TYPES, reportImport } from '../../state/uploads';
import { Button, Empty, IconButton, Input, Popover } from '../../ui';
import { Overview } from './Overview';
import { seekStage, toggleStage, useStage } from './playback';
import { RunningWords, SourcePlayer, StageTime } from './SourcePlayer';
import { AboutCard, WordsCard } from './SourceWords';
import css from './source.module.css';
import { canClip, goTo, setClips, sourceOf, useLines, useSource, useSpoken } from './state';
import { SpeakersCard } from './WhoSpeaks';

/** Seconds. */
const LONG = 60;
/** The recording that a transcript with a name of its own is meant for: the one that is open, as long as it has no words. */
const wordless = (source: Asset | undefined): string | undefined => (source && !source.hasTranscript ? source.id : undefined);

function use(assetId: string): void {
  if (getProject().clip.sourceAssetId === assetId) return;
  run('set_clip_settings', { sourceAssetId: assetId });
  seekStage(0);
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
  const files = useMemo(() => Object.values(assets).filter((a) => canClip(a) || (a.duration === 0 && (a.kind === 'video' || a.kind === 'audio'))).sort((a, b) => b.duration - a.duration || b.createdAt - a.createdAt), [assets]);
  // Everything too short to hold several clips: b-roll, music, voiceovers.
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
        <header><h2>Recordings</h2></header>
        <ul>
          {shown.map((a) => <li key={a.id}><File asset={a} on={a.id === source?.id} /></li>)}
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
  const state = asset.status === 'error' ? 'Could not be read' : asset.status === 'offline' ? 'File missing' : asset.duration === 0 ? 'Being read' : listening ? 'Getting the words' : found ? plural(found, 'moment') : asset.hasTranscript ? 'Words are ready' : 'No words yet';
  return (
    <button type="button" className={css.file} aria-current={on || undefined} onClick={() => use(asset.id)}>
      <Thumb asset={asset} scrub={false} className={css.thumb} />
      <span><strong title={asset.name}>{asset.name}</strong><small>{state}</small></span>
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
    <Popover open={open} onOpenChange={setOpen} width={360} trigger={<Button size={large ? 'lg' : 'md'} icon={<Link size={14} />}>Link a file</Button>}>
      <form
        className={css.linking}
        onSubmit={(e) => {
          e.preventDefault();
          if (path.trim()) void add();
        }}
      >
        <p>Uses a file on this computer without copying it. Paste where it is. Or paste a web address: of a file, a sharing link of Google Drive or Dropbox, or the web page or feed of a podcast.</p>
        <Input value={path} autoFocus invalid={!!problem} aria-label="Path or address" placeholder="/Users/you/Movies/episode-41.mp4" onChange={(e) => setPath(e.target.value)} />
        {problem && <p data-bad role="alert">{problem}</p>}
        <Button type="submit" variant="primary" busy={busy} disabled={!path.trim()}>{isLink(line) ? 'Get it' : 'Link it'}</Button>
      </form>
    </Popover>
  );
}

function Recording({ asset }: { asset: Asset }) {
  const words = useSpoken(asset);
  const lines = useLines(asset);
  const playing = useStage((s) => s.playing);
  const facts = [asset.height ? `${asset.width}×${asset.height}` : 'Sound only', asset.sizeBytes ? bytes(asset.sizeBytes) : '', asset.linkedPath ? 'linked' : ''].filter(Boolean).join(', ');
  return (
    <>
      <section className={css.main} aria-label={asset.name}>
        <div className={css.screen}><SourcePlayer asset={asset} /></div>
        <div className={css.controls}>
          <IconButton label={playing ? 'Pause' : 'Play'} variant="secondary" icon={playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />} onClick={() => toggleStage()} />
          <StageTime of={asset.duration} />
          <h2 title={asset.linkedPath ?? asset.name}>{facts}</h2>
        </div>
        <Overview asset={asset} />
        <div className={css.now}>
          {lines && words ? <RunningWords lines={lines} words={words} />
            : !asset.hasTranscript && asset.duration > 0 && <p className={css.hand}>Moments can also be <button type="button" onClick={() => goTo('moments')}>marked by hand</button>, without any words.</p>}
        </div>
      </section>
      <aside className={css.side}>
        <WordsCard asset={asset} words={words} />
        {words && words.length > 0 && <SpeakersCard asset={asset} words={words} />}
        <AboutCard />
      </aside>
    </>
  );
}