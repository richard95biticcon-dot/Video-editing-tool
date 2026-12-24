import { runsAsAd, type Sequence } from '@cutroom/core';
import { CopyCheck, ListPlus, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { ClaudeButton, PostCard } from '../kit';
import { allOf } from '../lib/format';
import { hasKey, openSettings, useApp } from '../state/app';
import { useProject, useProjectStore } from '../state/project';
import { Button, Menu } from '../ui';
import { chaptersIn } from './drafts';
import css from './posting.module.css';
import { usePlaces, usePosting } from './store';
import { othersLike } from './subject';
import { addChapters, chaptersToAdd, copyPosts, postsPrice, useWriting, writePosts } from './writing';

/** A window starts at its top, so this comes after that. */
const intoView = (card: HTMLElement | null): void => void requestAnimationFrame(() => card?.scrollIntoView({ block: 'center' }));

/** The texts beside one video, a card for every place. `all`: the videos that can be written about in one go, called `what`. */
export function PostTexts({ seq, all, what }: { seq: Sequence; all: readonly Sequence[]; what: string }) {
  const project = useProject((p) => p);
  const transcripts = useProjectStore((s) => s.transcripts);
  const { places, others, choose } = usePlaces(project, seq);
  const wanted = usePosting((s) => s.place);
  const writing = useWriting((s) => s.ids.includes(seq.id));
  const busy = useWriting((s) => s.ids.length > 0);
  const claude = useApp((s) => !!s.settings && hasKey('anthropic'));
  const ad = runsAsAd(project, seq);
  const textOf = ({ posts }: Sequence) => JSON.stringify(places.map((p) => posts?.[p.id] ?? null));
  const written = places.some((p) => seq.posts?.[p.id]?.text.trim());
  const like = useMemo(() => (written ? othersLike(project, seq, all, transcripts) : []), [project, seq, all, transcripts, written]);
  const lacking = like.filter((s) => textOf(s) !== textOf(seq));
  const forAll = { size: 'sm', variant: 'ghost', className: css.all, disabled: busy || !places.length, onClick: () => void writePosts(all.map((s) => s.id)) } as const;
  const theOthers = `them for ${allOf(all.length)} ${what}`;
  return (
    <div className={css.posts}>
      {claude
        ? <ClaudeButton block busy={writing} disabled={!places.length} cost={() => (places.length ? postsPrice([seq.id]) : 0)} onClick={() => void writePosts([seq.id])}>{writing ? 'Writing' : written ? 'Write others' : 'Write them with Claude'}</ClaudeButton>
        : <Button block busy={writing} disabled={!places.length} onClick={() => void writePosts([seq.id])}>{writing ? 'Writing' : written ? 'Draft again from the video' : 'Draft from the video'}</Button>}
      {lacking.length > 0 && <Button size="sm" icon={<CopyCheck size={13} />} title={lacking.map((s) => s.name).join(', ')} onClick={() => copyPosts(seq, lacking)}>Use these for {lacking.length > 1 ? `the ${lacking.length} other versions` : `"${lacking[0]!.name}" too`}</Button>}
      {all.length > 1 && (claude
        ? <ClaudeButton cost={() => (places.length ? postsPrice(all.map((s) => s.id)) : 0)} {...forAll}>Write {theOthers}</ClaudeButton>
        : <Button {...forAll}>Draft {theOthers}</Button>)}
      {!claude && <p className={css.hint}>Drafts are put together from the video's own words. <button type="button" onClick={() => openSettings('keys')}>Add a Claude key</button> to have them written for each app.</p>}
      {places.map((place) => {
        const list = chaptersToAdd(seq, place);
        return (
          <div key={place.id} ref={place.id === wanted ? intoView : undefined} className={css.place}>
            <PostCard seq={seq} place={place} onRemove={() => choose(places.flatMap((p) => (p.id === place.id ? [] : [p.id])))} />
            {list && !ad && <Button size="sm" variant="ghost" icon={<ListPlus size={13} />} title={list} onClick={() => addChapters(seq, place, list)}>{chaptersIn(seq.posts?.[place.id]?.text ?? '') ? 'Bring its chapters up to date' : 'Add the chapters'}</Button>}
          </div>
        );
      })}
      {others.length > 0 && <Menu trigger={<Button size="sm" variant="ghost" icon={<Plus size={13} />}>Another {ad ? 'place' : 'app'}</Button>} entries={others.map((p) => ({ label: p.name, run: () => choose([...places.map((x) => x.id), p.id]) }))} />}
    </div>
  );
}
