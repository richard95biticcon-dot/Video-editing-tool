import { Sparkles } from 'lucide-react';
import { Card, CardHeader, EmptyState } from '@/ui';

/** Slot: lesson page. Ask the AI coach about the lesson being read. */
export default function LessonCoach(_props: { lessonId: string; lessonTitle: string }) {
  return (
    <Card>
      <CardHeader title="Ask the coach" />
      <EmptyState
        size="sm"
        headingLevel={4}
        icon={Sparkles}
        title="The coach is getting ready"
        description="Soon you can ask questions about this lesson right here."
        
      />
    </Card>
  );
}
