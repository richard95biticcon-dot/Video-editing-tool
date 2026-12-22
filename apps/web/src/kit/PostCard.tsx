/** The text beside a video, for one place where it is posted: read, changed, counted and copied. */
import type { Sequence } from '@cutroom/core';
import { Check, Copy, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cx } from '../lib/format';
import { toast } from '../state/app';
import { endLive, liveEdit } from '../state/project';
import { IconButton, Input, TextArea } from '../ui';
import css from './kit.module.css';

export interface PostPlace {
  /** The key in `sequence.posts`. */
  id: string;
  name: string;
  /** The most characters it takes. */
  most: number;
  /** The most characters of the title, where there is one. */
  title?: number;
  /** What the two fields are called there. */
  fields?: { title: string; text: string };
  /** How many characters are seen before the rest is folded away. */
  shows?: number;
  /** What works there. */
  tip?: string;
}

export function PostCard({ seq, place, onRemove }: { seq: Sequence; place: PostPlace; onRemove?: () => void }) {
  const post = seq.posts?.[place.id] ?? { title: '', text: '' };
  const change = (fields: Partial<typeof post>) => liveEdit(`post ${seq.id} ${place.id}`, [{ name: 'set_sequence', input: { sequenceId: seq.id, posts: { [place.id]: { ...post, ...fields } } } }]);
  const { title, text } = place.fields ?? { title: 'Title', text: 'Text' };
  const side = <Side text={post.text} most={place.most} shows={place.shows} label={`${place.name}, ${text.toLowerCase()}`} />;
  return (
    <section className={css.post} aria-label={place.name}>
      <header>
        <h3>{place.name}</h3>
        {!place.title && side}
        {onRemove && <IconButton size="sm" label={`Leave ${place.name} out`} icon={<X size={13} />} onClick={onRemove} />}
      </header>
      {place.title && (
        <>
          <header><span>{title}</span><Side text={post.title} most={place.title} label={`${place.name}, ${title.toLowerCase()}`} /></header>
          <Input aria-label={`${place.name} ${title.toLowerCase()}`} value={post.title} maxLength={200} onChange={(e) => change({ title: e.target.value })} onBlur={endLive} />
          <header><span>{text}</span>{side}</header>
        </>
      )}
      <TextArea aria-label={`${place.name} ${text.toLowerCase()}`} placeholder={place.tip ?? text} rows={4} value={post.text} maxLength={5000} onChange={(e) => change({ text: e.target.value })} onBlur={endLive} />
    </section>
  );
}

/** How long it is, and a button to copy it. Each field on its own, because that is how they are pasted. */
function Side({ text, most, shows, label }: { text: string; most: number; shows?: number | undefined; label: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = () => void navigator.clipboard.writeText(text).then(() => {
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1600);
  }, () => void toast('Your browser did not let us copy it.', { tone: 'error', detail: text }));
  const { length } = text;
  const count = length > most * 0.8 ? `${length} of ${most}` : shows && length > shows ? `${length}, the first ${shows} show` : length || '';
  return (
    <>
      <small className={cx(length > most && css.over)}>{count}</small>
      <IconButton size="sm" label={copied ? 'Copied' : 'Copy'} aria-label={`Copy ${label}`} icon={copied ? <Check size={13} /> : <Copy size={13} />} disabled={!text.trim()} onClick={copy} />
    </>
  );
}
