import { GraduationCap } from 'lucide-react';
import { Card, CardHeader, EmptyState } from '@/ui';

/** Slot: profile page. What a member has completed in the library. */
export default function UserLearningStats(_props: { userId: string }) {
  return (
    <Card>
      <CardHeader title="Learning" />
      <EmptyState
        size="sm"
        headingLevel={4}
        icon={GraduationCap}
        title="No learning activity to show yet"
        description="Completed lessons and tracks appear here."
        
      />
    </Card>
  );
}
