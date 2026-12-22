import type { Sequence } from '@cutroom/core';
import { Check, Copy, Plus, Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { cx } from '../../lib/format';
import { hasKey, openSettings, useApp } from '../../state/app';
import { endLive, getProject, liveEdit, useProject } from '../../state/project';
import { Button, IconButton, Input, Menu, TextArea } from '../../ui';
import { madeClips } from './made';
import { PLACES, type Post } from './posts';
import css from './review.module.css';
import { useWriting, writePosts } from './writing';

/** Where this person posts. The same for every project on this computer. */
const usePlaces = create<{ ids: string[] }>()(persist(() => ({ ids: ['tiktok', 'instagram', 'youtube'] }), { name: 'cutroom.places', version: 1 }));

export function PostTexts({ seq }: { seq: Sequence }) {
  const ids = usePlaces((s) => s.ids);
  const writing = useWriting((s) => s.ids.includes(seq.id));
  const busy = useWriting((s) => s.ids.length > 0);
  const candidates = useProject((p) => p.clip.candidates);
  const sequences = useProject((p) => p.sequences);
  const all = useMemo(() => madeClips(getProject()).map((m) => m.sequence.id), [candidates, sequences]);
  const claude = useApp((s) => !!s.settings && hasKey('anthropic'));
  const shown = PLACES.filter((p) => ids.includes(p.id));
  const others = PLACES.filter((p) => !ids.includes(p.id));
  const written = shown.some((p) => seq.posts?.[p.id]?.text);
  return (
    <div className={css.posts}>
      <Button variant={claude ? 'ai' : 'secondary'} block busy={writing} disabled={!shown.length} icon={claude ? <Sparkles size={14} /> : undefined} onClick={() => void writePosts([seq.id], ids)}>
        {writing ? 'Writing' : claude ? (written ? 'Write others' : 'Write them with Claude') : written ? 'Draft again from the clip' : 'Draft from the clip'}
      </Button>
      {all.length > 1 && <Button size="sm" variant="ghost" className={css.all} disabled={busy || !shown.length} onClick={() => void writePosts(all, ids)}>{claude ? 'Write' : 'Draft'} them for all {all.length} clips</Button>}
      {!claude && <p className={css.hint}>Drafts are put together from the clip's own lines. <button type="button" onClick={() => openSettings('keys')}>Add a Claude key</button> to have them written for each app.</p>}
      {shown.map((place) => <Card key={place.id} seq={seq} place={place} onRemove={() => usePlaces.setState({ ids: ids.filter((id) => id !== place.id) })} />)}
      {others.length > 0 && <Menu trigger={<Button size="sm" variant="ghost" icon={<Plus size={13} />}>Another app</Button>} entries={others.map((p) => ({ label: p.name, run: () => usePlaces.setState({ ids: [...ids, p.id] }) }))} />}
    </div>
  );
}

function Card({ seq, place, onRemove }: { seq: Sequence; place: (typeof PLACES)[number]; onRemove: () => void }) {
  const [copied, setCopied] = useState(false);
  const post = seq.posts?.[place.id] ?? { title: '', text: '' };
  const change = (fields: Partial<Post>) => liveEdit(`post ${seq.id} ${place.id}`, [{ name: 'set_sequence', input: { sequenceId: seq.id, posts: { [place.id]: { ...post, ...fields } } } }]);
  const over = post.text.length > place.most;
  const copy = () => {
    void navigator.clipboard.writeText([place.title && post.title, post.text].filter(Boolean).join('\n\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  return (
    <section className={css.post} aria-label={place.name}>
      <header>
        <h3>{place.name}</h3>
        <small className={cx(over && css.over)}>{post.text.length > place.most * 0.8 ? `${post.text.length} of ${place.most}` : post.text.length || ''}</small>
        <IconButton size="sm" label={copied ? 'Copied' : 'Copy'} icon={copied ? <Check size={13} /> : <Copy size={13} />} disabled={!post.text && !post.title} onClick={copy} />
        <IconButton size="sm" label={`Leave ${place.name} out`} icon={<X size={13} />} onClick={onRemove} />
      </header>
      {place.title && <Input aria-label={`${place.name} title`} placeholder="Title" value={post.title} maxLength={place.title} onChange={(e) => change({ title: e.target.value })} onBlur={endLive} />}
      <TextArea aria-label={`${place.name} text`} placeholder="Text" rows={4} value={post.text} maxLength={5000} onChange={(e) => change({ text: e.target.value })} onBlur={endLive} />
    </section>
  );
}
