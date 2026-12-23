import { useState } from 'react';
import { CornerDownRight, Ellipsis, Flag, Lock, MessageCircle, Pencil, Trash2 } from 'lucide-react';
import { COMMUNITY_LIMITS, type Comment, CreateCommentSchema, type Post, linkMentions } from '@guild/shared/community';
import { errorMessage, fieldErrors } from '@/lib/api.ts';
import { useMe } from '@/lib/auth.tsx';
import { cn } from '@/lib/cn.ts';
import {
  Alert,
  Avatar,
  Button,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuItem,
  EmptyState,
  ErrorState,
  IconButton,
  LoadMore,
  Markdown,
  RelativeTime,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  pluralize,
  useToast,
} from '@/ui';
import { useCommentReaction, useComments, useCreateComment, useDeleteComment, useUpdateComment } from '../api.ts';
import { AuthorAvatar, AuthorName } from './bits.tsx';
import { MarkdownEditor } from './MarkdownEditor.tsx';
import { ReactionBar } from './ReactionBar.tsx';
import { ReportDialog } from './ReportDialog.tsx';

interface ComposerProps {
  postId: string;
  /** Reply inside this thread (the id of the comment being answered). */
  parentId?: string;
  /** Text to start with, e.g. "@handle " when answering a reply. */
  initialBody?: string;
  label: string;
  placeholder: string;
  autoFocus?: boolean;
  onDone?: () => void;
  onCancel?: () => void;
}

