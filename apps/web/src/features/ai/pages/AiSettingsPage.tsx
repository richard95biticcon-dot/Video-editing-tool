import { useMe } from '@/lib/auth.tsx';
import { ErrorState, Skeleton, SkeletonGroup } from '@/ui';
import { useAiStatus } from '../api.ts';
import { AdminSection } from '../components/settings/AdminSection.tsx';
import { CreditsSection, LedgerSection } from '../components/settings/CreditsSection.tsx';
import { OwnKeySection } from '../components/settings/OwnKeySection.tsx';
import { UsageSection } from '../components/settings/UsageSection.tsx';

/**
 * /settings/ai: the member's credits and how they work, their own API key, usage and credit history, and,
 * for admins, the community's connection and model. The settings frame owns the page heading.
 */
export default function AiSettingsPage() {
  const me = useMe();
  const status = useAiStatus();

  if (status.isPending) {
    return (
      <SkeletonGroup label="Loading your AI settings" className="flex flex-col gap-6">
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </SkeletonGroup>
    );
  }
  if (status.isError) return <ErrorState error={status.error} onRetry={() => void status.refetch()} />;

  return (
    <>
      <CreditsSection status={status.data} />
      <OwnKeySection status={status.data} />
      <UsageSection />
      <LedgerSection />
      {me.role === 'admin' ? <AdminSection /> : null}
    </>
  );
}
