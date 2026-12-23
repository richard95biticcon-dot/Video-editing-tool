import { useState, type FormEvent } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { COACH_MESSAGE_MAX } from '@guild/shared/ai';
import { useMe } from '@/lib/auth.tsx';
import { Button, Card, CardHeader, ErrorState, Input, Skeleton, SkeletonGroup } from '@/ui';
import { useAiStatus } from '../api.ts';
import { AiNotice, standingProblem } from '../components/AiNotice.tsx';
import type { CoachLocationState } from '../components/CoachWorkspace.tsx';
import { CreditMeter } from '../components/CreditMeter.tsx';

const STARTERS = ['What should I work on this week?', 'Find the weak spot in my offer', 'Help me write a better headline'];

/** Slot: home dashboard. Ask the coach a question from the dashboard; the answer opens in the coach. */
export default function CoachPrompt() {
  const me = useMe();
  const navigate = useNavigate();
  const status = useAiStatus();
  const [question, setQuestion] = useState('');

  const ask = (text: string): void => {
    const message = text.trim();
    if (message === '') return;
    const state: CoachLocationState = { ask: message };
    void navigate('/coach', { state });
  };
  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    ask(question);
  };

  const blocked = standingProblem(status.data, me.aiCredits) !== null;

  return (
    <Card className="flex flex-col gap-4">
      <CardHeader className="mb-0" title="Ask the coach" description="A second opinion on an offer, a headline or a plan." action={<CreditMeter />} />
      {status.isPending ? (
        <SkeletonGroup label="Loading the coach">
          <Skeleton className="h-11 rounded-lg" />
        </SkeletonGroup>
      ) : status.isError ? (
        <ErrorState size="sm" error={status.error} onRetry={() => void status.refetch()} />
      ) : blocked ? (
        <AiNotice status={status.data} />
      ) : (
        <>
          <form onSubmit={onSubmit} className="flex items-center gap-2">
            <Input
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="What are you working on?"
              aria-label="Your question for the coach"
              maxLength={COACH_MESSAGE_MAX}
              leading={<Sparkles className="size-4 text-muted" aria-hidden="true" />}
              wrapperClassName="min-w-0 flex-1"
            />
            <Button type="submit" disabled={question.trim() === ''} iconRight={ArrowRight}>
              Ask
            </Button>
          </form>
          <ul className="flex flex-wrap gap-2" aria-label="Questions to start from">
            {STARTERS.map((starter) => (
              <li key={starter}>
                <Button variant="secondary" size="sm" onClick={() => ask(starter)}>
                  {starter}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
