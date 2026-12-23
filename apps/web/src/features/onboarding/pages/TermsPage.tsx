import { LegalTemplate, type LegalSection } from '../components/LegalTemplate.tsx';

const SECTIONS: ReadonlyArray<LegalSection> = [
  {
    title: 'Who provides the service',
    covers: 'Identifies the organisation members are entering an agreement with, and how to reach it.',
    supply: ['The legal name and form of the operating organisation', 'Its registered address and any registration or tax numbers your law requires', 'A contact address for legal notices'],
  },
  {
    title: 'Accounts and eligibility',
    covers: 'Who may join, what a member is responsible for, and when an account can be restricted or closed.',
    supply: [
      'The minimum age to hold an account',
      'Whether an account is for one person only, and the rules on sharing sign-in details',
      'The grounds on which you may suspend or close an account, and how a member is told',
    ],
  },
  {
    title: 'Plans, payment and renewal',
    covers: 'What each plan costs, how and when members are charged, and how a paid plan ends.',
    supply: [
      'Your real prices and currency (the amounts in the app are placeholders until you set them)',
      'Whether paid plans renew automatically, and on what cycle',
      'How a member cancels, and what happens to access for the rest of the paid period',
      'Your refund policy, and any cooling-off rights your law gives consumers',
      'How taxes are handled, and which payment processor you use',
    ],
  },
  {
    title: 'The library and what members may do with it',
    covers: 'The permission members get to use the lessons, and the limits on copying or redistributing them.',
    supply: ['The licence you grant for personal or business use of the lessons', 'What is prohibited: resale, republishing, bulk downloading, training models, or similar'],
  },
  {
    title: 'Member content and the community',
    covers: 'Who owns what members post, what permission the operator needs to show it, and how the community guidelines are enforced.',
    supply: [
      'The licence members grant you to host and display their posts, comments and messages',
      'How moderation decisions are made and whether there is an appeal',
      'How copyright complaints about member content are handled',
    ],
  },
  {
    title: 'The AI coach',
    covers: 'What members can expect from AI-generated answers, how credits work, and the terms that apply when they connect their own API key.',
    supply: [
      'A statement of what AI output is and is not (for example, that it is not professional advice)',
      'Whether unused credits carry over or expire, and what happens to them when a plan changes',
      'The member\'s responsibilities when using their own key, including their agreement with the AI provider',
    ],
  },
  {
    title: 'Independence and other people\'s work',
    covers: 'The relationship between the community and the authors, companies and brands named in its lessons.',
    supply: ['Confirmation that the independence notice in the app is accurate for your organisation', 'How rights holders can contact you'],
  },
  {
    title: 'Results, disclaimers and liability',
    covers: 'What the service does not promise, and the limits of the operator\'s responsibility.',
    supply: [
      'A statement on business results and earnings that is true for your service',
      'The warranty disclaimers and liability limits your law allows, written by your lawyer',
    ],
  },
  {
    title: 'Ending the agreement',
    covers: 'How a member leaves, how the operator can end a membership, and what happens to the member\'s data and content afterwards.',
    supply: ['The process for closing an account', 'What is deleted, what is kept and for how long'],
  },
  {
    title: 'Governing law, disputes and changes',
    covers: 'Which law applies, how disputes are resolved, and how members learn about changes to the terms.',
    supply: ['The governing law and the courts or dispute process', 'How much notice you give before terms change, and how', 'The date the terms take effect'],
  },
];

/** /terms — a labelled template: the outline of what the operator must supply, never invented legal terms. */
export default function TermsPage() {
  return (
    <LegalTemplate
      document="Terms of Service"
      purpose="The agreement between the community's operator and its members: accounts, plans and payment, acceptable use, and what each side is responsible for."
      sections={SECTIONS}
    />
  );
}
