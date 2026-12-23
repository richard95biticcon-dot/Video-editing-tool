import { exactFps, retimeWords, wordsText } from '@cutroom/core';
import { Check, KeyRound, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { clock, money, plural } from '../../../lib/format';
import { openSettings, showError, toast, useApp } from '../../../state/app';
import { getProject, getSequence, run, undo, useSequence } from '../../../state/project';
import { Button, Dialog, Field, Input, Spinner } from '../../../ui';
import { asEdit, goOver, namesIn, roughCost, type Suggestion, type Wants } from './suggest';
import css from './goOver.module.css';
import { captionTrack } from './lines';

const useGoOver = create<{ open: boolean; wants: Wants }>(() => ({ open: false, wants: { correct: true, strong: true, emoji: false, shorter: false } }));

/** Claude's suggestions for all captions, to be looked through before any of them counts. */
export const openGoOver = (): void => {
  if (!captionTrack(getSequence())?.clips.length) return void toast('There are no captions yet.', { detail: 'Write them first, in the Captions panel.' });
  useGoOver.setState({ open: true });
};
const close = () => useGoOver.setState({ open: false });

export const GoOverHost = () => (useGoOver((s) => s.open) ? <GoOver /> : null);

const JOBS: { id: keyof Wants; label: string; about: string }[] = [
  { id: 'correct', label: 'What was misheard', about: 'Names, numbers and words that make no sense where they stand. Corrections are remembered.' },
  { id: 'strong', label: 'Strong words', about: 'The words that carry the video, in the accent colour' },
  { id: 'emoji', label: 'Emoji', about: 'At most one in every four captions' },
  { id: 'shorter', label: 'Shorter', about: 'Leaves out filler and repetition, for captions that are hard to read in their time. Nothing is cut from the sound.' },
];

function GoOver() {
  const clips = useSequence((s) => captionTrack(s)?.clips) ?? [];
  const fps = useSequence((s) => exactFps(s.fps));
  const wants = useGoOver((s) => s.wants);
  const claude = useApp((s) => s.settings?.providers.some((p) => p.id === 'anthropic' && p.hasKey) ?? false);
  const cost = useApp((s) => roughCost(clips.length, s.settings?.claudeModel));
  const [wish, setWish] = useState('');
  const [found, setFound] = useState<ReadonlyMap<string, Suggestion> | null>(null);
  const [without, setWithout] = useState<ReadonlySet<string>>(new Set());
  const [reading, setReading] = useState(false);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);

  const nothing = !Object.values(wants).some(Boolean);
  const read = async () => {
    if (reading || nothing) return;
    const mine = (stop.current = new AbortController());
    setReading(true);
    setFound(new Map());
    setWithout(new Set());
    try {
      const onFound = (some: Suggestion[]) => setFound((now) => new Map([...(now ?? []), ...some.map((s) => [s.clip.id, s] as const)]));
      await goOver({ clips, fps, wants, names: namesIn(getProject()), wish: wish.trim(), signal: mine.signal, onFound });
    } catch (error) {
      if (!mine.signal.aborted) showError(error, 'Claude could not read the captions.');
    }
    if (stop.current === mine) setReading(false);
  };

  const list = clips.flatMap((clip) => found?.get(clip.id) ?? []);
  const chosen = list.filter((s) => !without.has(s.clip.id));
  const flip = (id: string) => setWithout((now) => new Set(now.has(id) ? [...now].filter((other) => other !== id) : [...now, id]));
  const change = () => {
    const done = run('edit_captions', asEdit(chosen));
    if (!done) return;
    close();
    toast(`${plural(done.output.changed, 'caption')} changed.`, { tone: 'ai', action: { label: 'Undo', run: undo } });
  };

  return (
    <Dialog
      open onClose={close} width={680} title="Go over the captions" about={`Claude reads all ${clips.length} and suggests changes. None of them counts before you take it over.`}
      footer={
        <>
          <p className={css.total}>{list.length > 0 && <><b>{chosen.length}</b> of {plural(list.length, 'suggestion')} chosen</>}</p>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" disabled={!chosen.length || reading} onClick={change}>{chosen.length ? `Change ${plural(chosen.length, 'caption')}` : 'Change them'}</Button>
        </>
      }
    >
      <div className={css.jobs} role="group" aria-label="What to look for">
        {JOBS.map(({ id, label, about }) => (
          <button key={id} type="button" title={about} aria-pressed={wants[id]} disabled={reading} onClick={() => useGoOver.setState({ wants: { ...wants, [id]: !wants[id] } })}>
            <i>{wants[id] && <Check size={11} strokeWidth={3} />}</i>{label}
          </button>
        ))}
      </div>
      {claude ? (
        <Field label="What it should know, if anything">
          {(id) => (
            <div className={css.ask}>
              <Input id={id} value={wish} placeholder="The guest is called Siobhan Byrne" onChange={(e) => setWish(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void read()} />
              {reading ? <Button onClick={() => stop.current?.abort()}><Spinner size={12} /> Reading. Stop</Button>
                : <Button variant="ai" icon={<Sparkles size={14} />} disabled={nothing} title={nothing ? 'Choose what to look for first' : `Roughly ${money(cost)} with your Claude key`} onClick={() => void read()}>Let Claude read them, about {money(cost)}</Button>}
            </div>
          )}
        </Field>
      ) : (
        <div className={css.notice}>
          <p>Claude has to be connected for this. Without it, the menu of the Captions panel picks out strong words and adds emoji by simple rules.</p>
          <Button size="sm" icon={<KeyRound size={13} />} onClick={() => openSettings('keys')}>Connect Claude</Button>
        </div>
      )}
      {found && !reading && !list.length && <p className={css.none}>Nothing to change was found.</p>}
      <ul className={css.list}>
        {list.map((s) => <Line key={s.clip.id} suggestion={s} at={s.clip.start / fps} on={!without.has(s.clip.id)} onClick={() => flip(s.clip.id)} />)}
      </ul>
    </Dialog>
  );
}

function Line({ suggestion: { clip, said, short, strong, emoji, why }, at, on, onClick }: { suggestion: Suggestion; at: number; on: boolean; onClick: () => void }) {
  const before = wordsText(clip.caption!.words);
  const words = retimeWords(clip.caption!.words, short ?? said ?? before);
  const picture = emoji ?? words.find((w) => w.emoji)?.emoji;
  return (
    <li>
      <button type="button" aria-pressed={on} onClick={onClick}>
        <i>{on && <Check size={11} strokeWidth={3} />}</i>
        <time>{clock(at)}</time>
        <span>
          {(said || short) && <del>{before}</del>}
          <b>{picture && `${picture} `}{words.map((w, i) => <span key={i} data-strong={(strong.length ? strong.includes(w.text) : w.emphasis) || undefined}>{w.text} </span>)}</b>
          {why && <small>{why}</small>}
        </span>
      </button>
    </li>
  );
}
