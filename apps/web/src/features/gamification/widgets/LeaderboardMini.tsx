import { Trophy } from 'lucide-react';
import { Card, CardHeader, EmptyState } from '@/ui';

/** Slot: home dashboard. The top of the weekly leaderboard. */
export default function LeaderboardMini() {
  return (
    <Card>
      <CardHeader title="Leaderboard" />
      <EmptyState
        size="sm"
        headingLevel={4}
        icon={Trophy}
        title="The board fills up as members learn"
        description="Earn XP from lessons and quizzes to appear here."
        action={{ label: "Open the leaderboard", to: "/leaderboard", variant: "secondary" }}
      />
    </Card>
  );
}
