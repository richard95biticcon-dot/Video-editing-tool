/** The window for the cover of a video: the moments that would work, words on top of one of them, and what to do with the picture. */
import { clipEnd, COVERS, coverWith, exactFps, framesToSeconds, gridCrop, hasFootage, isGraphic, sequenceDuration, timecode, titlePreset, visibleTracks, type Cover, type CoverChange, type CoverOffer, type CoverTitle, type Project, type Sequence } from '@cutroom/core';
import { Check, Download, FolderDown, LocateFixed } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { Still } from '../../kit';
import { clock } from '../../lib/format';
import { showError, toast } from '../../state/app';
import { getProject, getSequence, run, useProject, useSequence } from '../../state/project';
import { currentFrame } from '../../state/transport';
import { Button, Dialog, Field, IconButton, Progress, Row, Slider, SliderNumber, TextArea, Toggle } from '../../ui';
import css from './cover.module.css';
import { findCovers, knownCovers, type Covers } from './find';
import { dressed, lookOf, Looks } from './Looks';
import { coverPixels } from './picture';
import { Preview } from './Preview';
import { downloadCover, keepCover } from './save';

const useWindow = create<{ open: boolean }>(() => ({ open: false }));

/** Chooses the cover of the open timeline. */
export const openCover = (): void => {
  if (!sequenceDuration(getSequence())) return void toast('There is no picture for a cover yet.', { detail: 'Put a video on the timeline first.' });
  useWindow.setState({ open: true });
};
const close = () => useWindow.setState({ open: false });

export function CoverHost() {
  const open = useWindow((s) => s.open);
  const id = useSequence((s) => s.id);
  return open ? <CoverDialog key={id} /> : null;
}

/** Shorter side in pixels of the large picture, and of the small ones. */
const [LARGE, SMALL] = [720, 200];
/** Long enough to wait for the end of a movement, too short to notice. */
const SETTLED = 120;

/** What the moment looks like. The one from before stays until the next one is there. */
function useMoment(seq: Sequence, at: number | null, words: boolean | undefined): { base: ImageData | null; busy: boolean } {
  const [base, setBase] = useState<ImageData | null>(null);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    if (at === null) return;
    const stop = new AbortController();
    setBusy(true);
    const timer = setTimeout(() => {
      coverPixels(getProject(), seq, [at], { side: LARGE, words, signal: stop.signal }).then(([image]) => {
        setBase(image!);
        setBusy(false);
      }, (error) => stop.signal.aborted || showError(error));
    }, base ? SETTLED : 0);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [seq.tracks, seq.width, seq.height, at, words]);
  return { base, busy };
}

interface Search {
  found: Covers | null;
  /** The ones on show, and what they look like. */
  offers: readonly CoverOffer[];
  pictures: readonly ImageData[];
  /** Null while nothing is being looked for. */
  working: { share: number | null; message: string } | null;
  error: string | null;
}

/** Looks for moments as soon as the window is open, and stops when it is closed. Shows a few at a time. */
function useSearch(seq: Sequence): Search & { others: () => void } {
  const [state, setState] = useState<Search>({ found: knownCovers(seq), offers: [], pictures: [], working: null, error: null });
  const [page, setPage] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    const { signal } = stop;
    const work = async () => {
      const found = knownCovers(seq) ?? await findCovers({ signal, progress: (share, message = 'Looking through the video') => signal.aborted || setState((s) => ({ ...s, working: { share, message } })) });
      const from = (page * COVERS) % (Math.ceil(found.offers.length / COVERS) * COVERS);
      const offers = found.offers.slice(from, from + COVERS);
      const pictures = await coverPixels(getProject(), seq, offers.map((o) => o.frame), { side: SMALL, words: !hasFootage(getProject(), seq), signal });
      setState({ found, offers, pictures, working: null, error: null });
    };
    setState((s) => ({ ...s, working: { share: null, message: 'Looking through the video' }, error: null }));
    work().catch((error: Error & { hint?: string }) => signal.aborted || setState((s) => ({ ...s, working: null, error: [error.message, error.hint].filter(Boolean).join(' ') })));
    return () => stop.abort();
  }, [seq.tracks, seq.width, seq.height, page]);
  return { ...state, others: () => setPage((n) => n + 1) };
}

