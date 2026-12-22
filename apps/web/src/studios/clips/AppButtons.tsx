import { Bookmark, Camera, CirclePlus, Clapperboard, Heart, House, MessageCircle, MoreHorizontal, Repeat2, Search, Send, Share2, SquarePlay, SquarePlus, ThumbsDown, ThumbsUp, User } from 'lucide-react';
import css from './screen.module.css';

export type AppId = 'tiktok' | 'instagram' | 'youtube';

export const APPS: { id: AppId; name: string }[] = [{ id: 'tiktok', name: 'TikTok' }, { id: 'instagram', name: 'Reels' }, { id: 'youtube', name: 'Shorts' }];

/** Roughly what each app draws over a video. Hidden from screen readers: it is only there to show what gets covered. */
export function AppButtons({ app, text }: { app: AppId; text: string }) {
  const full = { fill: 'currentColor', strokeWidth: 0 };
  return (
    <div className={css.app} aria-hidden>
      {app === 'tiktok' && <div className={css.tabs}><span>Following</span>For you</div>}
      {app === 'instagram' && <div className={css.tabs} data-spread>Reels<Camera /></div>}
      {app === 'youtube' && <div className={css.tabs} data-spread>Shorts<Search /></div>}
      <div className={css.rail}>
        {app === 'tiktok' && <><i className={css.face} /><span><Heart {...full} />24K</span><span><MessageCircle {...full} />310</span><span><Bookmark {...full} />1.8K</span><span><Share2 />420</span></>}
        {app === 'instagram' && <><span><Heart />24K</span><span><MessageCircle />310</span><span><Repeat2 />95</span><span><Send />420</span><MoreHorizontal /></>}
        {app === 'youtube' && <><span><ThumbsUp {...full} />24K</span><span><ThumbsDown {...full} />No</span><span><MessageCircle {...full} />310</span><span><Share2 />Share</span><span><Repeat2 />Remix</span></>}
      </div>
      <div className={css.words}>
        <b>{app !== 'tiktok' && <i className={css.face} />}@yourname</b>
        <p>{text}</p>
      </div>
      <div className={css.foot}>
        <House {...(app === 'tiktok' ? full : {})} />{app === 'tiktok' ? <Search /> : app === 'instagram' ? <Search /> : <SquarePlay />}{app === 'youtube' ? <CirclePlus /> : <SquarePlus />}{app === 'instagram' ? <Clapperboard /> : <MessageCircle />}<User />
      </div>
    </div>
  );
}
