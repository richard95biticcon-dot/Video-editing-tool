import { BookOpen } from 'lucide-react';
import { Card, CardHeader, EmptyState } from '@/ui';

/** Slot: home dashboard. The lesson the member is in the middle of, and what comes next. */
export default function ContinueLearning() {
  return (
    <Card>
      <CardHeader title="Continue learning" />
      <EmptyState
        size="sm"
        headingLevel={4}
        icon={BookOpen}
        title="Your next lesson shows up here"
        description="Start any lesson and this is where you pick it back up."
        action={{ label: "Browse the library", to: "/learn", variant: "secondary" }}
      />
    </Card>
  );
}
