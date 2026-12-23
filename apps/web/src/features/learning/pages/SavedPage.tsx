import { useState } from 'react';
import { Bookmark, BookmarkX, NotebookPen, Pencil, Trash2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { type SavedBookmark, type SavedNote, lessonPath } from '@guild/shared/learning';
import { errorMessage } from '@/lib/api.ts';
import {
  Button,
  Card,
  ConfirmDialog,
  CountBadge,
  EmptyState,
  ErrorState,
  IconButton,
  LoadMore,
  PageHeader,
  RelativeTime,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  useToast,
} from '@/ui';
import { useBookmarks, useDeleteNote, useLearningSync, useMyLearningStats, useNotes, useSetBookmark } from '../api.ts';
import { LessonRow, LessonStateIcon } from '../components.tsx';

function ListSkeleton({ label }: { label: string }) {
  return (
    <SkeletonGroup label={label} className="grid gap-3">
      {Array.from({ length: 3 }, (_, index) => (
        <Card key={index} padding="sm">
          <Skeleton className="mb-2 h-5 w-2/3" />
          <SkeletonText lines={2} />
        </Card>
      ))}
    </SkeletonGroup>
  );
}

function titleFromId(lessonId: string): string {
  const slug = lessonId.split('/')[1] ?? lessonId;
  return slug.replace(/-/g, ' ').replace(/^./, (letter) => letter.toUpperCase());
}

function BookmarkList() {
  const bookmarks = useBookmarks();
  const setBookmark = useSetBookmark();
  const toast = useToast();

  const remove = (item: SavedBookmark) => {
    setBookmark.mutate(
      { lessonId: item.lessonId, bookmarked: false },
      {
        onSuccess: () =>
          toast({
            title: 'Bookmark removed',
            action: { label: 'Undo', onClick: () => setBookmark.mutate({ lessonId: item.lessonId, bookmarked: true }) },
          }),
        onError: (error) => toast.error('The bookmark was not removed', errorMessage(error)),
      },
    );
  };

  if (bookmarks.isPending) return <ListSkeleton label="Loading bookmarks" />;
  if (bookmarks.isError) return <ErrorState error={bookmarks.error} onRetry={() => void bookmarks.refetch()} retrying={bookmarks.isFetching} />;
  const items = bookmarks.data.pages.flatMap((page) => page.items);
  if (items.length === 0) {
    return (
      <Card padding="none">
        <EmptyState
          icon={Bookmark}
          title="No bookmarks yet"
          description="Bookmark a lesson to come back to it. Press B on any lesson, or use the bookmark button under its title."
          action={{ label: 'Browse the library', to: '/learn' }}
        />
      </Card>
    );
  }

  return (
    <>
      <Card padding="none" className="p-1.5">
        <ul className="divide-y divide-line/70">
          {items.map((item) => (
            <li key={item.lessonId} className="flex items-start gap-1">
              {item.lesson ? (
                <LessonRow lesson={item.lesson} showTrack showSummary className="min-w-0 flex-1" />
              ) : (
                <div className="flex min-h-14 min-w-0 flex-1 items-start gap-3 px-3 py-3">
                  <LessonStateIcon state="available" locked={false} className="mt-0.5 opacity-40" />
                  <div className="min-w-0">
                    <p className="text-[0.9375rem] font-semibold text-muted">{titleFromId(item.lessonId)}</p>
                    <p className="mt-0.5 text-caption text-faint">This lesson is no longer in the library.</p>
                  </div>
                </div>
              )}
              <IconButton
                icon={BookmarkX}
                label={`Remove the bookmark on ${item.lesson?.title ?? titleFromId(item.lessonId)}`}
                onClick={() => remove(item)}
                className="mt-2 mr-1"
              />
            </li>
          ))}
        </ul>
      </Card>
      <LoadMore hasMore={bookmarks.hasNextPage} loading={bookmarks.isFetchingNextPage} onLoadMore={() => void bookmarks.fetchNextPage()} />
    </>
  );
}

function NoteCard({ note, onDelete }: { note: SavedNote; onDelete: () => void }) {
  const title = note.lesson?.title ?? titleFromId(note.lessonId);
  return (
    <Card as="article" aria-label={`Note on ${title}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {note.lesson ? (
            <>
              <p className="truncate text-caption text-muted">
                {note.lesson.trackTitle} · {note.lesson.moduleTitle}
              </p>
              <h3 className="mt-0.5 text-subheading">
                <Link to={lessonPath(note.lessonId)} className="text-fg underline-offset-4 hover:text-brand-text hover:underline">
                  {title}
                </Link>
              </h3>
            </>
          ) : (
            <>
              <h3 className="text-subheading text-muted">{title}</h3>
              <p className="mt-0.5 text-caption text-faint">This lesson is no longer in the library. Your note is kept.</p>
            </>
          )}
        </div>
        <div className="flex shrink-0 items-center">
          {note.lesson && !note.lesson.locked ? (
            <Button to={`${lessonPath(note.lessonId)}#lesson-note`} variant="ghost" size="sm" icon={Pencil}>
              <span className="sr-only sm:not-sr-only">Edit</span>
            </Button>
          ) : null}
          <IconButton icon={Trash2} label={`Delete the note on ${title}`} onClick={onDelete} />
        </div>
      </div>
      <p className="mt-3 max-w-[68ch] text-body break-words whitespace-pre-wrap text-fg">{note.body}</p>
      <p className="mt-3 text-caption text-faint">
        Edited <RelativeTime date={note.updatedAt} />
      </p>
    </Card>
  );
}

