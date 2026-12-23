import { CalendarDays } from 'lucide-react';
import { Card, CardHeader, EmptyState } from '@/ui';

/** Slot: home dashboard. The next live events. */
export default function UpcomingEvents() {
  return (
    <Card>
      <CardHeader title="Upcoming events" />
      <EmptyState
        size="sm"
        headingLevel={4}
        icon={CalendarDays}
        title="Nothing scheduled yet"
        description="Live sessions and workshops appear here when they are announced."
        action={{ label: "See all events", to: "/events", variant: "secondary" }}
      />
    </Card>
  );
}
