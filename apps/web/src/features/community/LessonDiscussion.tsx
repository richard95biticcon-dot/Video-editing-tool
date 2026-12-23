import { useState, type FormEvent } from 'react';
import { MessageCircle, MessagesSquare, SquarePen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { COMMUNITY_LIMITS, CreatePostSchema, type PostKind, type PostSummary } from '@guild/shared/community';
import { errorMessage, fieldErrors } from '@/lib/api.ts';
import { Alert, Avatar, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, LoadMore, RelativeTime, SegmentedControl, Skeleton, SkeletonGroup, pluralize, useToast } from '@/ui';
import { useCreatePost, usePostFeed } from './api.ts';
import { KindBadge } from './components/bits.tsx';
import { MarkdownEditor } from './components/MarkdownEditor.tsx';

const PAGE_SIZE = 5;

const KIND_OPTIONS = [
  { value: 'question', label: 'Question' },
  { value: 'discussion', label: 'Note' },
  { value: 'win', label: 'Result' },
] as const;
type LessonPostKind = (typeof KIND_OPTIONS)[number]['value'];

function Composer({ lessonId, lessonTitle, onDone }: { lessonId: string; lessonTitle: string; onDone: () => void }) {
  const [kind, setKind] = useState<LessonPostKind>('question');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<{ title?: string; body?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const create = useCreatePost();
  const toast = useToast();

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (create.isPending) return;
    setFormError(null);
    const parsed = CreatePostSchema.safeParse({ lessonId, kind: kind satisfies PostKind, title, body });
    if (!parsed.success) {
      const found: { title?: string; body?: string } = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if ((field === 'title' || field === 'body') && !found[field]) found[field] = issue.message;
      }
      setErrors(found);
      if (!found.title && !found.body) setFormError(parsed.error.issues[0]?.message ?? 'This cannot be posted yet.');
      return;
    }
    setErrors({});
    create.mutate(parsed.data, {
      onSuccess: (post) => {
        toast.success('Posted to the discussion', `It also appears in ${post.space.name}.`);
        onDone();
      },
      onError: (error) => {
        const reported = fieldErrors(error);
        if (reported.title || reported.body) setErrors({ title: reported.title, body: reported.body });
        else setFormError(errorMessage(error));
      },
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-xl border border-line bg-wash/60 p-3 sm:p-4" aria-label={`Post about ${lessonTitle}`}>
      {formError ? <Alert tone="danger">{formError}</Alert> : null}
      <SegmentedControl<LessonPostKind> label="What are you posting?" size="sm" value={kind} onValueChange={setKind} options={KIND_OPTIONS} className="self-start" />
      <Field label="Title" error={errors.title}>
        <Input
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            setErrors((current) => ({ ...current, title: undefined }));
          }}
          maxLength={COMMUNITY_LIMITS.postTitleMax}
          placeholder={kind === 'question' ? 'What are you stuck on?' : kind === 'win' ? 'What happened when you tried it?' : 'What did you notice?'}
        />
      </Field>
      <MarkdownEditor
        label="Details"
        value={body}
        onChange={(next) => {
          setBody(next);
          setErrors((current) => ({ ...current, body: undefined }));
        }}
        maxLength={COMMUNITY_LIMITS.postBodyMax}
        error={errors.body}
        rows={4}
        placeholder="Say which part of the lesson this is about, and what you have tried."
        onSubmit={() => submit()}
      />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={create.isPending}>
          Post
        </Button>
      </div>
    </form>
  );
}

function Thread({ post }: { post: PostSummary }) {
  return (
    <Link to={`/community/post/${post.id}`} className="flex items-start gap-3 rounded-lg px-2 py-3 transition-colors duration-(--duration-fast) hover:bg-fg/5">
      <Avatar name={post.author.name} src={post.author.avatarUrl} seed={post.author.id} size="sm" decorative className="mt-0.5" />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold text-fg">{post.title}</span>
          <KindBadge kind={post.kind} />
        </span>
        {post.excerpt ? <span className="mt-0.5 line-clamp-2 text-caption text-muted">{post.excerpt}</span> : null}
        <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-caption text-faint">
          {post.author.name} · <RelativeTime date={post.createdAt} short />
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <MessageCircle className="size-3.5" aria-hidden="true" />
            {post.commentCount === 0 ? 'No replies yet' : pluralize(post.commentCount, 'reply', 'replies')}
          </span>
        </span>
      </span>
    </Link>
  );
}

/**
 * Slot: lesson page. The questions, notes and results members posted about one lesson, with a composer.
 * Each thread is an ordinary community post, so replies and reactions live on its own page.
 */
export default function LessonDiscussion({ lessonId, lessonTitle }: { lessonId: string; lessonTitle: string }) {
  const query = usePostFeed({ lessonId, limit: PAGE_SIZE });
  const [composing, setComposing] = useState(false);
  const posts = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <Card as="section" aria-label="Lesson discussion">
      <CardHeader
        title="Discussion"
        description="Ask about this lesson, or share what happened when you used it."
        action={
          composing || query.isError ? null : (
            <Button variant="secondary" size="sm" icon={SquarePen} onClick={() => setComposing(true)}>
              Ask or share
            </Button>
          )
        }
      />
      {composing ? <Composer lessonId={lessonId} lessonTitle={lessonTitle} onDone={() => setComposing(false)} /> : null}

      {query.isPending ? (
        <SkeletonGroup label="Loading the discussion" className="mt-2 flex flex-col gap-4">
          {[0, 1].map((index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton circle className="size-8 shrink-0" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-2/5" />
              </div>
            </div>
          ))}
        </SkeletonGroup>
      ) : query.isError ? (
        <ErrorState size="sm" error={query.error} title="The discussion could not load" onRetry={() => void query.refetch()} retrying={query.isRefetching} />
      ) : posts.length === 0 ? (
        composing ? null : (
          <EmptyState
            size="sm"
            headingLevel={4}
            icon={MessagesSquare}
            title="No one has posted about this lesson yet"
            description="Questions get answered faster when they are asked next to the lesson."
            action={{ label: 'Start the discussion', onClick: () => setComposing(true), variant: 'secondary' }}
          />
        )
      ) : (
        <>
          <ul className={composing ? '-mx-2 mt-3' : '-mx-2'} aria-label={`Posts about ${lessonTitle}`}>
            {posts.map((post) => (
              <li key={post.id} className="border-t border-line first:border-t-0">
                <Thread post={post} />
              </li>
            ))}
          </ul>
          <LoadMore hasMore={query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => void query.fetchNextPage()} label="Show more" className="py-2" />
        </>
      )}
    </Card>
  );
}
