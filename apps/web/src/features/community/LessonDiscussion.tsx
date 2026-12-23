import { MessagesSquare } from 'lucide-react';
import { Card, CardHeader, EmptyState } from '@/ui';

/** Slot: lesson page. The thread of posts about one lesson. */
export default function LessonDiscussion(_props: { lessonId: string; lessonTitle: string }) {
  return (
    <Card>
      <CardHeader title="Discussion" />
      <EmptyState
        size="sm"
        headingLevel={4}
        icon={MessagesSquare}
        title="No discussion yet"
        description="Questions and notes about this lesson appear here."
        
      />
    </Card>
  );
}