function NoteList() {
  const notes = useNotes();
  const deleteNote = useDeleteNote();
  const toast = useToast();
  const [deleting, setDeleting] = useState<SavedNote | null>(null);

  if (notes.isPending) return <ListSkeleton label="Loading notes" />;
  if (notes.isError) return <ErrorState error={notes.error} onRetry={() => void notes.refetch()} retrying={notes.isFetching} />;
  const items = notes.data.pages.flatMap((page) => page.items);
  if (items.length === 0) {
    return (
      <Card padding="none">
        <EmptyState
          icon={NotebookPen}
          title="No notes yet"
          description="Every lesson has room for one private note: what you will try, what surprised you. Only you can read them."
          action={{ label: 'Browse the library', to: '/learn' }}
        />
      </Card>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-4">
        {items.map((note) => (
          <NoteCard key={note.lessonId} note={note} onDelete={() => setDeleting(note)} />
        ))}
      </div>
      <LoadMore hasMore={notes.hasNextPage} loading={notes.isFetchingNextPage} onLoadMore={() => void notes.fetchNextPage()} />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete this note?"
        description={deleting ? `Your note on “${deleting.lesson?.title ?? titleFromId(deleting.lessonId)}” will be removed for good.` : undefined}
        confirmLabel="Delete note"
        tone="danger"
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await deleteNote.mutateAsync({ lessonId: deleting.lessonId });
            toast.success('Note deleted');
          } catch (error) {
            toast.error('The note was not deleted', errorMessage(error));
          }
        }}
      />
    </>
  );
}

type SavedTab = 'bookmarks' | 'notes';

/** /saved — the lessons a member bookmarked and the private notes they wrote. */
export default function SavedPage() {
  useLearningSync();
  const stats = useMyLearningStats();
  const [params, setParams] = useSearchParams();
  const tab: SavedTab = params.get('tab') === 'notes' ? 'notes' : 'bookmarks';

  return (
    <>
      <PageHeader title="Saved" description="Lessons you bookmarked and the notes you wrote. Both are private to you." />
      <Tabs value={tab} onValueChange={(value) => setParams(value === 'notes' ? { tab: 'notes' } : {}, { replace: true })}>
        <TabList label="Saved items" className="mb-5">
          <Tab value="bookmarks" icon={Bookmark} trailing={stats.data && stats.data.bookmarks > 0 ? <CountBadge count={stats.data.bookmarks} tone="neutral" label="bookmarks" /> : null}>
            Bookmarks
          </Tab>
          <Tab value="notes" icon={NotebookPen} trailing={stats.data && stats.data.notes > 0 ? <CountBadge count={stats.data.notes} tone="neutral" label="notes" /> : null}>
            Notes
          </Tab>
        </TabList>
        <TabPanel value="bookmarks">
          <BookmarkList />
        </TabPanel>
        <TabPanel value="notes">
          <NoteList />
        </TabPanel>
      </Tabs>
    </>
  );
}
