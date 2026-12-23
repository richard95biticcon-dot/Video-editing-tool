import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, ExternalLink, Flag, RotateCcw, ShieldBan, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import {
  REPORT_ACTIONS,
  REPORT_LIST_STATUSES,
  REPORT_TARGET_TYPES,
  type Report,
  type ReportAction,
  type ReportListQuery,
  type ReportTargetType,
} from '@guild/shared/admin';
import { api, errorMessage, isApiError, type ApiError } from '@/lib/api.ts';
import { useAccess, useMe } from '@/lib/auth.tsx';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  LoadMore,
  Markdown,
  RelativeTime,
  Select,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Textarea,
  pluralize,
  preloadMarkdown,
  useToast,
} from '@/ui';
import { adminKeys, flatten, useReportCounts, useReports } from '../../api.ts';
import { ACTION_LABELS, TARGET_LABELS } from '../../labels.ts';

type ListStatus = (typeof REPORT_LIST_STATUSES)[number];
const STATUS_LABELS: Record<ListStatus, string> = { open: 'Open', resolved: 'Resolved', dismissed: 'Dismissed', all: 'All reports' };

/** The parts of a community post the queue shows. Read leniently: the post belongs to another part of the app. */
const ReportedPostSchema = z.object({
  title: z.string().catch(''),
  body: z.string().catch(''),
  author: z.object({ name: z.string(), handle: z.string() }).nullable().catch(null),
});
type ReportedPost = z.infer<typeof ReportedPostSchema>;

/** The reported post, fetched from the community API. A post that is gone answers 404, which is an answer too. */
function ReportedPostPreview({ postId }: { postId: string }) {
  const post = useQuery<ReportedPost, ApiError>({
    queryKey: adminKeys.reportedPost(postId),
    queryFn: async ({ signal }) => ReportedPostSchema.parse(await api.get<unknown>(`/posts/${encodeURIComponent(postId)}`, { signal })),
    staleTime: 60_000,
    retry: false,
  });

  if (post.isPending) {
    return (
      <SkeletonGroup label="Loading the reported post">
        <Skeleton className="h-5 w-2/3" />
        <SkeletonText lines={2} className="mt-2" />
      </SkeletonGroup>
    );
  }
  if (post.isError) {
    return (
      <p className="text-sm text-muted">
        {post.error.code === 'not_found'
          ? 'This post no longer exists. It may have been removed already.'
          : `The post could not be loaded: ${errorMessage(post.error)}`}
      </p>
    );
  }
  return (
    <>
      <p className="text-subheading text-fg">{post.data.title || 'Untitled post'}</p>
      {post.data.author ? (
        <p className="text-caption text-muted">
          by {post.data.author.name} (@{post.data.author.handle})
        </p>
      ) : null}
      {post.data.body ? (
        <div className="mt-2 max-h-56 overflow-y-auto rounded-md" tabIndex={0} role="group" aria-label="Text of the reported post">
          <Markdown compact>{post.data.body}</Markdown>
        </div>
      ) : null}
      <Link to={`/community/post/${postId}`} className="touch-target mt-2 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-text hover:underline">
        Open in the community <ExternalLink className="size-3.5" aria-hidden="true" />
      </Link>
    </>
  );
}

/** The parts of a community comment the queue shows. Read leniently, like the post. */
const ReportedCommentSchema = z.object({
  postId: z.string().catch(''),
  body: z.string().catch(''),
  author: z.object({ name: z.string(), handle: z.string() }).nullable().catch(null),
});
type ReportedComment = z.infer<typeof ReportedCommentSchema>;

