import { ASPECTS, heardLines, heardOnce, mayTalk, piecesOf, withoutCameras, type CommandInput, type PaperLine } from '@cutroom/core';
import { KeyRound, ListChecks, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { ensureTranscripts, spokenAssets } from '../../ai/actions';
import { keysOf } from '../../keys/store';
import { ClaudeButton, pickAssets } from '../../kit';
import { clock, plural } from '../../lib/format';
import { comboOf } from '../../lib/shortcuts';
import { openSettings, showError, toast, useApp } from '../../state/app';
import { getProject, redo, run, undo, useProject, useProjectStore, useSequence } from '../../state/project';
import { seek } from '../../state/transport';
import { Button, Dialog, IconButton, Input, NumberField, Select, Spinner, Toggle } from '../../ui';
import { openMontage } from '../montage/open';
import { byName } from '../panels/media/listing';
import { voicesIn } from '../panels/transcript/voices';
import { chooseLines, choosePrice, lettersIn } from './choose';
import { Cut } from './Cut';
import { hasPicture, isAboutList, isUsed, keepRows, rowsOf, scriptOf, usualShape, whatCame, withTheirFolders, type Entry, type Row } from './lines';
import { hear, stopHearing } from './listening';
import css from './paper.module.css';
import { Said } from './Said';

const usePaper = create<{ open: { ids: string[] } | null }>(() => ({ open: null }));

/** Lines from the recordings, put in order, before there is a timeline. With files it begins with a first cut of them. */
export const openPaper = (ids: string[] = []): void => usePaper.setState({ open: { ids } });
const close = () => usePaper.setState({ open: null });

export function PaperHost() {
  const open = usePaper((s) => s.open);
  return open && <PaperDialog ids={open.ids} />;
}

const NONE: PaperLine[] = [];
const LENGTHS = [{ value: 'free', label: 'Any length' }, ...[15, 30, 60, 90, 180, 300, 600].map((n) => ({ value: String(n), label: n < 120 ? `About ${n} s` : `About ${n / 60} min` }))];
const SHAPES = Object.entries(ASPECTS).map(([value, { label }]) => ({ value, label: `${value} ${label}` }));

const USUAL = { length: 'free', shape: 'usual', maxPause: 0.5, stumbles: true, captions: false };
/** What was chosen for a project the last time: whoever builds again wants the same timeline with other lines. */
const chosenFor = new Map<string, typeof USUAL>();

/** Which files are recordings of people, and which are pictures to lay over them. */
function tellApart(ids: string[]): { recordings: string[]; footage: string[] } {
  const { assets } = getProject();
  const files = withoutCameras(getProject(), heardOnce(assets, ids.flatMap((id) => assets[id] ?? [])), (id) => Boolean(assets[id]?.hasTranscript)).sort(byName);
  return { recordings: files.filter(mayTalk).map((a) => a.id), footage: files.filter((a) => !mayTalk(a) && hasPicture(a)).map((a) => a.id) };
}

/** The files that were there when the window was closed, for every project: whoever looks at the cut and comes back wants to choose from the same. */
const shownFor = new Map<string, string[]>();

/**
 * What there is to choose from when nobody named files: what was there the last time, whoever is heard on the timeline or is on the list, and the
 * other takes in their folders. Before there is any of that, every recording that has been read.
 */
function atHand(): string[] {
  const { id, assets, paper = [] } = getProject();
  const heard = [...new Set([...spokenAssets(), ...paper.map((l) => l.assetId)])];
  return heard.length ? [...new Set([...(shownFor.get(id) ?? []), ...withTheirFolders(assets, heard)])] : heardOnce(assets, Object.values(assets)).flatMap((a) => (a.hasTranscript && mayTalk(a) ? a.id : []));
}

function PaperDialog({ ids }: { ids: string[] }) {
  const project = useProject((p) => p);
  const open = useSequence((s) => s);
  const history = useProjectStore((s) => s.history);
  const transcripts = useProjectStore((s) => s.transcripts);
  const ready = useApp((s) => s.settings?.providers.some((p) => p.id === 'anthropic' && p.hasKey) ?? false);
  const { assets, fixes, people, voices, brand } = project;
  const paper = useMemo(() => (project.paper ?? NONE).filter((l) => assets[l.assetId]), [project.paper, assets]);
  const [files, setFiles] = useState(() => tellApart(ids.length ? ids : atHand()));
  const footage = files.footage.flatMap((id) => assets[id] ?? []);
  const shown = [...new Set([...files.recordings, ...paper.map((l) => l.assetId)])].filter((id) => assets[id]).join(' ');
  const scripts = useMemo(() => shown.split(' ').flatMap((id) => scriptOf(project, id, transcripts) ?? []), [shown, assets, fixes, people, voices, brand.spellings, transcripts]);
  const colors = useMemo(() => new Map(voicesIn(project, scripts.flatMap(({ asset, words }) => words.map((w) => ({ ...w, assetId: asset.id })))).map((v) => [v.name, v.color])), [scripts, people]);
  const unread = scripts.filter((s) => !s.read);
  const used = paper.filter(isUsed);

  const [chosen, setAfter] = useState<string | null>(null);
  /** New lines go behind this one. Null: to the end. */
  const after = used.some((l) => l.id === chosen) ? chosen : null;
  const [how, setHow] = useState(chosenFor.get(project.id) ?? USUAL);
  const change = (more: Partial<typeof USUAL>) => {
    const next = { ...how, ...more };
    chosenFor.set(project.id, next);
    setHow(next);
  };
  const limit = how.length === 'free' ? null : Number(how.length);
  const [wish, setWish] = useState('');
  const [note, setNote] = useState<{ text: string; ai?: boolean } | null>(null);
  const [work, setWork] = useState<'words' | 'claude' | null>(null);
  const stop = useRef<AbortController | null>(null);
  const pieces = useMemo(() => piecesOf(project, transcripts, paper, how), [paper, transcripts, fixes, brand.spellings, how.maxPause, how.stumbles]);
  const seconds = pieces.reduce((sum, p) => sum + p.end - p.start, 0);
  const heard = useMemo(() => heardLines(pieces, paper), [pieces, paper]);
  const drawn = useRef<Row[]>([]);
  const rows = useMemo(() => (drawn.current = keepRows(drawn.current, rowsOf(paper, scripts, heard))), [paper, scripts, heard]);
  const lines = scripts.reduce((n, s) => n + s.lines.length, 0);
  const letters = useMemo(() => lettersIn(scripts), [scripts]);

  const write = (entries: Entry[]) => run('set_paper_cut', { lines: entries });
  /** From the left list. Lines that are added one after the other follow each other, also behind a chosen one. */
  const choose = (entries: Entry[]) => {
    const known = new Set(paper.map((l) => l.id));
    const done = write(entries);
    const fresh = done?.output.lines.filter((id) => !known.has(id)) ?? [];
    if (after && fresh.length) setAfter(fresh.at(-1)!);
  };
  const suggest = (from = scripts) => {
    const done = run('first_cut', { assetIds: from.filter((s) => s.lines.length).map((s) => s.asset.id), maxPause: how.maxPause, stumbles: how.stumbles, build: false, ...(limit ? { seconds: limit } : {}) });
    if (!done) return;
    const silent = scripts.filter((s) => s.read && !s.lines.length && hasPicture(s.asset)).map((s) => s.asset.id);
    setAfter(null);
    setFiles((f) => ({ recordings: f.recordings.filter((id) => !silent.includes(id)), footage: [...new Set([...f.footage, ...silent])] }));
    setNote({ text: `${whatCame(done.output)}${paper.length ? ' Undo brings back the list you had before.' : ''}` });
  };

  const begin = async (kind: 'words' | 'claude', job: (signal: AbortSignal) => Promise<void>) => {
    const mine = (stop.current = new AbortController());
    setWork(kind);
    try {
      await job(mine.signal);
    } catch (error) {
      if (!mine.signal.aborted) showError(error, 'That did not work.');
    }
    if (stop.current === mine) setWork(null);
  };
  const read = () => begin('words', async (signal) => void (await ensureTranscripts(unread.map((s) => s.asset.id), { signal })));
  const askClaude = () => begin('claude', async (signal) => {
    const made = await chooseLines(scripts.filter((s) => s.lines.length), footage, { wish: wish.trim(), seconds: limit }, signal);
    if (signal.aborted || !write(made.entries)) return;
    setAfter(null);
    setNote({ text: made.why, ai: true });
  });

  // Opened with files, it is a first cut of these that somebody asked for. It comes as soon as all of them can be read.
  const asked = useRef(ids.length > 0);
  useEffect(() => {
    const these = scripts.filter((s) => files.recordings.includes(s.asset.id));
    if (!asked.current || unread.length || !these.some((s) => s.lines.length)) return;
    asked.current = false;
    suggest(these);
  }, [unread.length, lines]);
  useEffect(() => () => {
    stop.current?.abort();
    stopHearing();
  }, []);
  useEffect(() => void shownFor.set(project.id, [...files.recordings, ...files.footage]), [files]);
  const back = isAboutList(history.past.at(-1)?.patches);
  const forth = isAboutList(history.future[0]?.patches);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Text fields undo their own typing, and a window on top of this one has nothing to do with the list.
      if (event.defaultPrevented || event.target instanceof HTMLInputElement || document.querySelectorAll('[role="dialog"][data-state="open"]').length > 1) return;
      const combo = comboOf(event);
      const step = keysOf('app.undo').includes(combo) ? back && undo : keysOf('app.redo').includes(combo) ? forth && redo : null;
      if (step === null) return;
      event.preventDefault();
      if (step) step();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [back, forth]);

  const addRecordings = async () => {
    const more = await pickAssets({ title: 'Add recordings', about: 'Files in which somebody speaks.', kinds: ['video', 'audio'], multiple: true, fits: (a) => a.hasAudio && a.role !== 'music' && a.role !== 'sfx' && !shown.includes(a.id) });
    setFiles((f) => ({ recordings: [...new Set([...f.recordings, ...more])], footage: f.footage.filter((id) => !more.includes(id)) }));
  };
  const addFootage = async () => {
    const more = await pickAssets({ title: 'Add other footage', about: 'It goes over the longer stretches, and over lines that mention what it shows.', kinds: ['video', 'image'], multiple: true, fits: (a) => hasPicture(a) && !files.footage.includes(a.id) });
    setFiles((f) => ({ ...f, footage: [...new Set([...f.footage, ...more])] }));
  };
  const cutToMusic = () => {
    close();
    const wanted = ids.length ? ids : [...files.recordings, ...files.footage];
    openMontage(wanted.length ? { ids: wanted } : {});
  };
  const make = () => {
    const { maxPause, stumbles, captions, shape } = how;
    const input: CommandInput<'build_paper_cut'> = { maxPause, stumbles, captions, footage: files.footage, ...(shape === 'usual' ? {} : { aspect: shape }) };
    const done = run('build_paper_cut', input);
    if (!done) return;
    const { name, clips, cutaways } = done.output;
    close();
    seek(0);
    toast(`"${name}" is open.`, { tone: 'ok', detail: `${clock(done.output.seconds)} long: ${plural(clips, 'clip')}${cutaways ? `, with ${plural(cutaways, 'piece')} of other footage over them` : ''}. The list stays, so you can change it and build again.`, action: { label: 'Undo', run: undo } });
  };

  return (
    <Dialog
      open onClose={close} width={1120} title="Cut on paper" about="Choose lines on the left, put them in order on the right, and get a timeline from them."
      footer={
        <>
          <div className={css.how}>
            <span>Shape <Select label="Shape" className={css.shape} value={how.shape} options={[{ value: 'usual', label: usualShape(project, paper, scripts, open) }, ...SHAPES]} onChange={(shape) => change({ shape })} /></span>
            <span>Pauses up to <NumberField label="Longest pause that stays" value={how.maxPause} min={0.1} max={5} step={0.1} unit="s" onChange={(maxPause) => change({ maxPause })} /></span>
            <Toggle checked={how.stumbles} onChange={(stumbles) => change({ stumbles })} label={'Leave out "um" and doubled words'} />
            <Toggle checked={how.captions} onChange={(captions) => change({ captions })} label="Add captions" />
          </div>
          <Button onClick={close}>Close</Button>
          <Button variant="primary" disabled={!used.length || Boolean(work)} title={used.length ? undefined : 'Choose a line first'} onClick={make}>Make the timeline</Button>
        </>
      }
    >
      <div className={css.top}>
        <Select label="Length" className={css.length} value={how.length} options={LENGTHS} onChange={(length) => change({ length })} />
        <Button icon={<ListChecks size={14} />} disabled={!lines || Boolean(work)} title={`By simple rules, for free: ${limit ? 'whole stretches that say the most, going by their wording' : 'everything that was said, without repeats and false starts'}`} onClick={() => suggest()}>Suggest a first cut</Button>
        {ready ? (
          <>
            <Input value={wish} aria-label="What the video should be about" placeholder="What should it be about, and for whom?" onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !work && lines) void askClaude(); }} />
            {work === 'claude' ? <Button onClick={() => stop.current?.abort()}>Stop</Button> : <ClaudeButton disabled={!lines || Boolean(work)} cost={() => choosePrice({ letters, lines, footage: footage.length, seconds: limit })} onClick={() => void askClaude()}>Let Claude choose</ClaudeButton>}
          </>
        ) : <p>Rules go by how it is worded. Claude reads for the meaning. <Button size="sm" icon={<KeyRound size={13} />} onClick={() => openSettings('keys')}>Connect Claude</Button></p>}
      </div>
      <div className={css.desk} inert={work === 'claude'}>
        <Said
          scripts={scripts} paper={paper} colors={colors} after={after} reading={work === 'words'} onWrite={choose} onRecordings={() => void addRecordings()} onForget={(id) => setFiles((f) => ({ ...f, recordings: f.recordings.filter((r) => r !== id) }))}
          notice={scripts.length + files.footage.length > 0 && (unread.length > 0 || !lines) && (
            <p className={css.notice}>
              <span>{work === 'words' ? 'Listening. This can take a while; the lines appear here.' : !unread.length ? 'Nobody says anything in these files. They can be cut to a song instead.' : `What is said in ${unread.length === 1 ? `"${unread[0]!.asset.name}"` : plural(unread.length, 'recording')} has not been read yet.`}</span>
              {!lines && work !== 'words' && <Button size="sm" variant="ghost" title="For films in which nobody speaks: every cut on the beat of a song" onClick={cutToMusic}>Cut to music instead</Button>}
              {unread.length > 0 && <Button size="sm" busy={work === 'words'} disabled={Boolean(work)} onClick={() => void read()}>Read what is said</Button>}
            </p>
          )}
        />
        <Cut
          paper={paper} rows={rows} colors={colors} seconds={seconds} after={after} footage={footage} back={back} forth={forth}
          onAfter={setAfter} onWrite={write} onSuggest={lines ? () => suggest() : null} onListen={() => hear(heard.map(({ assetId, ...line }) => ({ ...line, asset: assets[assetId]! })))}
          onFootage={() => void addFootage()} onForget={(id) => setFiles((f) => ({ ...f, footage: f.footage.filter((x) => x !== id) }))}
          note={work === 'claude' ? <p className={css.notice} data-ai><Spinner size={12} /><span>Claude is reading {plural(lines, 'line')}</span></p>
            : note && <p className={css.notice} data-ai={note.ai}>{note.ai && <Sparkles size={13} />}<span>{note.text}</span><IconButton size="sm" label="Hide this" icon={<X size={12} />} onClick={() => setNote(null)} /></p>}
        />
      </div>
    </Dialog>
  );
}
