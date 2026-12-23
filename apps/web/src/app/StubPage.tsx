import { Hammer } from 'lucide-react';
import { BRAND } from '@guild/shared';
import { Card, EmptyState, PageHeader } from '@/ui';

export interface StubPageProps {
  title: string;
  description?: string;
  /** Settings sections are framed by the settings layout, so they skip the page header. */
  bare?: boolean;
}

/**
 * The screen a route shows until its feature team ships the real page. It keeps every route,
 * nav item and deep link working end to end from day one.
 */
export function StubPage({ title, description, bare = false }: StubPageProps) {
  return (
    <>
      {bare ? null : <PageHeader title={title} description={description} />}
      <Card padding="none">
        <EmptyState
          icon={Hammer}
          title={`${title} is being built`}
          description={`This part of ${BRAND.name} is not open yet. Everything around it already works, so feel free to look around.`}
          action={{ label: 'Back to home', to: '/home', variant: 'secondary' }}
        />
      </Card>
    </>
  );
}
