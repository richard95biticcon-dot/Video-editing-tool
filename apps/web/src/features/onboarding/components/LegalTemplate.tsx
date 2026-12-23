import type { ReactNode } from 'react';
import { ClipboardList, TriangleAlert } from 'lucide-react';
import { BRAND } from '@guild/shared';
import { Alert, Badge, Card } from '@/ui';
import { PublicHeader, TEXT_LINK } from './PublicPage.tsx';

export interface LegalSection {
  title: string;
  /** What this part of the document has to deal with, in plain words. An outline, not legal wording. */
  covers: string;
  /** What the operator has to decide or provide before the section can be written. */
  supply: ReadonlyArray<string>;
}

export interface LegalTemplateProps {
  /** "Terms of Service" or "Privacy Policy". */
  document: string;
  /** One sentence for visitors on what the finished document will be. */
  purpose: string;
  sections: ReadonlyArray<LegalSection>;
  /** Extra reference material for the operator, shown after the outline. */
  children?: ReactNode;
}

/**
 * A legal page that has not been written yet, and says so. This software ships without legal terms on
 * purpose: they depend on who operates the community and where. The page tells visitors that plainly
 * and gives the operator the outline of what must be supplied before launch.
 */
export function LegalTemplate({ document: name, purpose, sections, children }: LegalTemplateProps) {
  return (
    <>
      <PublicHeader eyebrow="Template" title={name} size="title" lead={purpose}>
        <Alert tone="warning" icon={TriangleAlert} title={`This is a template, not the final ${name}`} className="max-w-3xl">
          <p>
            The operator of this community has not published its {name} yet. Nothing on this page is a legal term, a promise or legal advice, and it does
            not bind you or the operator.
          </p>
          <p className="mt-2">
            If you have a question about how {BRAND.name} is run in the meantime, write to{' '}
            <a className={TEXT_LINK} href={`mailto:${BRAND.supportEmail}`}>
              {BRAND.supportEmail}
            </a>
            .
          </p>
        </Alert>
      </PublicHeader>

      <div className="page-container pb-16 sm:pb-24">
        <section aria-labelledby="operator-title" className="max-w-3xl">
          <p className="flex items-center gap-2 text-eyebrow text-accent-text">
            <ClipboardList className="size-3.5" aria-hidden="true" />
            For the operator
          </p>
          <h2 id="operator-title" className="mt-2 text-heading">
            What must be supplied before launch
          </h2>
          <p className="mt-2 text-body text-muted">
            Replace this page with a {name} written for your organisation and reviewed by a qualified lawyer in the places you operate. The outline below
            lists what such a document normally has to settle and what you need to decide first. It is a checklist, not wording to copy.
          </p>
          <dl className="mt-4 grid gap-x-6 gap-y-1 rounded-lg bg-wash p-4 text-sm sm:grid-cols-[auto_1fr]">
            <dt className="text-muted">Legal name shown in the app</dt>
            <dd className="font-medium text-fg">{BRAND.legalName}</dd>
            <dt className="mt-2 text-muted sm:mt-0">Support address shown in the app</dt>
            <dd className="font-medium break-all text-fg">{BRAND.supportEmail}</dd>
          </dl>
          <p className="mt-2 text-caption text-muted">
            Both come from <code className="font-mono text-[0.8125rem]">packages/shared/src/brand.ts</code> and should be set to your real details.
          </p>
        </section>

        <ol className="mt-10 grid max-w-3xl gap-4">
          {sections.map((section, index) => (
            <Card as="li" key={section.title}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-mono text-xs font-semibold text-faint tabular-nums" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="text-subheading text-fg">{section.title}</h3>
                <Badge tone="warning" size="sm">
                  To be written
                </Badge>
              </div>
              <p className="mt-2 text-body text-muted">{section.covers}</p>
              <p className="mt-4 text-eyebrow text-faint">You need to supply</p>
              <ul className="mt-2 grid gap-1.5">
                {section.supply.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-fg">
                    <span className="mt-1 size-3.5 shrink-0 rounded-xs border border-line-strong" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </ol>

        {children ? <div className="mt-10 max-w-3xl">{children}</div> : null}
      </div>
    </>
  );
}