/** The box a comment or a reply is written in. */
function CommentComposer({ postId, parentId, initialBody = '', label, placeholder, autoFocus = false, onDone, onCancel }: ComposerProps) {
  const me = useMe();
  const [body, setBody] = useState(initialBody);
  const [error, setError] = useState<string | null>(null);
  const create = useCreateComment(postId);

  const submit = () => {
    if (create.isPending) return;
    const parsed = CreateCommentSchema.safeParse({ body, parentId });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Write a comment first');
      return;
    }
    setError(null);
    create.mutate(parsed.data, {
      onSuccess: () => {
        setBody('');
        onDone?.();
      },
      onError: (failure) => setError(fieldErrors(failure).body ?? errorMessage(failure)),
    });
  };

  return (
    <form
      className="flex items-start gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Avatar name={me.name} src={me.avatarUrl} seed={me.id} size="sm" decorative className="mt-7 hidden sm:inline-grid" />
      <div className="min-w-0 flex-1">
        <MarkdownEditor
          label={label}
          value={body}
          onChange={(next) => {
            setBody(next);
            if (error) setError(null);
          }}
          maxLength={COMMUNITY_LIMITS.commentBodyMax}
          error={error}
          placeholder={placeholder}
          rows={3}
          onSubmit={submit}
          textareaRef={autoFocus ? (node) => node?.focus({ preventScroll: false }) : undefined}
        />
        <div className="mt-2 flex justify-end gap-2">
          {onCancel ? (
            <Button variant="ghost" size="sm" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
          <Button type="submit" size="sm" loading={create.isPending} disabled={body.trim() === ''}>
            {parentId ? 'Reply' : 'Comment'}
          </Button>
        </div>
      </div>
    </form>
  );
}

function CommentEditor({ postId, comment, onDone }: { postId: string; comment: Comment; onDone: () => void }) {
  const [body, setBody] = useState(comment.body);
  const [error, setError] = useState<string | null>(null);
  const update = useUpdateComment(postId);

  const save = () => {
    if (update.isPending) return;
    if (body.trim() === '') {
      setError('Write a comment first');
      return;
    }
    update.mutate({ commentId: comment.id, body }, { onSuccess: onDone, onError: (failure) => setError(fieldErrors(failure).body ?? errorMessage(failure)) });
  };

  return (
    <form
      className="mt-1"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <MarkdownEditor
        label="Edit your comment"
        hideLabel
        value={body}
        onChange={setBody}
        maxLength={COMMUNITY_LIMITS.commentBodyMax}
        error={error}
        rows={3}
        onSubmit={save}
        textareaRef={(node) => node?.focus()}
      />
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={update.isPending}>
          Save
        </Button>
      </div>
    </form>
  );
}

interface ItemProps {
  post: Post;
  comment: Comment;
  editing: boolean;
  onEdit: (comment: Comment | null) => void;
  onReply: (comment: Comment) => void;
  onDelete: (comment: Comment) => void;
  onReport: (comment: Comment) => void;
}

function CommentItem({ post, comment, editing, onEdit, onReply, onDelete, onReport }: ItemProps) {
  const me = useMe();
  const react = useCommentReaction(post.id);

  if (comment.deleted || !comment.author) {
    return (
      <div className="flex items-center gap-3 text-sm text-faint italic">
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-fg/6">
          <Trash2 className="size-4" />
        </span>
        This comment was deleted.
      </div>
    );
  }

  const author = comment.author;
  const own = author.id === me.id;
  return (
    <article id={`comment-${comment.id}`} aria-label={`Comment by ${author.name}`} className="flex scroll-mt-24 items-start gap-3">
      <AuthorAvatar author={author} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <AuthorName author={author} />
            <span className="text-caption text-muted">
              <RelativeTime date={comment.createdAt} short />
              {comment.edited ? ' · edited' : ''}
            </span>
          </p>
          <DropdownMenu trigger={<IconButton icon={Ellipsis} label={`Actions for ${author.name}'s comment`} size="sm" className="-mt-1 -mr-1.5" />} align="end">
            {comment.viewer.canEdit ? (
              <DropdownMenuItem icon={Pencil} onSelect={() => onEdit(comment)}>
                Edit
              </DropdownMenuItem>
            ) : null}
            {comment.viewer.canDelete ? (
              <DropdownMenuItem icon={Trash2} danger onSelect={() => onDelete(comment)}>
                Delete
              </DropdownMenuItem>
            ) : null}
            {own ? null : (
              <DropdownMenuItem icon={Flag} onSelect={() => onReport(comment)}>
                Report
              </DropdownMenuItem>
            )}
          </DropdownMenu>
        </div>

        {editing ? (
          <CommentEditor postId={post.id} comment={comment} onDone={() => onEdit(null)} />
        ) : (
          <>
            <Markdown compact className="mt-0.5">
              {linkMentions(comment.body, comment.mentions)}
            </Markdown>
            <div className="mt-1.5 -ml-2 flex flex-wrap items-center gap-1">
              <ReactionBar
                size="sm"
                subject={`${author.name}'s comment`}
                reactions={comment.reactions}
                onToggle={(reaction, on) => react.mutate({ commentId: comment.id, reaction, on })}
              />
              {post.viewer.canComment ? (
                <Button variant="ghost" size="sm" icon={CornerDownRight} onClick={() => onReply(comment)} className="h-8 px-2.5 text-xs text-muted">
                  Reply
                </Button>
              ) : null}
            </div>
          </>
        )}
      </div>
    </article>
  );
}

function ThreadSkeleton() {
  return (
    <SkeletonGroup label="Loading comments" className="flex flex-col gap-6">
      {[0, 1].map((index) => (
        <div key={index} className="flex gap-3">
          <Skeleton circle className="size-8 shrink-0" />
          <div className="flex-1">
            <Skeleton className="mb-3 h-3.5 w-36" />
            <SkeletonText lines={2} />
          </div>
        </div>
      ))}
    </SkeletonGroup>
  );
}

/** The comments under a post: a composer, top-level comments oldest first, each with one level of replies. */
export function CommentThread({ post }: { post: Post }) {
  const query = useComments(post.id);
  const remove = useDeleteComment(post.id);
  const toast = useToast();
  const [replyTo, setReplyTo] = useState<{ threadId: string; comment: Comment } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Comment | null>(null);
  const [reporting, setReporting] = useState<Comment | null>(null);

  const comments = query.data?.pages.flatMap((page) => page.items) ?? [];
  const item = (comment: Comment, threadId: string) => (
    <CommentItem
      post={post}
      comment={comment}
      editing={editingId === comment.id}
      onEdit={(target) => setEditingId(target?.id ?? null)}
      onReply={(target) => setReplyTo({ threadId, comment: target })}
      onDelete={setDeleting}
      onReport={setReporting}
    />
  );

  return (
    <section id="comments" aria-labelledby="comments-heading" className="scroll-mt-24">
      <h2 id="comments-heading" className="mb-4 flex items-center gap-2 text-heading text-fg">
        <MessageCircle className="size-5 text-muted" aria-hidden="true" />
        {post.commentCount === 0 ? 'Comments' : pluralize(post.commentCount, 'comment')}
      </h2>

      {post.viewer.canComment ? (
        <CommentComposer postId={post.id} label="Add a comment" placeholder="Add something useful: an answer, an example, a question." />
      ) : (
        <Alert tone="info" icon={Lock} title="This post is locked">
          New comments are closed. You can still read the conversation and react to it.
        </Alert>
      )}

      <div className="mt-8">
        {query.isPending ? (
          <ThreadSkeleton />
        ) : query.isError ? (
          <ErrorState size="sm" error={query.error} title="Comments could not load" onRetry={() => void query.refetch()} />
        ) : comments.length === 0 ? (
          <EmptyState
            size="sm"
            headingLevel={3}
            icon={MessageCircle}
            title="No comments yet"
            description={post.viewer.canComment ? 'Be the first to answer.' : 'Nobody commented before this post was locked.'}
          />
        ) : (
          <>
            <ol className="flex flex-col gap-6">
              {comments.map((comment) => (
                <li key={comment.id}>
                  {item(comment, comment.id)}
                  {comment.replies.length > 0 || replyTo?.threadId === comment.id ? (
                    <div className={cn('mt-4 ml-4 flex flex-col gap-4 border-l-2 border-line pl-4 sm:ml-4 sm:pl-5')}>
                      {comment.replies.length > 0 ? (
                        <ol className="flex flex-col gap-4" aria-label={comment.author ? `Replies to ${comment.author.name}` : 'Replies'}>
                          {comment.replies.map((reply) => (
                            <li key={reply.id}>{item(reply, comment.id)}</li>
                          ))}
                        </ol>
                      ) : null}
                      {replyTo?.threadId === comment.id ? (
                        <CommentComposer
                          key={replyTo.comment.id}
                          postId={post.id}
                          parentId={replyTo.comment.id}
                          initialBody={replyTo.comment.parentId !== null && replyTo.comment.author ? `@${replyTo.comment.author.handle} ` : ''}
                          label={replyTo.comment.author ? `Reply to ${replyTo.comment.author.name}` : 'Reply'}
                          placeholder="Write a reply"
                          autoFocus
                          onDone={() => setReplyTo(null)}
                          onCancel={() => setReplyTo(null)}
                        />
                      ) : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
            <LoadMore hasMore={query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => void query.fetchNextPage()} label="Load more comments" />
          </>
        )}
      </div>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete this comment?"
        description={
          deleting && deleting.replies.length > 0
            ? 'The comment will be removed. Replies from other members stay in the thread.'
            : 'The comment will be removed for everyone. This cannot be undone.'
        }
        confirmLabel="Delete"
        tone="danger"
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await remove.mutateAsync({ commentId: deleting.id });
            toast.success('Comment deleted');
          } catch (error) {
            toast.error('Could not delete the comment', errorMessage(error));
          }
        }}
      />
      {reporting ? <ReportDialog open onClose={() => setReporting(null)} targetType="comment" targetId={reporting.id} /> : null}
    </section>
  );
}
