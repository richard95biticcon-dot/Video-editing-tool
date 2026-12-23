import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileClock } from 'lucide-react';
import type { LegalDocument } from '@guild/shared';
import { type ApiError, api, isApiError } from '@/lib/api.ts';
import { Card, EmptyState, ErrorState, Markdown, SkeletonGroup, SkeletonText, formatDate, preloadMarkdown } from '@/ui';
import { useSupportEmail } from '../lib/hooks.ts';
import { demoteHeadings } from '../lib/legal.ts';
import { PublicHeader, TEXT_LINK } from './PublicPage.tsx';

export interface LegalDocumentPageProps {
  /** Which document: GET /api/legal/:doc. */
  doc: 'terms' | 'privacy';
  /** "Terms of Service" or "Privacy Policy". */
  title: string;
}

/**
 * A legal page. The words are the operator's own: the document they published in the admin console, served by
 * GET /api/legal/:doc and rendered as Markdown. This software ships without legal terms, because they depend on
 * who runs the community and where, so until the operator publishes one the page says only that.
 */
export function LegalDocumentPage({ doc, title }: LegalDocumentPageProps) {
  const supportEmail = useSupportEmail();
  const query = useQuery<LegalDocument, ApiError>({
    queryKey: ['onboarding', 'legal', doc],
    queryFn: ({ signal }) => api.get<LegalDocument>(`/legal/${doc}`, { signal }),
    staleTime: 5 * 60_000,
  });
  useEffect(() => preloadMarkdown(), []);

  const unpublished = isApiError(query.error, 'not_found');

  return (
    <>
      <PublicHeader
        eyebrow="Legal"
        title={title}
        size="title"
        lead={query.data ? `Last updated ${formatDate(query.data.updatedAt)}.` : undefined}
        className={query.data ? undefined : 'sm:pb-8'}
      />
      <div className="page-container pb-16 sm:pb-24">
        <div className="max-w-3xl">
          {query.isPending ? (
            <SkeletonGroup label={`Loading the ${title}`}>
              <SkeletonText lines={8} />
            </SkeletonGroup>
          ) : query.data ? (
            <Markdown>{demoteHeadings(query.data.markdown)}</Markdown>
          ) : unpublished ? (
            <Card padding="none">
              <EmptyState
                icon={FileClock}
                headingLevel={2}
                title="Not published yet"
                description={
                  <>
                    The operator of this community has not published its {title} yet. If you have a question in the meantime, write to{' '}
                    <a className={TEXT_LINK} href={`mailto:${supportEmail}`}>
                      {supportEmail}
                    </a>
                    .
                  </>
                }
              />
            </Card>
          ) : (
            <Card padding="none">
              <ErrorState size="sm" title={`The ${title} could not load`} error={query.error} onRetry={() => void query.refetch()} retrying={query.isRefetching} />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