/** The reported comment, fetched from the community API, with a link to the discussion it belongs to. */
function ReportedCommentPreview({ commentId }: { commentId: string }) {
  const comment = useQuery<ReportedComment, ApiError>({
    queryKey: adminKeys.reportedComment(commentId),
    queryFn: async ({ signal }) => ReportedCommentSchema.parse(await api.get<unknown>(`/comments/${encodeURIComponent(commentId)}`, { signal })),
    staleTime: 60_000,
    retry: false,
  });

  if (comment.isPending) {
    return (
      <SkeletonGroup label="Loading the reported comment">
        <SkeletonText lines={2} />
      </SkeletonGroup>
    );
  }
  if (comment.isError) {
    return (
      <p className="text-sm text-muted">
        {comment.error.code === 'not_found'
          ? 'This comment no longer exists. It may have been removed already.'
          : `The comment could not be loaded: ${errorMessage(comment.error)}`}
      </p>
    );
  }
  return (
    <>
      {comment.data.author ? (
        <p className="text-caption text-muted">
          Comment by {comment.data.author.name} (@{comment.data.author.handle})
        </p>
      ) : null}
      {comment.data.body ? (
        <div className="mt-2 max-h-56 overflow-y-auto rounded-md" tabIndex={0} role="group" aria-label="Text of the reported comment">
          <Markdown compact>{comment.data.body}</Markdown>
        </div>
      ) : null}
      {comment.data.postId ? (
        <Link
          to={`/community/post/${comment.data.postId}`}
          className="touch-target mt-2 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-brand-text hover:underline"
        >
          Open the discussion <ExternalLink className="size-3.5" aria-hidden="true" />
        </Link>
      ) : null}
    </>
  );
}

function ReportTarget({ report, isAdmin }: { report: Report; isAdmin: boolean }) {
  if (report.targetType === 'post') return <ReportedPostPreview postId={report.targetId} />;
  if (report.targetType === 'comment') return <ReportedCommentPreview commentId={report.targetId} />;
  const member = report.targetUser;
  if (!member) return <p className="text-sm text-muted">This account no longer exists.</p>;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Avatar name={member.name} src={member.avatarUrl} seed={member.id} size="sm" decorative />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-fg">{member.name}</p>
        <p className="truncate text-caption text-muted">@{member.handle}</p>
      </div>
      {member.status === 'suspended' ? <Badge tone="danger">Suspended</Badge> : null}
      {member.status === 'deleted' ? <Badge tone="neutral">Account closed</Badge> : null}
      {/* A closed account has no profile page; only the admin record is left. */}
      {member.status === 'deleted' && !isAdmin ? null : (
        <Link to={isAdmin ? `/admin/members/${member.id}` : `/u/${member.handle}`} className="touch-target inline-flex min-h-9 items-center text-sm font-semibold text-brand-text hover:underline">
          {isAdmin ? 'Open member' : 'View profile'}
        </Link>
      )}
    </div>
  );
}

interface Closing {
  report: Report;
  status: 'resolved' | 'dismissed';
}

type Removal = { report: Report; kind: 'content' | 'suspend' };

