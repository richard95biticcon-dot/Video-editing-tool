import { exactFps, mainTrack, musicOn, sequenceDuration, subtractRanges, type Asset } from '@cutroom/core';
import { KeyRound, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { ensureTranscripts, spokenAssets } from '../../ai/actions';
import { cleanly } from '../../ai/shots';
import { Thumb } from '../../kit';
import { clock, cx } from '../../lib/format';
import { openSettings, showError, toast, useApp } from '../../state/app';
import { getProject, getSequence, run, runTogether, useProject, useProjectStore, useSequence } from '../../state/project';
import { Button, Dialog, Field, Input, NumberField, Segmented, Spinner, Tag } from '../../ui';
import { choose, inTime, kept, lengthOf, livesFromShots, partsOf, ROOM, type Part } from './parts';
import { pick } from './pick';
import css from './shorter.module.css';
import { songFor } from './song';

const useShorter = create<{ open: boolean }>(() => ({ open: false }));

/** A shorter copy of the open sequence, line by line. */
export const openShorter = (): void => {
  if (!sequenceDuration(getSequence())) return void toast('There is nothing to shorten yet.', { detail: 'Put a video on the timeline first.' });
  useShorter.setState({ open: true });
};
const close = () => useShorter.setState({ open: false });

export const ShorterHost = () => (useShorter((s) => s.open) ? <ShorterDialog /> : null);

const LENGTHS = [90, 60, 45, 30, 20, 15, 10, 6];

function ShorterDialog() {
  const project = useProject((p) => p);
  const seq = useSequence((s) => s);
  const transcripts = useProjectStore((s) => s.transcripts);
  const ready = useApp((s) => s.settings?.providers.some((p) => p.id === 'anthropic' && p.hasKey) ?? false);
  const length = sequenceDuration(seq) / exactFps(seq.fps);
  const parts = useMemo(() => partsOf(project, seq, transcripts), [project, seq, transcripts]);
  const offers = LENGTHS.filter((n) => n < length - 0.5).slice(0, 5);
  const [target, setTarget] = useState(() => offers.find((n) => n <= length * 0.7) ?? offers[0] ?? Math.max(1, Math.floor(length / 2)));
  const [keep, setKeep] = useState<Set<string>>(() => choose(parts, target, length));
  const [why, setWhy] = useState('');
  const [wish, setWish] = useState('');
  const [work, setWork] = useState<'words' | 'claude' | null>(null);
  const stop = useRef<AbortController | null>(null);
  const silent = spokenAssets().filter((id) => !transcripts[id]);

  // A new length, or words that have just been read, call for a new choice.
  useEffect(() => {
    setKeep(choose(parts, target, length));
    setWhy('');
  }, [parts, target, length]);
  useEffect(() => () => stop.current?.abort(), []);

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
  const read = () => begin('words', async (signal) => void (await ensureTranscripts(silent, { signal })));
  const askClaude = () => begin('claude', async (signal) => {
    const picked = await pick(parts, target, length, wish.trim(), signal);
    setKeep(picked.keep);
    setWhy(picked.why);
  });

  const left = kept(parts, keep, length);
  const now = lengthOf(left);
  const make = () => {
    let name = '';
    const reel = inTime(project, seq);
    const part = reel && livesFromShots(parts) ? songFor(project, seq, left) : null;
    const ranges = cleanly(subtractRanges([{ start: 0, end: length }], left).filter((r) => r.end - r.start > 0.01));
    const done = runTogether('Shorter version', (how) => {
      ({ name } = run('duplicate_sequence', { name: `${seq.name}, ${Math.round(now)} s` }, how).output);
      if (ranges.length) run('delete_ranges', { ranges }, how);
      // Every shot that goes is up to a frame longer or shorter than its beats, and that adds up.
      const main = mainTrack(getSequence());
      if (!main || main.clips.length < 2 || !reel) return;
      const song = part && musicOn(getProject(), getSequence()).find(({ asset }) => asset.id === part.assetId);
      if (song) run('slip_clip', { clipId: song.clip.id, by: part.by }, how);
      run('snap_cuts_to_beat', { trackId: main.id, within: 0.12 }, how);
    });
    if (!done) return;
    close();
    toast(`"${name}" is open.`, { detail: `${part ? `The song begins ${Math.round(part.by)} seconds in, where it goes with the shots that stayed. ` : ''}"${seq.name}" is as it was.`, tone: 'ok' });
  };

  return (
    <Dialog
      open onClose={close} width={680} title="Shorter version" about={`Makes a copy of "${seq.name}" and leaves the original alone. Click a line to keep it or drop it.`}
      footer={
        <>
          <p className={cx(css.total, now > target + ROOM && css.over)}><b>{now.toFixed(1)} s</b> of {target} s</p>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" disabled={!keep.size || Boolean(work)} onClick={make}>Make it</Button>
        </>
      }
    >
      <div className={css.length}>
        {offers.length > 0 && <Segmented label="Length" value={offers.includes(target) ? String(target) : null} options={offers.map((n) => ({ value: String(n), label: `${n} s` }))} onChange={(v) => setTarget(Number(v))} />}
        <div className={css.seconds}><NumberField label="Length in seconds" value={target} min={1} max={Math.max(1, Math.floor(length))} unit="s" onChange={setTarget} /></div>
        <span>now {clock(length)}</span>
      </div>
      {silent.length > 0 && (
        <div className={css.notice}>
          <p>{parts.some((p) => p.said) ? 'Some of what is said has not been read yet.' : 'What is said has not been read yet, so only shots can be chosen.'}</p>
          <Button size="sm" busy={work === 'words'} onClick={() => void read()}>Read what is said</Button>
        </div>
      )}
      {ready ? (
        <Field label="What must stay, if anything">
          {(id) => (
            <div className={css.ask}>
              <Input id={id} value={wish} placeholder="The price and the guarantee" onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !work && void askClaude()} />
              <Button variant="ai" icon={<Sparkles size={14} />} busy={work === 'claude'} disabled={Boolean(work)} onClick={() => void askClaude()}>Let Claude choose</Button>
            </div>
          )}
        </Field>
      ) : (
        <div className={css.notice}>
          <p>{livesFromShots(parts) ? 'These shots were chosen by simple rules: the first, the last, and different ones between them.' : 'These lines were chosen by simple rules. Claude reads them for their meaning.'}</p>
          <Button size="sm" icon={<KeyRound size={13} />} onClick={() => openSettings('keys')}>Connect Claude</Button>
        </div>
      )}
      {why && <p className={css.why}><Sparkles size={13} /> {why}</p>}
      <ul className={css.parts} aria-busy={work === 'claude'}>
        {parts.map((part) => <Line key={part.id} part={part} film={project.assets[part.shot?.assetId ?? '']} on={keep.has(part.id)} onClick={() => setKeep((s) => flip(s, part.id))} />)}
      </ul>
      {work === 'claude' && <p className={css.busy}><Spinner size={12} /> Reading the lines</p>}
    </Dialog>
  );
}

function flip(set: Set<string>, id: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}

const Line = ({ part, film, on, onClick }: { part: Part; film: Asset | undefined; on: boolean; onClick: () => void }) => (
  <li>
    <button type="button" aria-pressed={on} onClick={onClick}>
      <time>{clock(part.start)}</time>
      <span className={cx(!part.said && css.shot)}>
        {!part.said && film && <Thumb asset={film} at={part.shot!.at} className={css.face} badge={false} scrub={false} />}
        <span>{part.text}</span>
      </span>
      {part.role && <Tag>{part.role}</Tag>}
      <small>{(part.end - part.start).toFixed(1)} s</small>
    </button>
  </li>
);
