import { Hammer } from 'lucide-react';
import { EmptyState } from '@/ui';

/** Stand-in for a public page until the onboarding team ships it. */
export function PublicStubPage({ title, description }: { title: string; description: string }) {
  return (
    <div className="page-container py-12 sm:py-20">
      <p className="text-eyebrow text-accent-text">{description}</p>
      <h1 className="mt-3 text-display">{title}</h1>
      <EmptyState
        icon={Hammer}
        title="This page is being written"
        description="It will be here before launch."
        action={{ label: 'Back to the start page', to: '/', variant: 'secondary' }}
        className="mt-10 rounded-2xl border border-line bg-surface"
      />
    </div>
  );
}
