import { BRAND } from '@guild/shared';
import { Card } from '@/ui';
import { LegalTemplate, type LegalSection } from '../components/LegalTemplate.tsx';

const SECTIONS: ReadonlyArray<LegalSection> = [
  {
    title: 'Who is responsible for members\' data',
    covers: 'Identifies the organisation that decides how personal data is used, and who to contact about it.',
    supply: [
      'The legal name and address of the organisation responsible for the data',
      'A contact address for privacy requests',
      'Your data protection officer or local representative, if your law requires one',
    ],
  },
  {
    title: 'What is collected',
    covers: 'Every kind of personal data the service holds, where it comes from, and which of it is optional.',
    supply: [
      'A list checked against your deployment (the reference below describes the software as shipped)',
      'Anything you add yourself: analytics, email delivery, support tools, backups',
    ],
  },
  {
    title: 'Why it is used, and on what legal basis',
    covers: 'The purpose of each use of personal data and the legal ground you rely on for it.',
    supply: ['Your purposes, one by one', 'The legal basis for each, where your law requires one', 'Whether you send marketing email, and how members opt in and out'],
  },
  {
    title: 'Who it is shared with',
    covers: 'The other organisations that receive personal data because they provide part of the service.',
    supply: [
      'Your hosting provider and where the data is stored',
      'The AI provider that processes coach conversations',
      'Your payment processor, if card payments are switched on',
      'Any other service you connect, and the agreements you hold with each',
    ],
  },
  {
    title: 'Cookies and storage on the device',
    covers: 'What the service stores in the browser and why.',
    supply: ['Confirmation of the list below for your deployment', 'Any cookies or similar technology added by services you connect', 'A consent mechanism, if your additions require one'],
  },
  {
    title: 'How long data is kept',
    covers: 'Retention periods for accounts, content, payment records and backups, and what happens when an account is closed.',
    supply: ['A retention period for each kind of data', 'What is deleted and what is kept when a member leaves, and why'],
  },
  {
    title: 'Members\' rights',
    covers: 'How a member can see, correct, export or delete their data, and how to complain.',
    supply: ['The process and response time for each request', 'The supervisory authority members can complain to, where one exists'],
  },
  {
    title: 'International transfers and security',
    covers: 'Where data travels, the safeguards for transfers, and how the data is protected.',
    supply: ['The countries data is stored in or sent to, and the transfer mechanism you rely on', 'A description of your own security measures and how you handle a breach'],
  },
  {
    title: 'Children, changes and contact',
    covers: 'The minimum age for the service, how the policy is updated, and how to get in touch.',
    supply: ['Your minimum age and how you handle data from anyone younger', 'How members are told about changes', 'The date the policy takes effect'],
  },
];

/** What the software does with data as shipped. Facts for whoever writes the policy; not the policy. */
const SOFTWARE_FACTS: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: 'Account',
    body: 'An account holds an email address, a name, a public handle and a password. The password is stored only as a salted scrypt hash, never in readable form.',
  },
  {
    title: 'Profile and preferences',
    body: 'Members may add a headline, a bio and a link to a picture, which other members can see. The business profile (business name, industry, audience, offer, stage and goals), interests, experience and weekly goal are optional and visible only to the member; they are used for recommendations and as context for the AI coach.',
  },
  {
    title: 'Activity',
    body: 'The service stores what members do in it: lesson progress and quiz results, posts and comments, direct messages, and conversations with the AI coach.',
  },
  {
    title: 'Sign-in and the browser',
    body: 'Signing in sets one cookie that the page cannot read from script and that holds the session for up to 30 days of use. The browser also keeps a few preferences locally, such as the theme and where a member left the setup wizard. As shipped, the app loads no third-party analytics, advertising or font services.',
  },
  {
    title: 'AI coach',
    body: 'Coach conversations are sent to Anthropic\'s API to generate answers, using either the community\'s own AI account or the API key a member connects. A member\'s key is stored encrypted and is only displayed masked.',
  },
  {
    title: 'Payments',
    body: 'When card payments are switched on, they are handled through Stripe. Check your deployment to confirm exactly which payment details reach your server and which stay with the processor.',
  },
];

/** /privacy — a labelled template with the outline the operator must fill in, plus facts about the software to write it from. */
export default function PrivacyPage() {
  return (
    <LegalTemplate
      document="Privacy Policy"
      purpose="How the community's operator collects, uses, shares and protects members' personal data, and the choices members have."
      sections={SECTIONS}
    >
      <section aria-labelledby="facts-title">
        <h2 id="facts-title" className="text-heading">
          Reference: what the software does with data
        </h2>
        <p className="mt-2 text-body text-muted">
          These are descriptions of how {BRAND.name} is built, to help whoever writes the policy. They are not the policy, and they describe the software as
          shipped: verify each one against your own deployment, configuration and any services you have added.
        </p>
        <Card className="mt-5" padding="none">
          <dl className="divide-y divide-line">
            {SOFTWARE_FACTS.map((fact) => (
              <div key={fact.title} className="grid gap-1 p-5 sm:grid-cols-[11rem_1fr] sm:gap-6">
                <dt className="text-subheading text-fg">{fact.title}</dt>
                <dd className="text-body text-muted">{fact.body}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </section>
    </LegalTemplate>
  );
}
