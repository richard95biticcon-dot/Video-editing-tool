import { Sparkles } from 'lucide-react';
import { Card, CardHeader, EmptyState } from '@/ui';

/** Slot: home dashboard. A quick way into the AI coach. */
export default function CoachPrompt() {
  return (
    <Card>
      <CardHeader title="Ask the coach" />
      <EmptyState
        size="sm"
        headingLevel={4}
        icon={Sparkles}
        title="Get a second opinion"
        description="Bring an offer, a headline or a question and work through it with the AI coach."
        action={{ label: "Open the coach", to: "/coach", variant: "secondary" }}
      />
    </Card>
  );
}
