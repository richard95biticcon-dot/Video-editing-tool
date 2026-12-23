import type { Sequence } from '@cutroom/core';
import { Plus } from 'lucide-react';
import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ClaudeButton, PostCard } from '../../kit';
import { hasKey, openSettings, useApp } from '../../state/app';
import { getProject, useProject } from '../../state/project';
import { Button, Menu } from '../../ui';
import { madeClips } from './made';
import { PLACES } from './posts';
import css from './review.module.css';
import { postsPrice, useWriting, writePosts } from './writing';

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
  const forAll = { size: 'sm', variant: 'ghost', className: css.all, disabled: busy || !shown.length, onClick: () => void writePosts(all, ids) } as const;
  const theOthers = `them for all ${all.length} clips`;
  return (
    <div className={css.posts}>
      {claude
        ? <ClaudeButton block busy={writing} disabled={!shown.length} cost={() => (shown.length ? postsPrice([seq.id], ids) : 0)} onClick={() => void writePosts([seq.id], ids)}>{writing ? 'Writing' : written ? 'Write others' : 'Write them with Claude'}</ClaudeButton>
        : <Button block busy={writing} disabled={!shown.length} onClick={() => void writePosts([seq.id], ids)}>{writing ? 'Writing' : written ? 'Draft again from the clip' : 'Draft from the clip'}</Button>}
      {all.length > 1 && (claude
        ? <ClaudeButton cost={() => (shown.length ? postsPrice(all, ids) : 0)} {...forAll}>Write {theOthers}</ClaudeButton>
        : <Button {...forAll}>Draft {theOthers}</Button>)}
      {!claude && <p className={css.hint}>Drafts are put together from the clip's own lines. <button type="button" onClick={() => openSettings('keys')}>Add a Claude key</button> to have them written for each app.</p>}
      {shown.map((place) => <PostCard key={place.id} seq={seq} place={place} onRemove={() => usePlaces.setState({ ids: ids.filter((id) => id !== place.id) })} />)}
      {others.length > 0 && <Menu trigger={<Button size="sm" variant="ghost" icon={<Plus size={13} />}>Another app</Button>} entries={others.map((p) => ({ label: p.name, run: () => usePlaces.setState({ ids: [...ids, p.id] }) }))} />}
    </div>
  );
}
