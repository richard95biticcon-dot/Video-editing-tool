/** What to write beside every video of the project when it is posted or runs as an ad. Opened with `openPosting` from anywhere. */
import { allClips, exactFps, runsAsAd, sequenceDuration, timelinesOf, type Project, type Sequence } from '@cutroom/core';
import { useMemo } from 'react';
import type { PostPlace } from '../kit';
import { clock, plural } from '../lib/format';
import { inOrder, shortNames } from '../lib/names';
import { PagedDialog } from '../settings/PagedDialog';
import { run, useProject } from '../state/project';
import { AD_PLACES } from '../studios/ads/craft/post';
import { usePoster } from '../studios/ads/media/posters';
import { AdPosts } from '../studios/ads/steps/AdPosts';
import { Segmented } from '../ui';
import { PLACES } from './drafts';
import { PostTexts } from './PostTexts';
import css from './posting.module.css';
import { closePosting, openPosting, usePosting } from './store';

export function PostingHost() {
  const id = usePosting((s) => s.sequenceId);
  const open = useProject((p) => (id ? p.sequences[id] : undefined));
  return open ? <PostingDialog seq={open} /> : null;
}

const USES = [{ value: 'post', label: 'A post' }, { value: 'ad', label: 'An ad' }];
/** An ad keeps the texts it had as a post, and the other way round, so only those that count now are counted. */
const writtenFor = ({ posts = {} }: Sequence, places: readonly PostPlace[]): number => places.filter(({ id }) => posts[id]?.text.trim() || posts[id]?.title.trim()).length;
/** Built in the Ads studio, where a text belongs to a script and goes to all ads made from it. */
const fromScript = ({ ad }: Project, { id }: Sequence): boolean => ad.variants.some((v) => v.sequenceId === id);

function PostingDialog({ seq }: { seq: Sequence }) {
  const project = useProject((p) => p);
  const videos = useMemo(() => timelinesOf(project, seq.id).filter((s) => s.id === seq.id || allClips(s).length > 0).sort((a, b) => inOrder(a.name, b.name)), [project, seq.id]);
  const short = shortNames(videos.map((s) => s.name));
  const ad = runsAsAd(project, seq);
  const [ads, posts] = [videos.filter((s) => runsAsAd(project, s)), videos.filter((s) => !runsAsAd(project, s))];
  const both = ads.length > 0 && posts.length > 0;
  const list = (title: string, some: Sequence[]) => some.length > 0 && <div>{both && <h3>{title}</h3>}{some.map((s) => <Video key={s.id} seq={s} name={short[videos.indexOf(s)]!} written={writtenFor(s, runsAsAd(project, s) ? AD_PLACES : PLACES)} on={s.id === seq.id} />)}</div>;
  return (
    <PagedDialog title="Texts for the post" width={860} page={seq.id} onClose={closePosting} list={<>{list('Posts', posts)}{list('Ads', ads)}</>}>
      <header className={css.head}>
        <h3 title={seq.name}>{seq.name}</h3>
        {!fromScript(project, seq) && <Segmented label="Runs as" value={ad ? 'ad' : 'post'} options={USES} onChange={(use) => run('set_sequence', { sequenceId: seq.id, runsAs: use as 'ad' | 'post' })} />}
      </header>
      {fromScript(project, seq) ? <AdPosts seq={seq} /> : <PostTexts seq={seq} all={(ad ? ads : posts).filter((s) => !fromScript(project, s))} what={ad ? 'ads' : 'posts'} />}
    </PagedDialog>
  );
}

function Video({ seq, name, written, on }: { seq: Sequence; name: string; written: number; on: boolean }) {
  const poster = usePoster(seq.id, seq.tracks);
  return (
    <button type="button" className={css.video} aria-current={on || undefined} title={seq.name} onClick={() => openPosting(seq.id)}>
      <span className={css.picture}><span data-wide={seq.width > seq.height || undefined} style={{ aspectRatio: `${seq.width} / ${seq.height}` }}>{poster && <img src={poster} alt="" />}</span></span>
      <span><span>{name}</span><small data-written={written > 0 || undefined}>{written ? plural(written, 'text') : 'No text yet'} · {clock(sequenceDuration(seq) / exactFps(seq.fps))}</small></span>
    </button>
  );
}
