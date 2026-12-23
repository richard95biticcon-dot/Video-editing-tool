import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, Flag, FlaskConical, Target, Timer, TriangleAlert, Trophy } from 'lucide-react';
import {
  type AiToolRun,
  type CopyCritiqueOutput,
  type HookLabOutput,
  type LessonActionPlanOutput,
  type OfferGraderOutput,
  type ValueLever,
  VALUE_LEVERS,
  VALUE_LEVER_LABELS,
  aiTool,
} from '@guild/shared/ai';
import { Badge, Card, CopyButton, Markdown, ProgressBar, type Tone, cn } from '@/ui';

/**
 * Tool results, rendered as real interface rather than a block of text: scores as meters, notes as cards
 * tied to the lines they are about, plans as numbered steps. Each renderer takes the validated output of
 * its tool, so there is no free-form parsing here.
 */

function Heading({ children }: { children: ReactNode }) {
  return <h3 className="text-subheading text-fg">{children}</h3>;
}

function Block({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn('flex flex-col gap-3', className)}>
      <Heading>{title}</Heading>
      {children}
    </section>
  );
}

function Bullets({ items }: { items: ReadonlyArray<string> }) {
  return (
    <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[0.9375rem] text-fg marker:text-faint">
      {items.map((item, index) => (
        <li key={`${index}-${item.slice(0, 24)}`}>{item}</li>
      ))}
    </ul>
  );
}

function Quote({ children }: { children: string }) {
  return <blockquote className="border-l-2 border-line-strong pl-3 text-[0.9375rem] text-muted italic">“{children}”</blockquote>;
}

const leverName = (lever: ValueLever): string => VALUE_LEVER_LABELS[lever].name;

const EFFORT: Record<'low' | 'medium' | 'high', { label: string; tone: Tone }> = {
  low: { label: 'Quick to do', tone: 'success' },
  medium: { label: 'Some work', tone: 'info' },
  high: { label: 'A project', tone: 'warning' },
};

function OfferGraderResult({ output }: { output: OfferGraderOutput }) {
  const ordered = VALUE_LEVERS.map((lever) => output.levers.find((entry) => entry.lever === lever)).filter((entry) => entry !== undefined);
  return (
    <div className="flex flex-col gap-8">
      <p className="text-body text-fg">{output.summary}</p>

      <Block title="The four value levers">
        <ul className="grid gap-3 sm:grid-cols-2">
          {ordered.map((entry) => {
            const info = VALUE_LEVER_LABELS[entry.lever];
            const bottleneck = entry.lever === output.bottleneck.lever;
            const Direction = info.direction === 'raise' ? ArrowUp : ArrowDown;
            return (
              <Card as="li" key={entry.lever} padding="sm" variant={bottleneck ? 'brand' : 'surface'} className="flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-fg">{info.name}</p>
                    <p className="flex items-start gap-1 text-caption text-muted">
                      <Direction className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                      {info.question}
                    </p>
                  </div>
                  {bottleneck ? (
                    <Badge tone="accent" icon={Flag}>
                      Bottleneck
                    </Badge>
                  ) : null}
                </div>
                <ProgressBar value={entry.score} max={10} label={`${info.name} score`} hideLabel valueText={`${entry.score} / 10`} tone={entry.score >= 7 ? 'success' : entry.score >= 4 ? 'brand' : 'accent'} />
                <p className="text-[0.9375rem] text-fg">{entry.assessment}</p>
                {entry.evidence ? <Quote>{entry.evidence}</Quote> : <p className="text-caption text-faint">The offer does not say anything about this.</p>}
              </Card>
            );
          })}
        </ul>
      </Block>

      <Card variant="brand" padding="md" className="flex flex-col gap-2">
        <p className="flex items-center gap-2 text-eyebrow text-accent-text">
          <Target className="size-3.5" aria-hidden="true" />
          Fix this first: {leverName(output.bottleneck.lever)}
        </p>
        <p className="text-body text-fg">{output.bottleneck.why}</p>
      </Card>

      <Block title="Fixes, in order">
        <ol className="flex flex-col gap-3">
          {output.fixes.map((fix, index) => (
            <Card as="li" key={`${index}-${fix.title}`} padding="sm" className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-inverse text-caption font-semibold text-on-inverse" aria-hidden="true">
                  {index + 1}
                </span>
                <p className="min-w-0 flex-1 basis-40 text-sm font-semibold text-fg">{fix.title}</p>
                <Badge tone="neutral" variant="outline">
                  {leverName(fix.lever)}
                </Badge>
                <Badge tone={EFFORT[fix.effort].tone}>{EFFORT[fix.effort].label}</Badge>
              </div>
              <p className="text-[0.9375rem] text-fg">{fix.change}</p>
              {fix.example ? (
                <div className="rounded-md bg-sunken px-3 py-2">
                  <p className="text-caption text-muted">Example</p>
                  <p className="text-[0.9375rem] text-fg">{fix.example}</p>
                </div>
              ) : null}
            </Card>
          ))}
        </ol>
      </Block>

      <Block title="Your offer, with the fixes applied">
        <Card variant="sunken" padding="md" className="flex flex-col gap-3">
          <p className="text-body whitespace-pre-wrap text-fg">{output.rewrittenOffer}</p>
          <div className="flex items-center justify-between gap-3">
            <p className="text-caption text-muted">Text in [brackets] is for facts only you know.</p>
            <CopyButton text={output.rewrittenOffer} label="Copy offer" />
          </div>
        </Card>
      </Block>

      {output.caveats.length > 0 ? (
        <Block title="What this grade could not judge">
          <Bullets items={output.caveats} />
        </Block>
      ) : null}
    </div>
  );
}

