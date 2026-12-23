import { useState } from 'react';
import { Ellipsis, Flag, GraduationCap, Link2, Lock, LockOpen, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { type Post, linkMentions } from '@guild/shared/community';
import { errorMessage, isApiError } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { shareUrl } from '@/lib/links.ts';
import { useRealtime, useRealtimeReconnect } from '@/lib/realtime.ts';
import { useDocumentTitle } from '@/lib/title.ts';
import {
  Badge,
  ConfirmDialog,
  Divider,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  ErrorState,
  IconButton,
  Markdown,
  PageHeader,
  RelativeTime,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  preloadMarkdown,
  useToast,
} from '@/ui';
import { communityKeys, useDeletePost, useModeratePost, usePost, usePostReaction } from '../api.ts';
import { AuthorAvatar, AuthorName, KindBadge } from '../components/bits.tsx';
import { CommentThread } from '../components/CommentThread.tsx';
import { lessonPath } from '../components/PostCard.tsx';
import { PostEditor } from '../components/PostComposer.tsx';
import { ReactionBar } from '../components/ReactionBar.tsx';
import { ReportDialog } from '../components/ReportDialog.tsx';

// The page always renders Markdown: fetch the renderer while the post itself is loading.
preloadMarkdown();

const BACK = { to: '/community', label: 'Community' };

function PostActions({ post }: { post: Post }) {
  const me = useMe();
  const navigate = useNavigate();
  const toast = useToast();
  const moderate = useModeratePost(post.id);
  const remove = useDeletePost(post.id);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reporting, setReporting] = useState(false);
  const own = post.author.id === me.id;

  const setModeration = (patch: { pinned?: boolean; locked?: boolean }, done: string) =>
    moderate.mutate(patch, {
      onSuccess: () => toast.success(done),
      onError: (error) => toast.error('That did not work', errorMessage(error)),
    });

  // The address of this post for someone outside this window: inside the desktop and mobile apps the page's own
  // address is internal. Without an address that works elsewhere there is nothing worth copying.
  const link = shareUrl(`/community/post/${post.id}`);
  const canShare = /^https?:\/\//.test(link);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy the link', link);
    }
  };

  return (
    <>
      <DropdownMenu trigger={<IconButton icon={Ellipsis} label="Post actions" variant="secondary" loading={moderate.isPending} />} align="end">
        {post.viewer.canEdit ? (
          <DropdownMenuItem icon={Pencil} onSelect={() => setEditing(true)}>
            Edit
          </DropdownMenuItem>
        ) : null}
        {canShare ? (
          <DropdownMenuItem icon={Link2} onSelect={() => void copyLink()}>
            Copy link
          </DropdownMenuItem>
        ) : null}
        {post.viewer.canModerate ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              icon={post.pinned ? PinOff : Pin}
              onSelect={() => setModeration({ pinned: !post.pinned }, post.pinned ? 'Post unpinned' : `Pinned to the top of ${post.space.name}`)}
            >
              {post.pinned ? 'Unpin' : 'Pin to the top of the space'}
            </DropdownMenuItem>
            <DropdownMenuItem
              icon={post.locked ? LockOpen : Lock}
              onSelect={() => setModeration({ locked: !post.locked }, post.locked ? 'Comments reopened' : 'Post locked: new comments are closed')}
            >
              {post.locked ? 'Unlock comments' : 'Lock comments'}
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuSeparator />
        {own ? null : (
          <DropdownMenuItem icon={Flag} onSelect={() => setReporting(true)}>
            Report
          </DropdownMenuItem>
        )}
        {post.viewer.canDelete ? (
          <DropdownMenuItem icon={Trash2} danger onSelect={() => setConfirming(true)}>
            Delete
          </DropdownMenuItem>
        ) : null}
      </DropdownMenu>

      {editing ? <PostEditor open onClose={() => setEditing(false)} post={post} /> : null}
      {reporting ? <ReportDialog open onClose={() => setReporting(false)} targetType="post" targetId={post.id} /> : null}
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Delete this post?"
        description={
          own
            ? 'Your post and every comment under it will be removed for everyone. This cannot be undone.'
            : `This removes ${post.author.name}'s post and every comment under it for everyone. This cannot be undone.`
        }
        confirmLabel="Delete post"
        tone="danger"
        onConfirm={async () => {
          try {
            await remove.mutateAsync();
            toast.success('Post deleted');
            navigate(`/community/s/${post.space.slug}`, { replace: true });
          } catch (error) {
            toast.error('Could not delete the post', errorMessage(error));
          }
        }}
      />
    </>
  );
}

