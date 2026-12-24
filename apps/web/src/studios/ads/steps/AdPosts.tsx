import type { Sequence } from '@cutroom/core';
import { CopyCheck } from 'lucide-react';
import { useMemo } from 'react';
import { ClaudeButton, PostCard } from '../../../kit';
import { allOf, plural } from '../../../lib/format';
import { openSettings } from '../../../state/app';
import { useProject } from '../../../state/project';
import { Button, Tip } from '../../../ui';
import { placesFor, sharedWith, withoutPosts } from '../craft/post';
import { postsPrice, sharePosts, writePosts } from '../posts';
import { useClaude, useDoing } from '../state';
import css from './variants.module.css';

/** The texts beside one ad, for every platform the ads run on. */
export function AdPosts({ seq }: { seq: Sequence }) {
  const project = useProject((p) => p);
  const { ad, sequences } = project;
  const claude = useClaude();
  const writing = !!useDoing((s) => s.posts);
  const places = placesFor(ad.platforms);
  const written = places.some((p) => seq.posts?.[p.id]?.text.trim());
  const others = useMemo(() => sharedWith(project, seq), [project, seq]);
  // Once this one has a text, the ads of its script should get that and not another.
  const open = useMemo(() => withoutPosts(project).filter((id) => !written || !others.some((o) => o.sequenceId === id)), [project, others, written]);
  const all = open.length === ad.variants.filter((v) => sequences[v.sequenceId]).length;
  const forAll = { size: 'sm', variant: 'ghost', disabled: writing, onClick: () => void writePosts(open) } as const;
  const theOthers = `them for ${all ? `${allOf(open.length)} ads` : `the ${plural(open.length, 'ad')} without any`}`;
  if (!places.length) return <p className={css.hint}>Choose under "Runs on" where the ads will run. Every place takes a text of its own.</p>;
  return (
    <div className={css.posts}>
      {claude
        ? <ClaudeButton block busy={writing} cost={() => postsPrice([seq.id])} onClick={() => void writePosts([seq.id])}>{writing ? 'Writing' : written ? 'Write others' : 'Write them with Claude'}</ClaudeButton>
        : <Button block busy={writing} onClick={() => void writePosts([seq.id])}>{writing ? 'Writing' : written ? 'Draft others' : 'Draft from the facts'}</Button>}
      {written && others.length > 0 && (
        <Tip label="With the same text beside each of them, a test tells you about the hook and nothing else."><Button size="sm" icon={<CopyCheck size={13} />} onClick={() => sharePosts(seq.id)}>Use these for {others.length > 1 ? `the other ${others.length} ads` : 'the other ad'} of this script</Button></Tip>
      )}
      {open.length > (written ? 0 : 1) && (claude ? <ClaudeButton cost={() => postsPrice(open)} {...forAll}>Write {theOthers}</ClaudeButton> : <Button {...forAll}>Draft {theOthers}</Button>)}
      {!claude && <p className={css.hint}>Drafts are put together from the facts about the product. <button type="button" onClick={() => openSettings('keys')}>Add a Claude key</button> to have them written for each place.</p>}
      {places.map((place) => <PostCard key={place.id} seq={seq} place={place} />)}
    </div>
  );
}
