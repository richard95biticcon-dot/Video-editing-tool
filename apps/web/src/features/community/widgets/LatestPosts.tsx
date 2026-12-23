import { MessagesSquare } from 'lucide-react';
import { Card, CardHeader, EmptyState } from '@/ui';

/** Slot: home dashboard. Recent posts from the community. */
export default function LatestPosts() {
  return (
    <Card>
      <CardHeader title="From the community" />
      <EmptyState
        size="sm"
        headingLevel={4}
        icon={MessagesSquare}
        title="Conversations appear here"
        description="New posts from the spaces you follow show up on your dashboard."
        action={{ label: "Open the community", to: "/community", variant: "secondary" }}
      />
    </Card>
  );
}
