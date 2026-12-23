import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BRAND } from '@guild/shared';
import { Card, Prose } from '@/ui';
import { PublicHeader } from '../components/PublicPage.tsx';

const SHORT_VERSION: ReadonlyArray<string> = [
  'Be useful before you are visible.',
  'Share real work and honest numbers.',
  'Critique the work, never the person.',
  'Do not pitch people who did not ask.',
  'Market the way you would want to be marketed to.',
];

interface Guideline {
  id: string;
  title: string;
  body: ReactNode;
}

const GUIDELINES: ReadonlyArray<Guideline> = [
  {
    id: 'useful',
    title: 'Be useful before you are visible',
    body: (
      <>
        <p>
          The best posts here teach something: a test you ran and what happened, a teardown of a page, a question specific enough that the answer helps the
          next person too. Before you post, ask whether a member who has never heard of you would be glad they read it.
        </p>
        <ul>
          <li>Give context when you ask for help: who the buyer is, what the offer is, what you have already tried.</li>
          <li>Search before you ask. If the question has an answer, add to that thread instead of starting a new one.</li>
          <li>Post in the space that fits the topic, and say what you want: feedback, a sanity check, or just to share.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'honest',
    title: 'Share real work and honest numbers',
    body: (
      <>
        <p>
          This community is only as good as the truth of what gets shared in it. A result with its context is a lesson for everyone; a result without it is an
          advertisement.
        </p>
        <ul>
          <li>Report results as they were: the spend, the time frame, the sample size, and what did not work.</li>
          <li>Never post invented or edited screenshots, revenue claims you cannot back up, or other people's results as your own.</li>
          <li>Failures are welcome. A campaign that lost money and the reason why is worth more here than a win with the details removed.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'feedback',
    title: 'Critique the work, never the person',
    body: (
      <>
        <p>Feedback is the point of this place, and it only works if people feel safe showing unfinished work.</p>
        <ul>
          <li>Be specific. "The headline promises speed but the page sells safety" helps; "this is weak" does not.</li>
          <li>Say what you would test, not only what you dislike. Where you can, point to the lesson or principle behind your note.</li>
          <li>When you receive feedback, you do not have to agree, but do not argue with someone for giving what you asked for.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'promotion',
    title: 'Do not pitch people who did not ask',
    body: (
      <>
        <p>
          Everyone here sells something, which is exactly why unrequested selling is not allowed. Members come to learn and to get feedback, not to be
          someone's lead list.
        </p>
        <ul>
          <li>No unsolicited pitches in threads, comments or direct messages. No collecting members' contact details to market to them elsewhere.</li>
          <li>You may share your own product, service or content when it directly answers a question or when you are asking for feedback on it.</li>
          <li>Disclose your interest: say when a link is yours, when it is an affiliate link, or when you are paid by the company you are recommending.</li>
          <li>Hiring, job-seeking and partnership posts belong in the spaces set up for them, if there are any, and nowhere else.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'respect',
    title: 'Treat people with respect',
    body: (
      <>
        <p>Disagree as hard as you like about strategy. Leave people's identity, intelligence and motives out of it.</p>
        <ul>
          <li>No harassment, threats, slurs or sexual content, and no attacks on anyone for who they are.</li>
          <li>No repeated unwanted contact. If someone asks you to stop messaging them, stop.</li>
          <li>Do not impersonate another member, a company or a well-known marketer.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'privacy',
    title: 'Protect what is not yours to share',
    body: (
      <ul>
        <li>Remove names, contact details and anything identifying before you share client work, customer data, analytics or support conversations.</li>
        <li>Do not post private messages, or what was said in a members-only event, outside the place it was shared without the other person's permission.</li>
        <li>Do not publish anyone's personal information.</li>
        <li>The same care applies to the AI coach: do not paste other people's personal or confidential data into a conversation with it.</li>
      </ul>
    ),
  },
  {
    id: 'ethics',
    title: 'Market the way you would want to be marketed to',
    body: (
      <>
        <p>
          Persuasion is the subject here, so we hold a line on how it is used. Asking for help with a tactic that depends on deceiving the buyer is off
          limits, however well it converts.
        </p>
        <ul>
          <li>No fake scarcity or deadlines, invented testimonials or reviews, hidden charges, or claims you know to be untrue.</li>
          <li>No help getting around the advertising rules of a platform or the consumer-protection, privacy or anti-spam laws that apply to you.</li>
          <li>Take extra care with health, financial and income claims: say what is typical, not only what is possible.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'credit',
    title: 'Give credit, and respect copyright',
    body: (
      <ul>
        <li>
          Name the source when you share someone else's idea, framework or swipe. The library does the same; see{' '}
          <Link to="/sources">sources and credits</Link>.
        </li>
        <li>Quote briefly and link to the original. Do not post chapters of books, paid course material or the text of the lessons themselves.</li>
        <li>What you write here stays yours. Post only what you have the right to share.</li>
      </ul>
    ),
  },
  {
    id: 'ai',
    title: 'Use AI in the open',
    body: (
      <ul>
        <li>AI-assisted work is welcome. If you are asking for feedback on something a model wrote, say so: the useful notes are different.</li>
        <li>Do not flood threads with generated answers you have not read and would not stand behind.</li>
        <li>The AI coach can be confidently wrong. Check anything important, and do not present its output as a fact about another person or company.</li>
      </ul>
    ),
  },
  {
    id: 'moderation',
    title: 'What happens when something goes wrong',
    body: (
      <>
        <p>
          Moderators are members of the team. They act on what they see and on what is reported to them. Depending on how serious and how repeated a problem
          is, they may leave a note, edit or remove a post, restrict what an account can do, or suspend it. A serious breach, such as harassment, fraud or
          sharing someone's private information, can lead to suspension without a warning first.
        </p>
        <p>
          If you see something that breaks these guidelines, do not answer it in the thread. Use the report option where there is one, or write to{' '}
          <a href={`mailto:${BRAND.supportEmail}`}>{BRAND.supportEmail}</a> with a link. If you think a moderator got a decision about you wrong, reply to the
          same address and ask for it to be looked at again.
        </p>
      </>
    ),
  },
];

/** /guidelines — how members are expected to treat the community and each other. */
export default function GuidelinesPage() {
  return (
    <>
      <PublicHeader
        eyebrow="Community guidelines"
        title={
          <>
            A place to get better, <span className="mark-ember">together</span>
          </>
        }
        lead={`${BRAND.name} works because members show real work and get honest answers. These guidelines protect that. They apply everywhere in the community: the feed, spaces, lesson discussions, events and direct messages.`}
      />

      <div className="page-container grid gap-10 pb-16 sm:pb-24 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-14">
        <div className="min-w-0">
          <Card variant="brand" as="section" aria-labelledby="short-version">
            <h2 id="short-version" className="text-heading">
              The short version
            </h2>
            <ol className="mt-4 grid gap-2.5">
              {SHORT_VERSION.map((rule, index) => (
                <li key={rule} className="flex items-start gap-3 text-[0.9375rem] font-medium text-fg">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-on-brand" aria-hidden="true">
                    {index + 1}
                  </span>
                  {rule}
                </li>
              ))}
            </ol>
          </Card>

          <Prose className="mt-10">
            {GUIDELINES.map((guideline) => (
              <section key={guideline.id} id={guideline.id} aria-labelledby={`${guideline.id}-title`} className="scroll-mt-24">
                <h2 id={`${guideline.id}-title`}>{guideline.title}</h2>
                {guideline.body}
              </section>
            ))}
            <hr />
            <p>
              These guidelines sit alongside the <Link to="/terms">Terms of Service</Link> and the <Link to="/privacy">Privacy Policy</Link>. They will change
              as the community does; the version on this page is the one in force.
            </p>
          </Prose>
        </div>

        <nav aria-label="On this page" className="hidden lg:block">
          <div className="sticky top-24">
            <p className="text-eyebrow text-faint">On this page</p>
            <ul className="mt-3 flex flex-col border-l border-line">
              {GUIDELINES.map((guideline) => (
                <li key={guideline.id}>
                  <Link to={{ hash: `#${guideline.id}` }} className="-ml-px block border-l border-transparent py-1.5 pl-4 text-sm text-muted hover:border-line-strong hover:text-fg">
                    {guideline.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>
    </>
  );
}