/** Whether the video writes or draws anything over the picture at a frame. */
const writesAt = (project: Project, seq: Sequence, frame: number): boolean => visibleTracks(seq).some((t) => t.clips.some((c) => c.enabled && isGraphic(project, c) && c.start <= frame && frame < clipEnd(c)));

const placeOf = ({ room }: CoverOffer): Pick<CoverChange, 'x' | 'y' | 'width'> => ({ x: room.x, y: room.y, width: room.width });

function CoverDialog() {
  const project = useProject((p) => p);
  const seq = useSequence((s) => s);
  const { cover } = seq;
  const search = useSearch(seq);
  const [draft, setDraft] = useState<Cover | null>(cover && !cover.gone ? cover : null);
  // Words that somebody has put somewhere stay there. Others go to the calm place of each moment.
  const [placed, setPlaced] = useState(!!cover?.title);
  const [busy, setBusy] = useState<'keep' | 'download' | null>(null);
  /** The one that lies in the library already. */
  const [kept, setKept] = useState<Cover | null>(null);
  /** The words as they were before the field was emptied, so that new ones look the same. */
  const last = useRef<CoverTitle | undefined>(cover?.title);
  const title = draft?.title;
  if (title) last.current = title;
  const look = useMemo(() => title && lookOf(project, seq, title), [project.textStyles, project.brand, seq.width, seq.height, title?.text]);
  const at = draft?.at ?? null;
  const offer = search.found?.offers.find((o) => o.frame === at);
  const { base, busy: drawing } = useMoment(seq, at, draft?.words);
  const length = sequenceDuration(seq);
  const seconds = (frame: number) => framesToSeconds(frame, seq.fps);

  const change = (next: CoverChange) => setDraft((now) => coverWith(project, seq, now ?? cover, next));
  const choose = (next: CoverOffer) => change({ at: next.frame, ...(placed ? {} : placeOf(next)) });
  const say = (text: string) => {
    const before = last.current;
    if (title) return change({ title: text });
    if (before) return change({ title: text, follows: before.text.follows ?? null, style: before.text.style, width: before.text.width, x: before.x, y: before.y });
    change({ title: text, ...dressed(project, 'headline'), ...(offer ? placeOf(offer) : {}) });
  };

  // Without a choice of its own, the window begins with the best one.
  useEffect(() => {
    const best = search.found?.offers[0];
    if (!draft && best) choose(best);
  }, [search.found]);

  const use = () => {
    if (!draft) return;
    const { text, x, y } = title ?? {};
    const done = run('set_cover', { at: seconds(draft.at), words: !!draft.words, ...(text ? { title: text.text, follows: text.follows ?? null, style: text.style, width: text.width, x: x!, y: y! } : { title: null }) });
    if (!done) return;
    close();
    toast('This is the cover now.', { tone: 'ok', detail: 'When you export the video, the picture is written beside it.' });
  };
  const during = async (kind: 'keep' | 'download', job: () => Promise<void>) => {
    setBusy(kind);
    await job().catch(showError);
    setBusy(null);
  };
  const keep = () => during('keep', async () => {
    await keepCover(draft!);
    setKept(draft);
  });
  const forget = () => {
    if (run('set_cover', { at: null })) close();
  };

  return (
    <Dialog
      open onClose={close} width={1000} title="Cover" about="The picture that stands for the video until somebody plays it."
      footer={
        <>
          {cover && <Button variant="ghost" className={css.forget} title="The video has no cover then, and the export writes only the video" onClick={forget}>No cover</Button>}
          {kept && kept === draft
            ? <Button icon={<Check size={14} />} disabled title="It lies in the media of this project">Saved to media</Button>
            : <Button icon={<FolderDown size={14} />} busy={busy === 'keep'} disabled={!draft || !!busy} title="Puts the picture into the media of this project" onClick={() => void keep()}>Save to media</Button>}
          <Button icon={<Download size={14} />} busy={busy === 'download'} disabled={!draft || !!busy} title="Saves the picture as a JPG with your downloads" onClick={() => void during('download', () => downloadCover(draft!))}>Download</Button>
          <Button variant="primary" disabled={!draft} title="Remembers it with the video. The export writes the picture beside the video." onClick={use}>Use as cover</Button>
        </>
      }
    >
      <div className={css.window} data-wide={seq.width > seq.height || undefined}>
        <div className={css.side}>
          <Preview seq={seq} base={base} busy={drawing} title={title} onMove={(x, y) => { setPlaced(true); change({ x, y }); }} />
          {title && gridCrop(seq) < 1 && <p className={css.note}>Profile pages show what lies between the lines.</p>}
        </div>
        <div className={css.settings}>
          <section>
            <header>
              <h3>Moments that would work</h3>
              {(search.found?.offers.length ?? 0) > COVERS && <Button size="sm" variant="ghost" busy={!!search.working} title="None of these? The next ones are not quite as good, or more alike." onClick={search.others}>Show others</Button>}
            </header>
            {cover?.gone && <p className={css.warn}>The moment of the cover was cut out of the video. Choose another one.</p>}
            {search.working && !search.pictures.length ? (
              <div className={css.working}>
                <Progress value={search.working.share} />
                <p>{search.working.message}</p>
              </div>
            ) : search.error ? <p className={css.warn}>{search.error}</p> : (
              <div className={css.offers} data-wide={seq.width > seq.height || undefined} aria-busy={!!search.working}>
                {search.offers.map((o, i) => <Offer key={o.frame} offer={o} image={search.pictures[i]} shape={`${seq.width} / ${seq.height}`} on={o.frame === at} time={clock(o.frame / exactFps(seq.fps))} onClick={() => choose(o)} />)}
              </div>
            )}
            {offer ? <p className={css.why}>{[...offer.good, ...offer.weak.map((w) => <em key={w}>{w}</em>)].flatMap((w, i) => (i ? [' · ', w] : [w]))}</p> : at !== null && <p className={css.why}>{cover && at === cover.at ? 'The cover as it is now' : 'Your own choice'}</p>}
            {search.found?.blind && <p className={css.note}>Nobody looked for faces. {search.found.blind}</p>}
          </section>
          <Row label="Moment">
            <Slider label="Moment" value={at ?? 0} min={0} max={Math.max(1, length - 1)} step={1} onChange={(frame) => change({ at: frame })} />
            <time className={css.time}>{at === null ? '–' : timecode(at, seq.fps)}</time>
            <IconButton size="sm" label="Take the frame under the playhead" icon={<LocateFixed size={14} />} onClick={() => change({ at: Math.min(length - 1, currentFrame()) })} />
          </Row>
          <Field label="Words on the cover" hint={title ? 'Stars colour a word: *like this*. Drag the words in the picture to where they should stand.' : 'Three to six words can still be read when the cover is as small as a stamp.'}>
            {(id) => <TextArea id={id} rows={2} maxLength={200} value={title?.text.text ?? ''} disabled={at === null} placeholder="Ready in 5 minutes" onChange={(e) => say(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />}
          </Field>
          {title && <Looks value={look ?? null} words={title.text.text} onChange={(next) => change(dressed(project, next))} />}
          {title && (
            <Row label="Size">
              <SliderNumber label="Size of the words" value={title.text.style.size} min={30} max={260} step={1} digits={0} onChange={(size) => change({ style: { size } })} />
            </Row>
          )}
          {at !== null && hasFootage(project, seq) && (draft?.words || writesAt(project, seq, at)) && <Toggle label="Show the texts of the video too" about="Titles, captions and graphics that are there at this moment" checked={!!draft?.words} onChange={(words) => change({ words })} />}
        </div>
      </div>
    </Dialog>
  );
}

function Offer({ offer, image, shape, on, time, onClick }: { offer: CoverOffer; image: ImageData | undefined; shape: string; on: boolean; time: string; onClick: () => void }) {
  const words = [...offer.good, ...offer.weak].join(', ');
  return (
    <button type="button" aria-pressed={on} aria-label={`${time}. ${words}`} title={words} className={css.offer} style={{ aspectRatio: shape }} onClick={onClick}>
      <Still image={image} />
      <small>{time}</small>
    </button>
  );
}