function HookLabResult({ output }: { output: HookLabOutput }) {
  return (
    <div className="flex flex-col gap-8">
      <Card variant="brand" padding="md" className="flex flex-col gap-2">
        <p className="flex items-center gap-2 text-eyebrow text-accent-text">
          <Trophy className="size-3.5" aria-hidden="true" />
          Test this one first
        </p>
        <div className="flex items-start justify-between gap-3">
          <p className="font-display text-heading text-fg">{output.bestBet.text}</p>
          <CopyButton text={output.bestBet.text} label="Copy hook" />
        </div>
        <p className="text-[0.9375rem] text-muted">{output.bestBet.reason}</p>
      </Card>

      {output.groups.map((group, index) => (
        <Block key={`${index}-${group.angle}`} title={group.angle}>
          <p className="-mt-1.5 text-[0.9375rem] text-muted">{group.whenItFits}</p>
          <ul className="flex flex-col gap-2">
            {group.hooks.map((hook, hookIndex) => (
              <li key={`${hookIndex}-${hook.text.slice(0, 24)}`} className="flex items-start gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-xs">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.9375rem] font-medium text-fg">{hook.text}</p>
                  {hook.note ? <p className="mt-0.5 text-caption text-muted">{hook.note}</p> : null}
                </div>
                <CopyButton text={hook.text} label="Copy hook" />
              </li>
            ))}
          </ul>
        </Block>
      ))}

      <Card variant="sunken" padding="md" className="flex gap-3">
        <FlaskConical className="mt-0.5 size-5 shrink-0 text-brand-text" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-fg">How to test them</p>
          <p className="mt-1 text-[0.9375rem] text-fg">{output.testingTip}</p>
        </div>
      </Card>
    </div>
  );
}

const SEVERITY: Record<'high' | 'medium' | 'low', { label: string; tone: Tone }> = {
  high: { label: 'Fix first', tone: 'danger' },
  medium: { label: 'Worth fixing', tone: 'warning' },
  low: { label: 'Polish', tone: 'neutral' },
};

function CopyCritiqueResult({ output }: { output: CopyCritiqueOutput }) {
  return (
    <div className="flex flex-col gap-8">
      <p className="text-body text-fg">{output.verdict}</p>

      {output.strengths.length > 0 ? (
        <Block title="Keep these">
          <Bullets items={output.strengths} />
        </Block>
      ) : null}

      <Block title="Line by line">
        <ol className="flex flex-col gap-3">
          {output.notes.map((note, index) => (
            <Card as="li" key={`${index}-${note.quote.slice(0, 24)}`} padding="sm" className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-fg">{note.issue}</p>
                <Badge tone={SEVERITY[note.severity].tone}>{SEVERITY[note.severity].label}</Badge>
              </div>
              <Quote>{note.quote}</Quote>
              <p className="text-[0.9375rem] text-fg">{note.why}</p>
              <div className="rounded-md bg-success-soft px-3 py-2">
                <p className="text-caption text-success-text">Try instead</p>
                <p className="text-[0.9375rem] text-fg">{note.suggestion}</p>
              </div>
            </Card>
          ))}
        </ol>
      </Block>

      <Block title="The rewrite">
        <Card variant="sunken" padding="md" className="flex flex-col gap-3">
          <Markdown>{output.rewrite}</Markdown>
          <div className="flex items-center justify-between gap-3">
            <p className="text-caption text-muted">Text in [brackets] marks proof or facts to add yourself.</p>
            <CopyButton text={output.rewrite} label="Copy rewrite" />
          </div>
        </Card>
      </Block>

      {output.changes.length > 0 ? (
        <Block title="What changed">
          <Bullets items={output.changes} />
        </Block>
      ) : null}
    </div>
  );
}

