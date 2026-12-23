import { Award } from 'lucide-react';
import { Card, CardHeader, EmptyState } from '@/ui';

/** Slot: profile page. The badges a member has earned. */
export default function BadgeShelf(_props: { userId: string }) {
  return (
    <Card>
      <CardHeader title="Badges" />
      <EmptyState
        size="sm"
        headingLevel={4}
        icon={Award}
        title="No badges yet"
        description="Badges earned for milestones appear here."
        
      />
    </Card>
  );
}
