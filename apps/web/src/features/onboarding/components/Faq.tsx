import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Plan } from '@guild/shared';

export interface FaqItem {
  question: string;
  answer: ReactNode;
}

/**
 * Questions and answers as native disclosure elements: they open with Enter or Space, are announced
 * correctly by screen readers, and can be searched with the browser's find-in-page.
 */
export function Faq({ items }: { items: ReadonlyArray<FaqItem> }) {
  return (
    <div className="max-w-3xl divide-y divide-line border-y border-line">
      {items.map((item) => (
        <details key={item.question} className="group">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-subheading text-fg marker:hidden hover:text-brand-text [&::-webkit-details-marker]:hidden">
            {item.question}
            <ChevronDown className="size-5 shrink-0 text-muted transition-transform duration-(--duration-base) group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="max-w-2xl pb-5 text-body text-muted [&_a]:font-semibold [&_a]:text-brand-text [&_a]:underline [&_a]:underline-offset-4 [&>p+p]:mt-3">{item.answer}</div>
        </details>
      ))}
    </div>
  );
}

/** A plan's feature list inside an answer, word for word from PLANS, so an answer can never drift from the plan cards. */
export function PlanFeatures({ plan }: { plan: Plan }) {
  return (
    <ul className="mt-3 flex list-disc flex-col gap-1 pl-5">
      {plan.features.map((feature) => (
        <li key={feature}>{feature}</li>
      ))}
    </ul>
  );
}
