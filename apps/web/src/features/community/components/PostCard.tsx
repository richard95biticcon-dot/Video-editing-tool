import { GraduationCap, Lock, MessageCircle, Pin } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PostSummary } from '@guild/shared/community';
import { cn } from '@/lib/cn.ts';
import { Card, RelativeTime, formatCompactNumber, pluralize } from '@/ui';
import { usePostReaction } from '../api.ts';
import { AuthorAvatar, AuthorName, KindBadge, SpaceGlyph } from './bits.tsx';
import { ReactionBar } from './ReactionBar.tsx';

export interface PostCardProps {
  post: PostSummary;
  /** Hide the space chip when the list is already about one space. */
  hideSpace?: boolean;
  className?: string;
}

/** Where a post's lesson lives in the library. */
export const lessonPath = (lesson: { trackId: string; slug: string }): string => `/learn/${lesson.trackId}/${lesson.slug}`;

/** One post in a feed: who wrote it and where, the title and an excerpt, then reactions and replies. */
export function PostCard({ post, hideSpace = false, className }: PostCardProps) {
  const react = usePostReaction(post.id);
  const href = `/community/post/${post.id}`;

  return (
    <Card as="article" padding="none" className={cn('p-4 sm:p-5', className)} aria-labelledby={`post-${post.id}-title`}>
      <div className="flex items-start gap-3">
        <AuthorAvatar author={post.author} />
        <div className="min-w-0 flex-1">
          <AuthorName author={post.author} />
          <p className="flex flex-wrap items-center gap-x-1.5 text-caption text-muted">
            <RelativeTime date={post.createdAt} />
            {post.edited ? <span>· edited</span> : null}
            {hideSpace ? null : (
              <>
                <span aria-hidden="true">·</span>
                <Link to={`/community/s/${post.space.slug}`} className="inline-flex min-h-6 items-center gap-1 font-medium text-muted hover:text-fg hover:underline">
                  <SpaceGlyph icon={post.space.icon} size="sm" className="size-5 rounded-sm [&>svg]:size-3" />
                  {post.space.name}
                </Link>
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 pt-0.5 text-muted">
          {post.pinned ? (
            <span className="inline-flex items-center gap-1 text-caption font-semibold text-accent-text">
              <Pin className="size-3.5" aria-hidden="true" />
              Pinned
            </span>
          ) : null}
          {post.locked ? <Lock className="size-4" role="img" aria-label="Locked: new comments are closed" /> : null}
        </div>
      </div>

      <div className="mt-3">
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5 empty:hidden">
          <KindBadge kind={post.kind} />
        </div>
        <h2 id={`post-${post.id}-title`} className="text-heading text-fg">
          <Link to={href} className="rounded-sm hover:underline">
            {post.title}
          </Link>
        </h2>
        {post.excerpt ? <p className="mt-1.5 line-clamp-3 text-body text-muted">{post.excerpt}</p> : null}
        {post.lesson ? (
          <Link
            to={lessonPath(post.lesson)}
            className="touch-target mt-3 inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full bg-fg/6 px-3 text-caption font-medium text-fg hover:bg-fg/10"
          >
            <GraduationCap className="size-3.5 shrink-0 text-brand-text" aria-hidden="true" />
            <span className="truncate">{post.lesson.title ?? 'A lesson from the library'}</span>
          </Link>
        ) : null}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <ReactionBar size="sm" subject={`"${post.title}"`} reactions={post.reactions} onToggle={(reaction, on) => react.mutate({ reaction, on })} />
        <Link
          to={`${href}#comments`}
          className="touch-target inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-muted hover:bg-fg/7 hover:text-fg"
          aria-label={pluralize(post.commentCount, 'comment')}
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          {formatCompactNumber(post.commentCount)}
        </Link>
      </div>
    </Card>
  );
}