/** /community/post/:postId — one post, its reactions and the conversation under it. */
export default function PostPage() {
  const { postId = '' } = useParams();
  const me = useMe();
  const queryClient = useQueryClient();
  const query = usePost(postId);
  const react = usePostReaction(postId);
  const post = query.data;
  useDocumentTitle(post?.title);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: communityKeys.comments(postId) });
    void queryClient.invalidateQueries({ queryKey: communityKeys.post(postId) });
  };
  // Someone else commented while the post is open: fetch the thread again.
  useRealtime<{ postId: string; authorId: string }>('community.comment.created', (hint) => {
    if (hint.postId === postId && hint.authorId !== me.id) refresh();
  });
  useRealtimeReconnect(refresh);

  if (query.isPending) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader
          back={BACK}
          title={
            <SkeletonGroup label="Loading post">
              <Skeleton className="h-9 w-4/5" />
            </SkeletonGroup>
          }
        />
        <SkeletonGroup label="Loading">
          <SkeletonText lines={6} />
        </SkeletonGroup>
      </div>
    );
  }
  if (query.isError || !post) {
    if (isApiError(query.error, 'not_found')) {
      return (
        <EmptyState
          headingLevel={1}
          title="This post is no longer here"
          description="It may have been deleted by its author or removed by a moderator."
          action={{ label: 'Back to the community', to: '/community' }}
        />
      );
    }
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader back={BACK} title="Post" />
        <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isRefetching} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <article aria-labelledby="post-title">
        <PageHeader
          back={{ to: `/community/s/${post.space.slug}`, label: post.space.name }}
          title={<span id="post-title">{post.title}</span>}
          actions={<PostActions post={post} />}
          className="mb-5 sm:mb-6"
        >
          <div className="flex items-center gap-3">
            <AuthorAvatar author={post.author} />
            <div className="min-w-0">
              <AuthorName author={post.author} />
              <p className="text-caption text-muted">
                <RelativeTime date={post.createdAt} />
                {post.edited && post.editedAt ? (
                  <>
                    {' · edited '}
                    <RelativeTime date={post.editedAt} />
                  </>
                ) : null}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1.5 empty:hidden">
            <KindBadge kind={post.kind} />
            {post.pinned ? (
              <Badge tone="accent" size="sm" icon={Pin}>
                Pinned
              </Badge>
            ) : null}
            {post.locked ? (
              <Badge tone="warning" size="sm" icon={Lock}>
                Locked
              </Badge>
            ) : null}
          </div>
        </PageHeader>

        <Markdown>{linkMentions(post.body, post.mentions)}</Markdown>

        {post.lesson ? (
          <Link
            to={lessonPath(post.lesson)}
            className="mt-5 flex items-center gap-3 rounded-xl border border-line bg-surface p-3 text-sm transition-colors duration-(--duration-fast) hover:border-line-strong"
          >
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-text">
              <GraduationCap className="size-[1.125rem]" />
            </span>
            <span className="min-w-0">
              <span className="block text-eyebrow text-faint">About the lesson</span>
              <span className="block truncate font-semibold text-fg">{post.lesson.title ?? 'A lesson from the library'}</span>
            </span>
          </Link>
        ) : null}

        <ReactionBar className="mt-5" subject="this post" reactions={post.reactions} onToggle={(reaction, on) => react.mutate({ reaction, on })} />
      </article>

      <Divider className="my-6 sm:my-8" />
      <CommentThread post={post} />
    </div>
  );
}