function ActionPlanResult({ output, subject }: { output: LessonActionPlanOutput; subject: string }) {
  return (
    <div className="flex flex-col gap-8">
      {subject ? <p className="text-caption text-muted">From the lesson “{subject}”</p> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Card padding="sm" className="flex flex-col gap-1">
          <p className="flex items-center gap-1.5 text-eyebrow text-accent-text">
            <Target className="size-3.5" aria-hidden="true" />
            Goal
          </p>
          <p className="text-[0.9375rem] text-fg">{output.goal}</p>
        </Card>
        <Card padding="sm" className="flex flex-col gap-1">
          <p className="flex items-center gap-1.5 text-eyebrow text-accent-text">
            <Trophy className="size-3.5" aria-hidden="true" />
            How you will know it worked
          </p>
          <p className="text-[0.9375rem] text-fg">{output.successMetric}</p>
        </Card>
      </div>

      <Card variant="brand" padding="md" className="flex flex-col gap-1.5">
        <p className="flex items-center gap-2 text-eyebrow text-accent-text">
          <Timer className="size-3.5" aria-hidden="true" />
          In the next 15 minutes
        </p>
        <p className="text-body text-fg">{output.firstStep}</p>
      </Card>

      <Block title="The plan">
        <ol className="flex flex-col gap-3">
          {output.steps.map((step, index) => (
            <Card as="li" key={`${index}-${step.title}`} padding="sm" className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-inverse text-sm font-semibold text-on-inverse" aria-hidden="true">
                {index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-fg">{step.title}</p>
                  <Badge tone="neutral" variant="outline" icon={Timer}>
                    {step.timeEstimate}
                  </Badge>
                </div>
                <p className="text-[0.9375rem] text-fg">{step.detail}</p>
                <p className="text-caption text-muted">
                  <span className="font-semibold text-fg">Done when:</span> {step.doneWhen}
                </p>
              </div>
            </Card>
          ))}
        </ol>
      </Block>

      {output.risks.length > 0 ? (
        <Block title="What could go wrong">
          <ul className="flex flex-col gap-2">
            {output.risks.map((entry, index) => (
              <li key={`${index}-${entry.risk.slice(0, 24)}`} className="flex gap-3 rounded-lg border border-line bg-surface px-4 py-3">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[0.9375rem] font-medium text-fg">{entry.risk}</p>
                  <p className="mt-0.5 text-[0.9375rem] text-muted">{entry.mitigation}</p>
                </div>
              </li>
            ))}
          </ul>
        </Block>
      ) : null}

      {output.assumptions.length > 0 ? (
        <Block title="Assumptions made">
          <Bullets items={output.assumptions} />
        </Block>
      ) : null}
    </div>
  );
}

/** Renders a stored tool run with the renderer of its tool, followed by whose idea the tool applies. */
export function ToolResult({ run }: { run: AiToolRun }) {
  return (
    <div className="flex flex-col gap-6">
      {run.toolId === 'offer-grader' ? <OfferGraderResult output={run.output} /> : null}
      {run.toolId === 'hook-lab' ? <HookLabResult output={run.output} /> : null}
      {run.toolId === 'copy-critique' ? <CopyCritiqueResult output={run.output} /> : null}
      {run.toolId === 'lesson-action-plan' ? <ActionPlanResult output={run.output} subject={run.subject} /> : null}
      <p className="border-t border-line pt-4 text-caption text-muted">
        {aiTool(run.toolId).attribution} Written by AI: check facts and numbers before you publish anything.
      </p>
    </div>
  );
}
