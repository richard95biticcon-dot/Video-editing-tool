import { ArrowRight, KeyRound } from 'lucide-react';
import { AI_TOOLS, AI_TOOLS_TIER } from '@guild/shared/ai';
import { Button, Card, ErrorState, PageHeader, Skeleton, SkeletonGroup, UpgradePrompt } from '@/ui';
import { useAiStatus } from '../api.ts';
import { AiNotice } from '../components/AiNotice.tsx';
import { CreditMeter } from '../components/CreditMeter.tsx';
import { TOOL_ICONS } from '../components/toolMeta.ts';

/** /tools: the four AI tools. Each takes one input and returns a structured result. */
export default function ToolsPage() {
  const status = useAiStatus();

  return (
    <>
      <PageHeader
        eyebrow="Coach"
        title="AI tools"
        description="Focused tools for the jobs marketers repeat: grade an offer, find a hook, tighten copy, turn a lesson into a plan. Each one returns a structured result you can act on."
        actions={<CreditMeter />}
      />

      {status.isPending ? (
        <SkeletonGroup label="Loading the tools" className="grid gap-4 sm:grid-cols-2">
          {AI_TOOLS.map((tool) => (
            <Skeleton key={tool.id} className="h-40 rounded-xl" />
          ))}
        </SkeletonGroup>
      ) : status.isError ? (
        <ErrorState error={status.error} onRetry={() => void status.refetch()} />
      ) : (
        <div className="flex flex-col gap-6">
          {status.data.toolsAccess ? (
            <AiNotice status={status.data} />
          ) : (
            <div className="flex flex-col gap-3">
              <UpgradePrompt tier={AI_TOOLS_TIER} feature="AI tools" compact />
              <Card variant="outline" padding="sm" className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <KeyRound className="size-5 shrink-0 text-muted" aria-hidden="true" />
                <p className="min-w-0 flex-1 basis-56 text-[0.9375rem] text-fg">
                  Have an Anthropic API key? Connect it and the tools work on any plan, billed to your own account.
                </p>
                <Button to="/settings/ai" size="sm" variant="secondary">
                  Connect your key
                </Button>
              </Card>
            </div>
          )}

          <ul className="grid gap-4 sm:grid-cols-2">
            {AI_TOOLS.map((tool) => {
              const Icon = TOOL_ICONS[tool.id];
              return (
                <li key={tool.id}>
                  <Card to={`/tools/${tool.id}`} className="flex h-full flex-col gap-3">
                    <span className="grid size-11 place-items-center rounded-xl bg-brand-soft text-brand-text" aria-hidden="true">
                      <Icon className="size-5" />
                    </span>
                    <div className="flex-1">
                      <h2 className="text-heading text-fg">{tool.name}</h2>
                      <p className="mt-1 text-[0.9375rem] text-muted">{tool.tagline}</p>
                    </div>
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-brand-text">
                      Open
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </span>
                  </Card>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}
