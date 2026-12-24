import { clipEnd, exactFps, shownWords, wordsText, type Bleep, type Clip, type Track } from '@cutroom/core';
import { Merge, Plus, Trash2 } from 'lucide-react';
import { memo, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { clock, plural } from '../../../lib/format';
import { toast } from '../../../state/app';
import { endLive, getSequence, liveEdit, redo, resetGesture, run, select, undo, useProject, useProjectStore, useSequence } from '../../../state/project';
import { seek, useTransport } from '../../../state/transport';
import { Button, IconButton, NumberField, TextArea } from '../../../ui';
import { lastAtOrBelow } from '../transcript/text';
import { addCaption, useNewCaption } from './add';
import css from './captions.module.css';
import { EmojiPick } from './EmojiPick';

/** All captions with their times. The one that is selected on the timeline is open for editing here, and the other way round. */
export function CaptionList({ track }: { track: Track }) {
  const { clips } = track;
  const fps = useSequence((s) => exactFps(s.fps));
  const bleep = useProject((p) => p.bleep);
  const open = useProjectStore((s) => (s.selection.length === 1 ? s.selection[0] : null));
  const now = useTransport((s) => {
    const clip = clips[lastAtOrBelow(clips, s.frame, (c) => c.start)];
    return clip && clipEnd(clip) > s.frame ? clip.id : null;
  });
  const list = useRef<HTMLOListElement>(null);
  /** The caption whose text should get the keyboard once it is open. Selecting one on the timeline must not steal it. */
  const typing = useRef<{ id: string; at: Focus } | null>(null);
  const waiting = useNewCaption((s) => s.id);
  if (waiting) typing.current = { id: waiting, at: 'all' };
  useEffect(() => {
    if (waiting && waiting === open) useNewCaption.setState({ id: null });
  }, [waiting, open]);
  useEffect(() => {
    list.current?.querySelector(`[data-id="${open ?? now}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, now]);

  const show = (clip: Clip | undefined, at: 'start' | 'end' = 'end') => {
    if (!clip) return;
    typing.current = { id: clip.id, at };
    select([clip.id]);
    seek(clip.start);
  };
  return (
    <>
      <div className={css.count}>
        <p>{plural(clips.length, 'caption')}. Enter splits one at the cursor, an emptied one is taken out.</p>
        <Button size="sm" icon={<Plus size={13} />} title="A caption with your own words at the playhead, for a line that was missed" onClick={() => void addCaption()}>Write one</Button>
      </div>
      <ol ref={list} className={css.list}>
        {clips.map((clip, i) => clip.id === open
          ? <Open key={clip.id} clip={clip} previous={clips[i - 1]} next={clips[i + 1]} fps={fps} focus={typing.current?.id === clip.id ? typing.current.at : null} onShow={show} />
          : <Line key={clip.id} clip={clip} fps={fps} bleep={bleep} on={clip.id === now} onOpen={show} />)}
      </ol>
    </>
  );
}

const Line = memo(function Line({ clip, fps, bleep, on, onOpen }: { clip: Clip; fps: number; bleep: Bleep | undefined; on: boolean; onOpen: (clip: Clip) => void }) {
  return (
    <li data-id={clip.id} data-now={on || undefined}>
      <button type="button" className={css.line} onClick={() => onOpen(clip)}>
        <time>{clock(Math.floor(clip.start / fps))}</time>
        <span>{shownWords(clip.caption!.words, bleep).map((w, i) => <span key={i} data-strong={w.emphasis} data-unsure={w.unsure}>{w.emoji}{w.emoji && ' '}{w.text} </span>)}</span>
      </button>
    </li>
  );
}, (a, b) => a.clip === b.clip && a.on === b.on && a.fps === b.fps && a.bleep === b.bleep);

/** Where the cursor goes in a caption that is opened. In a new one the words are there to be typed over. */
type Focus = 'start' | 'end' | 'all';

function Open({ clip, previous, next, fps, focus, onShow }: { clip: Clip; previous: Clip | undefined; next: Clip | undefined; fps: number; focus: Focus | null; onShow: (clip: Clip | undefined, at?: 'start' | 'end') => void }) {
  const text = wordsText(clip.caption!.words);
  const [draft, setDraft] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!focus || !box.current) return;
    box.current.focus({ preventScroll: true });
    const { length } = box.current.value;
    box.current.setSelectionRange(focus === 'end' ? length : 0, focus === 'start' ? 0 : length);
  }, [clip.id]);
  const emptied = draft !== null && !draft.trim();
  const write = (value: string) => {
    setDraft(value);
    if (value.trim()) liveEdit(`caption words ${clip.id}`, [{ name: 'edit_caption', input: { clipId: clip.id, text: value.replace(/\s+/g, ' ').trim() } }]);
    // Other words may follow. If none do, one undo brings all of the old ones back.
    else resetGesture();
  };
  const finish = () => {
    endLive();
    setDraft(null);
  };
  /** A caption without words is one that nobody wants to see. */
  const takeOut = (then?: Clip) => {
    finish();
    if (!run('delete_clips', { clipIds: [clip.id], ripple: 'none' })) return;
    toast(`The caption "${text.length > 50 ? `${text.slice(0, 49)}…` : text}" was taken out.`, { action: { label: 'Undo', run: undo } });
    if (then) onShow(then);
  };
  const track = () => getSequence().tracks.find((t) => t.clips.some((c) => c.id === clip.id));
  const join = (first: Clip, second: Clip) => {
    finish();
    if (run('merge_captions', { clipIds: [first.id, second.id] })) onShow(track()?.clips.find((c) => c.id === first.id) ?? first);
  };
  const split = (cursor: number) => {
    finish();
    const before = (draft ?? text).slice(0, cursor).trim().split(/\s+/).filter(Boolean).length;
    const word = getSequence().tracks.flatMap((t) => t.clips).find((c) => c.id === clip.id)?.caption?.words[before];
    if (!before || !word) return onShow(next);
    const at = clip.start + Math.round(word.start * fps);
    if (run('split_clip', { at: at / fps, clipIds: [clip.id] })) onShow(track()?.clips.find((c) => c.start === at), 'start');
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const { selectionStart, selectionEnd } = e.currentTarget;
    // Until something is typed there is nothing for the browser to undo, so the last edit is what is meant.
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && draft === null) (e.shiftKey ? redo : undo)();
    // The key that emptied it may still be held down, and must not go on in the caption before.
    else if (emptied && (e.key === 'Enter' || e.key === 'Backspace')) {
      if (!e.repeat) takeOut(e.key === 'Enter' ? next : previous);
    } else if (e.key === 'Enter') split(selectionStart);
    else if (e.key === 'Backspace' && previous && selectionStart === 0 && selectionEnd === 0) join(previous, clip);
    else if (e.key === 'Escape') e.currentTarget.blur();
    else return;
    e.preventDefault();
  };
  /** A time beyond the other end means another moment, whichever of the two is typed first: it goes there as long as it is. */
  const time = (edge: 'start' | 'end', seconds: number) => {
    const [from, to] = [clip.start / fps, clipEnd(clip) / fps];
    if (edge === 'start' ? seconds < to : seconds > from) run('trim_clip', { clipId: clip.id, [edge]: seconds, ripple: 'none' });
    else run('move_clips', { clipIds: [clip.id], to: edge === 'start' ? seconds : Math.max(0, seconds - (to - from)) });
  };
  return (
    <li data-id={clip.id} className={css.open}>
      <TextArea ref={box} rows={2} aria-label="Text of this caption" value={draft ?? text} onChange={(e) => write(e.target.value)} onBlur={() => (emptied ? takeOut() : finish())} onKeyDown={onKeyDown} />
      <div>
        <NumberField label="Starts at" value={clip.start / fps} min={0} step={0.1} digits={2} unit="s" onChange={(s) => time('start', s)} />
        <NumberField label="Ends at" value={clipEnd(clip) / fps} min={0} step={0.1} digits={2} unit="s" onChange={(s) => time('end', s)} />
        <EmojiPick clip={clip} />
        <IconButton size="sm" label="Join with the next caption" icon={<Merge size={13} />} disabled={!next} onClick={() => next && join(clip, next)} />
        <IconButton size="sm" label="Delete this caption" icon={<Trash2 size={13} />} onClick={() => run('delete_clips', { clipIds: [clip.id], ripple: 'none' }) && onShow(next ?? previous)} />
      </div>
    </li>
  );
}