export default function ModerationSection() {
  const me = useMe();
  const { hasRole } = useAccess();
  const isAdmin = hasRole('admin');
  const toast = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ListStatus>('open');
  const [targetType, setTargetType] = useState<ReportTargetType | ''>('');
  const query: ReportListQuery = { status, targetType: targetType === '' ? undefined : targetType };
  const reports = useReports(query);
  const counts = useReportCounts();

  const [closing, setClosing] = useState<Closing | null>(null);
  const [note, setNote] = useState('');
  const [action, setAction] = useState<ReportAction>('none');
  const [applyToTarget, setApplyToTarget] = useState(true);
  const [busy, setBusy] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);

  useEffect(() => {
    preloadMarkdown();
  }, []);

  const refresh = (): void => {
    void queryClient.invalidateQueries({ queryKey: adminKeys.reports });
    void queryClient.invalidateQueries({ queryKey: adminKeys.audit });
  };

  const openClose = (report: Report, next: Closing['status']): void => {
    setClosing({ report, status: next });
    setNote(report.note);
    setAction('none');
    setApplyToTarget(true);
    setCloseError(null);
  };

  const submitClose = (): void => {
    if (!closing) return;
    setBusy(true);
    setCloseError(null);
    const verb = closing.status === 'resolved' ? 'resolve' : 'dismiss';
    api
      .post<Report>(`/admin/reports/${encodeURIComponent(closing.report.id)}/${verb}`, { note: note.trim(), action, applyToTarget })
      .then(() => {
        toast.success(closing.status === 'resolved' ? 'Report resolved' : 'Report dismissed');
        setClosing(null);
        refresh();
      })
      .catch((error: unknown) => setCloseError(errorMessage(error)))
      .finally(() => setBusy(false));
  };

  const reopen = (report: Report): void => {
    api
      .post<Report>(`/admin/reports/${encodeURIComponent(report.id)}/reopen`)
      .then(() => {
        toast.success('Report reopened');
        refresh();
      })
      .catch((error: unknown) => toast.error('The report was not reopened', errorMessage(error)));
  };

  /** Removes the reported post or comment (or suspends the reported member), then resolves every report about it. */
  const actOn = async ({ report, kind }: Removal): Promise<void> => {
    const id = encodeURIComponent(report.targetId);
    try {
      if (kind === 'suspend') {
        await api.post(`/admin/members/${id}/suspend`, { reason: `Reported: ${report.reason.slice(0, 300)}` });
      } else {
        try {
          await api.delete(report.targetType === 'post' ? `/posts/${id}` : `/comments/${id}`);
        } catch (error) {
          // Already gone is the outcome we wanted; anything else is a real failure.
          if (!isApiError(error, 'not_found')) throw error;
        }
      }
      await api.post(`/admin/reports/${encodeURIComponent(report.id)}/resolve`, {
        note: kind === 'suspend' ? 'Suspended from the moderation queue.' : `Removed from the moderation queue.`,
        action: kind === 'suspend' ? 'member_suspended' : 'content_removed',
        applyToTarget: true,
      });
      toast.success(kind === 'suspend' ? 'Member suspended and report resolved' : `${TARGET_LABELS[report.targetType]} removed and report resolved`);
      void queryClient.invalidateQueries({ queryKey: adminKeys.members });
    } catch (error) {
      toast.error(kind === 'suspend' ? 'The member was not suspended' : 'The content was not removed', errorMessage(error));
    } finally {
      refresh();
    }
  };

  const items = flatten(reports.data);
  const others = closing ? closing.report.openOnTarget - 1 : 0;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          {counts.data ? (counts.data.open === 0 ? 'No reports are waiting.' : `${pluralize(counts.data.open, 'report')} waiting for a decision.`) : ' '}
        </p>
        <div className="grid w-full grid-cols-2 gap-3 sm:w-auto sm:grid-cols-[11rem_11rem]">
          <Field label="Status" hideLabel>
            <Select value={status} onChange={(event) => setStatus(event.target.value as ListStatus)}>
              {REPORT_LIST_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {STATUS_LABELS[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="What was reported" hideLabel>
            <Select value={targetType} onChange={(event) => setTargetType(event.target.value as ReportTargetType | '')}>
              <option value="">Everything</option>
              {REPORT_TARGET_TYPES.map((value) => (
                <option key={value} value={value}>
                  {TARGET_LABELS[value]}s
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>

      {reports.isPending ? (
        <SkeletonGroup label="Loading reports" className="grid gap-3">
          {[0, 1, 2].map((index) => (
            <Card key={index} padding="lg">
              <Skeleton className="h-5 w-32" />
              <SkeletonText lines={3} className="mt-3" />
            </Card>
          ))}
        </SkeletonGroup>
      ) : reports.isError ? (
        <ErrorState error={reports.error} onRetry={() => void reports.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={status === 'open' ? CircleCheck : Flag}
          title={status === 'open' ? 'The queue is clear' : 'Nothing here'}
          description={
            status === 'open'
              ? 'When a member reports a post, a comment or another member, it shows up here for a decision.'
              : 'No reports match these filters.'
          }
        />
      ) : (
        <ul className="grid list-none gap-3">
          {items.map((report) => {
            const ownAccount = report.targetType === 'user' && report.targetId === me.id;
            return (
              <li key={report.id}>
                <Card as="article" padding="lg" aria-label={`Report about a ${TARGET_LABELS[report.targetType].toLowerCase()}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="brand">{TARGET_LABELS[report.targetType]}</Badge>
                    {report.status === 'open' ? null : <Badge tone={report.status === 'resolved' ? 'success' : 'neutral'}>{STATUS_LABELS[report.status]}</Badge>}
                    {report.reportsOnTarget > 1 ? <Badge tone="warning">{pluralize(report.reportsOnTarget, 'report')} about this</Badge> : null}
                    <RelativeTime date={report.createdAt} className="ml-auto text-caption text-muted" />
                  </div>

                  <blockquote className="mt-3 border-l-2 border-line-strong pl-3 text-[0.9375rem] whitespace-pre-line text-fg">{report.reason}</blockquote>
                  <p className="mt-1.5 text-caption text-muted">
                    Reported by {report.reporter ? `${report.reporter.name} (@${report.reporter.handle})` : 'a member whose account no longer exists'}
                  </p>

                  <div className="mt-4 rounded-lg bg-sunken p-3.5">
                    <ReportTarget report={report} isAdmin={isAdmin} />
                  </div>

                  {report.note && report.status === 'open' ? <p className="mt-3 text-sm text-muted">Team note: {report.note}</p> : null}

                  {report.status === 'open' ? (
                    <div className="mt-4 flex flex-wrap gap-2.5">
                      <Button size="sm" onClick={() => openClose(report, 'resolved')}>
                        Resolve
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => openClose(report, 'dismissed')}>
                        Dismiss
                      </Button>
                      {report.targetType !== 'user' ? (
                        <Button size="sm" variant="ghost" icon={Trash2} className="text-danger-text" onClick={() => setRemoval({ report, kind: 'content' })}>
                          Remove {TARGET_LABELS[report.targetType].toLowerCase()}
                        </Button>
                      ) : isAdmin && report.targetUser?.status === 'active' && !ownAccount ? (
                        <Button size="sm" variant="ghost" icon={ShieldBan} className="text-danger-text" onClick={() => setRemoval({ report, kind: 'suspend' })}>
                          Suspend member
                        </Button>
                      ) : null}
                    </div>
                  ) : (
                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3">
                      <p className="min-w-0 flex-1 basis-56 text-sm text-muted">
                        {report.status === 'resolved' ? 'Resolved' : 'Dismissed'}
                        {report.closedBy ? ` by ${report.closedBy.name}` : ''}
                        {report.closedAt ? (
                          <>
                            {' '}
                            <RelativeTime date={report.closedAt} />
                          </>
                        ) : null}
                        {report.action ? `. ${ACTION_LABELS[report.action]}.` : '.'}
                        {report.note ? ` Note: ${report.note}` : ''}
                      </p>
                      <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => reopen(report)}>
                        Reopen
                      </Button>
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      {items.length > 0 ? (
        <LoadMore hasMore={reports.hasNextPage} loading={reports.isFetchingNextPage} onLoadMore={() => void reports.fetchNextPage()} label="Load more reports" />
      ) : null}

      <Dialog
        open={closing !== null}
        onClose={busy ? () => undefined : () => setClosing(null)}
        title={closing?.status === 'resolved' ? 'Resolve this report' : 'Dismiss this report'}
        description={
          closing?.status === 'resolved'
            ? 'Resolving means the report was right and has been dealt with.'
            : 'Dismissing means nothing needs to be done about it.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setClosing(null)} disabled={busy}>
              Cancel
            </Button>
            <Button loading={busy} onClick={submitClose}>
              {closing?.status === 'resolved' ? 'Resolve report' : 'Dismiss report'}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          {closeError ? <Alert tone="danger">{closeError}</Alert> : null}
          {closing?.status === 'resolved' ? (
            <Field label="What was done">
              <Select value={action} onChange={(event) => setAction(event.target.value as ReportAction)}>
                {REPORT_ACTIONS.map((value) => (
                  <option key={value} value={value}>
                    {ACTION_LABELS[value]}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label="Note for the team" optional hint="Kept with the report and in the audit log. The reporter does not see it.">
            <Textarea rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} data-autofocus="" />
          </Field>
          {others > 0 ? (
            <Checkbox
              checked={applyToTarget}
              onChange={(event) => setApplyToTarget(event.target.checked)}
              label={`Also close the ${others === 1 ? 'other open report' : `${others} other open reports`} about this`}
            />
          ) : null}
        </div>
      </Dialog>

      <ConfirmDialog
        open={removal !== null}
        onClose={() => setRemoval(null)}
        title={
          removal?.kind === 'suspend'
            ? `Suspend ${removal.report.targetUser?.name ?? 'this member'}?`
            : `Remove this ${removal ? TARGET_LABELS[removal.report.targetType].toLowerCase() : 'content'}?`
        }
        description={
          removal?.kind === 'suspend'
            ? 'They are signed out at once and cannot sign in until an admin reinstates them. Every open report about them is resolved.'
            : 'It disappears from the community for everyone, and every open report about it is resolved. This cannot be undone from here.'
        }
        confirmLabel={removal?.kind === 'suspend' ? 'Suspend and resolve' : 'Remove and resolve'}
        tone="danger"
        onConfirm={async () => {
          if (removal) await actOn(removal);
        }}
      />
    </>
  );
}
