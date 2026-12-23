import { useEffect, useState } from 'react';
import { ArrowUpRight, Briefcase, GraduationCap, Lightbulb, ListChecks, RotateCcw, Sparkles, type LucideIcon } from 'lucide-react';
import { useMe } from '@/lib/auth.tsx';
import { Button, Card, CardHeader, ErrorState, Skeleton, SkeletonGroup, SkeletonText, preloadMarkdown } from '@/ui';
import { useAiStatus, useConversation, useConversations } from './api.ts';
import { lessonSlot, threadMessages, useCoachTurn } from './coachStore.ts';
import { AiNotice, standingProblem } from './components/AiNotice.tsx';
import { ChatComposer } from './components/ChatComposer.tsx';
import { ChatThread } from './components/ChatThread.tsx';
import { CreditMeter } from './components/CreditMeter.tsx';

const QUICK_ACTIONS: { label: string; icon: LucideIcon; prompt: string }[] = [
  { label: 'Explain it simply', icon: Lightbulb, prompt: 'Explain the main idea of this lesson in plain language, as if I were new to marketing. Keep it short.' },
  { label: 'Apply it to my business', icon: Briefcase, prompt: 'Show me how to apply this lesson to my business. Be specific, and end with the first step I should take.' },
  { label: 'Give me an example in my industry', icon: Sparkles, prompt: 'Give me a worked example of this lesson in my industry, and say clearly that it is an illustration.' },
  { label: 'Quiz me', icon: GraduationCap, prompt: 'Quiz me on this lesson, one question at a time. Wait for my answer before you ask the next question.' },
];

/**
 * Slot: lesson page. A compact coach docked under the lesson. It already knows which lesson is open (the
 * server grounds the conversation in the lesson's text), keeps one conversation per lesson and offers the
 * four things members most often want from a lesson as one-tap actions.
 */
export default function LessonCoach({ lessonId, lessonTitle }: { lessonId: string; lessonTitle: string }) {
  const me = useMe();
  const status = useAiStatus();
  const conversations = useConversations(lessonId);
  const { turn, busy, send, stop, dismiss } = useCoachTurn(lessonSlot(lessonId));
  const [draft, setDraft] = useState('');
  // "Start over" sets this: the earlier conversation stays in the coach, and the next message begins a new one.
  const [fresh, setFresh] = useState(false);

  useEffect(() => {
    preloadMarkdown();
  }, []);

  const latest = conversations.data?.pages[0]?.items[0] ?? null;
  const conversationId = turn?.conversationId ?? (fresh ? null : (latest?.id ?? null));
  const detail = useConversation(conversationId);

  const failed = turn?.phase === 'error' ? turn : null;
  useEffect(() => {
    if (failed) setDraft((current) => (current === '' ? failed.userText : current));
  }, [failed]);

  const ask = (message: string): void => {
    setDraft('');
    // The conversation id of a failed first message no longer exists: start again from the lesson.
    const target = failed ? (fresh ? null : (latest?.id ?? null)) : conversationId;
    send(target ? { message, conversationId: target } : { message, lessonId });
  };

  const startOver = (): void => {
    dismiss();
    setFresh(true);
    setDraft('');
  };

  const blocked = standingProblem(status.data, me.aiCredits) !== null;
  const messages = threadMessages(conversationId && !failed ? (detail.data?.messages ?? []) : [], turn);
  const loading = status.isPending || conversations.isPending || (conversationId !== null && detail.isPending && !turn);
  const loadError = status.error ?? conversations.error ?? (detail.error && detail.error.code !== 'not_found' && !turn ? detail.error : null);

  return (
    <Card as="section" aria-label="Ask the coach about this lesson" className="flex flex-col gap-4">
      <CardHeader className="mb-0" title="Ask the coach" description={`The coach has read “${lessonTitle}” and answers with your business in mind.`} action={<CreditMeter />} />

      {loading ? (
        <SkeletonGroup label="Loading the coach" className="flex flex-col gap-3">
          <SkeletonText lines={2} />
          <Skeleton className="h-11 rounded-lg" />
        </SkeletonGroup>
      ) : loadError ? (
        <ErrorState
          size="sm"
          error={loadError}
          onRetry={() => {
            void status.refetch();
            void conversations.refetch();
            if (conversationId) void detail.refetch();
          }}
        />
      ) : (
        <>
          {messages.length > 0 ? <ChatThread messages={messages} compact className="max-h-[28rem] rounded-lg border border-line bg-canvas" /> : null}

          {failed ? <AiNotice error={failed.error} status={status.data} onRetry={() => ask(draft || failed.userText)} onDismiss={dismiss} /> : <AiNotice status={status.data} />}

          <div role="group" aria-label="Quick questions about this lesson" className="flex flex-wrap gap-2">
            {QUICK_ACTIONS.map((action) => (
              <Button key={action.label} variant="secondary" size="sm" icon={action.icon} disabled={blocked || busy} onClick={() => ask(action.prompt)}>
                {action.label}
              </Button>
            ))}
          </div>

          <ChatComposer value={draft} onChange={setDraft} onSend={ask} onStop={stop} busy={busy} disabled={blocked} compact label="Ask the coach about this lesson" placeholder="Ask about this lesson…" />

          <div className="flex flex-wrap items-center gap-x-1 gap-y-1 text-caption">
            {conversationId && messages.length > 0 ? (
              <>
                <Button to={`/coach/${conversationId}`} variant="ghost" size="sm" iconRight={ArrowUpRight}>
                  Open in the coach
                </Button>
                <Button variant="ghost" size="sm" icon={RotateCcw} disabled={busy} onClick={startOver}>
                  Start over
                </Button>
              </>
            ) : null}
            <Button to={`/tools/lesson-action-plan?lesson=${encodeURIComponent(lessonId)}`} variant="ghost" size="sm" icon={ListChecks}>
              Turn this lesson into a plan
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
