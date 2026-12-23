// Regenerates the small fixture library under ./content that server tests run against:
//   node apps/server/test/fixtures/generate-content.mjs
// The output is committed. It follows content/LESSON_FORMAT.md exactly, so it exercises the same
// loader and validator as the real library without depending on it.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), 'content');

const categories = [
  { id: 'offers-monetization', title: 'Offers & Monetization' },
  { id: 'acquisition', title: 'Lead Generation & Traffic' },
];

const tracks = [
  {
    id: 'offers',
    title: 'Irresistible Offers',
    category: 'offers-monetization',
    tagline: 'Build offers people are glad to say yes to.',
    scope: 'Fixture track: designing the offer itself, from the promise to the guarantee.',
    thinkers: ['Common direct-response practice: the offer as the main lever', 'Established positioning practice: competitive alternatives'],
    modules: ['Offer Foundations', 'Value and Proof', 'Guarantees and Risk', 'Bonuses and Stacks', 'Scarcity Done Honestly', 'Naming and Framing', 'Testing Offers', 'Refreshing Offers'],
  },
  {
    id: 'email-marketing',
    title: 'Email Marketing',
    category: 'acquisition',
    tagline: 'Turn a list into a relationship that sells.',
    scope: 'Fixture track: welcome sequences, newsletters, segmentation and deliverability basics.',
    thinkers: ['Common email practice: the welcome sequence', 'Permission-based marketing as established practice'],
    modules: ['Email Foundations', 'Welcome Sequences', 'Newsletters That Get Read', 'Segmentation', 'Promotions', 'Deliverability', 'Automation', 'Measuring Email'],
  },
];

/** The lessons that are actually written. Everything else in the curricula stays "planned". */
const written = [
  {
    track: 'offers', module: 1, order: 1, level: 'beginner',
    slug: 'offer-statement-basics',
    title: 'Write a One-Sentence Offer Statement Buyers Understand',
    topic: 'the one-sentence offer statement',
    asset: 'offer statement',
    business: 'Northside Bike Repair, a two-person workshop that sells an annual tune-up plan',
    tags: ['offers', 'offer-design', 'messaging'],
  },
  {
    track: 'offers', module: 1, order: 2, level: 'beginner',
    slug: 'find-the-weakest-lever',
    title: 'Find the Weakest Lever in Your Offer Before You Change the Price',
    topic: 'the weakest-lever review',
    asset: 'lever scorecard',
    business: 'Harbor Light Tutoring, a small online tutoring service for adult learners',
    tags: ['offers', 'diagnostics', 'objections'],
  },
  {
    track: 'offers', module: 1, order: 3, level: 'beginner',
    slug: 'proof-before-promise',
    title: 'Lead With Proof Before You Make a Bigger Promise',
    topic: 'the proof-first offer page',
    asset: 'proof inventory',
    business: 'Cedar Row Landscaping, a local garden maintenance company with forty regular clients',
    tags: ['offers', 'proof', 'trust'],
  },
  {
    track: 'offers', module: 2, order: 1, level: 'intermediate',
    slug: 'guarantee-you-can-afford',
    title: 'Design a Guarantee You Can Afford to Honor',
    topic: 'the affordable guarantee',
    asset: 'guarantee worksheet',
    business: 'Brightwell Bookkeeping, a remote bookkeeping practice serving freelancers',
    tags: ['offers', 'guarantees', 'risk-reversal'],
  },
  {
    track: 'email-marketing', module: 1, order: 1, level: 'beginner',
    slug: 'welcome-email-first-win',
    title: 'Send a Welcome Email That Delivers a First Win',
    topic: 'the first-win welcome email',
    asset: 'welcome email draft',
    business: 'Kettle and Leaf, an online shop that sells loose-leaf tea samplers',
    tags: ['email', 'welcome-sequence', 'onboarding'],
  },
  {
    track: 'email-marketing', module: 3, order: 2, level: 'intermediate',
    slug: 'newsletter-one-idea-rule',
    title: 'Build Each Newsletter Around One Idea Readers Can Use',
    topic: 'the one-idea newsletter',
    asset: 'newsletter outline',
    business: 'Fieldnote Studio, a freelance designer with a list of past clients and peers',
    tags: ['email', 'newsletters', 'writing'],
  },
];

const kebab = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function curriculumFor(track) {
  const levels = ['beginner', 'beginner', 'beginner', 'intermediate', 'intermediate', 'intermediate', 'advanced', 'advanced'];
  return {
    track: track.id,
    overview: `A fixture curriculum for the ${track.title} track. It mirrors the shape of a real track, with eight modules of five lessons each, so server tests can exercise progress, access rules and search without depending on the real library.`,
    outcomes: [
      `Explain the core ideas of ${track.title.toLowerCase()} in plain words`,
      'Apply each lesson to a small, clearly hypothetical business',
      'Measure whether a change worked and decide what to do next',
    ],
    modules: track.modules.map((title, index) => {
      const number = index + 1;
      return {
        number,
        title,
        description: `Module ${number} of the fixture track covers ${title.toLowerCase()} with five short, practical lessons.`,
        lessons: [1, 2, 3, 4, 5].map((order) => {
          const real = written.find((lesson) => lesson.track === track.id && lesson.module === number && lesson.order === order);
          if (real) {
            return {
              slug: real.slug,
              title: real.title,
              level: real.level,
              objective: `Produce a working ${real.asset} for your own business in one sitting.`,
              baseline: `Common practice around ${real.topic}, as widely taught in direct-response marketing.`,
              upgrade: `Turns ${real.topic} into a checklist with a simple measurement so you know whether it worked.`,
            };
          }
          return {
            slug: `${kebab(title)}-part-${order}`,
            title: `${title}: Practice Session ${order}`,
            level: levels[index],
            objective: `Apply ${title.toLowerCase()} to one concrete asset and review the result.`,
            baseline: `Established practice in ${title.toLowerCase()}, with no single originator.`,
            upgrade: `Adds a repeatable review step and one metric for practice session ${order} of this module.`,
          };
        }),
      };
    }),
  };
}

function lessonMarkdown(lesson) {
  const { topic, asset, business } = lesson;
  const frontmatter = [
    '---',
    `id: "${lesson.track}/${lesson.slug}"`,
    `title: ${JSON.stringify(lesson.title)}`,
    `track: "${lesson.track}"`,
    `module: ${lesson.module}`,
    `order: ${lesson.order}`,
    `level: "${lesson.level}"`,
    `summary: ${JSON.stringify(`Use ${topic} to make one clear improvement this week, and measure whether it worked.`)}`,
    'objectives:',
    `  - ${JSON.stringify(`Explain what ${topic} is and when it helps`)}`,
    `  - ${JSON.stringify(`Create a first ${asset} for a real or practice business`)}`,
    `  - ${JSON.stringify(`Choose one number that shows whether the ${asset} is working`)}`,
    'builds_on:',
    `  - ${JSON.stringify(`Common direct-response practice: ${topic}`)}`,
    `tags: ${JSON.stringify(lesson.tags)}`,
    'updated: "2026-12"',
    '---',
  ].join('\n');

  const body = `
## The Core Idea

Most marketing problems are clarity problems in disguise. ${capitalize(topic)} is a small tool for making one thing
clear: what you are asking the buyer to do, and why it is worth doing now. When that is clear, every other
piece of marketing gets easier to write, easier to test and easier to improve. When it is vague, more traffic
only produces more confused visitors.

## The Baseline

The established practice is simple. Before you write an advert, an email or a page, you write down the single
most important thing the reader should understand. Direct-response marketers have taught versions of this for
a long time, and there is no single originator to credit: it is shared craft knowledge. The usual advice is
to name the buyer, name the result they want, and name the reason to believe you can deliver it.

That advice is sound, and it is also where most people stop. They produce a sentence that sounds fine in a
meeting and then never check whether a stranger understands it. The baseline tells you what to write. It does
not tell you how to know that it worked.

## The Upgrade

This lesson adds two things to the baseline: a checklist and a measurement.

**The checklist.** A useful ${asset} passes four tests:

| Test | Question to ask |
| --- | --- |
| Specific | Could a stranger repeat it back after reading it once? |
| Relevant | Does it name a result the buyer already wants? |
| Believable | Is there a plain reason to trust it? |
| Timely | Is there an honest reason to act now rather than later? |

If any answer is no, that is the part to rewrite. Do not polish the parts that already pass.

**The measurement.** Pick one number before you change anything. For a page, it might be the share of visitors
who start the next step. For an email, it might be replies. For a sales call, it might be how often the buyer
repeats your promise in their own words. One number, written down in advance, protects you from deciding the
change worked simply because you like it more.

A caution for the current market: polished wording is cheap now, so buyers discount it. Plain language and
real evidence carry more weight than clever phrasing.

## How to Apply It

1. **Write the first version quickly.** Give yourself five minutes and produce a rough ${asset}. Speed keeps you honest.
2. **Run the four tests.** Mark each one pass or fail. Be strict about the one you are tempted to wave through.
3. **Rewrite only the failing part.** Change one thing at a time so you can tell what made the difference.
4. **Show it to one outsider.** Ask them to say it back to you. Listen for the words they change.
5. **Record your starting number.** Note the current value of the one metric you chose, and the date.
6. **Review after two weeks.** Compare the number, keep what worked, and choose the next failing test to fix.

## Worked Example

*Hypothetical business; the details are illustrative.* Consider ${business}. The owner
feels that enquiries are steady but too few of them turn into paying customers.

They write a first ${asset} in five minutes and run the four tests. It passes on relevance, because it names
a result customers ask for. It fails on specificity: a friend who reads it cannot say what is actually included.
It also fails on timeliness, because nothing explains why this month is better than next month.

The owner rewrites only those two parts. They list exactly what is included in plain words, and they add an
honest reason to act now: the team can only take a limited number of new customers each month, which is true.
They choose one metric, the share of enquiries that book a first appointment, and write down the current value.

Two weeks later they compare. Whatever the number shows, they now know which change they made and what
happened next, which is more than most businesses know about their marketing.

## Common Mistakes

- **Rewriting everything at once.** If five things change, you learn nothing. Fix the failing test and stop.
- **Testing on colleagues.** People who already know the business fill the gaps for you. Use an outsider.
- **Choosing the metric afterwards.** A number picked after the fact will always flatter the change you made.
- **Inventing urgency.** A deadline that is not real damages trust the first time a buyer notices. Use true limits only.
- **Stopping at the sentence.** The ${asset} is a tool for the rest of your marketing, not the finished work.

## Action Step

Set a timer for fifteen minutes. Write your first ${asset}, run the four tests, and rewrite the weakest part
once. Then send it to one person outside your business and ask them to tell you, in their own words, what you
are offering. Write their answer underneath your version and note the one metric you will check in two weeks.

## Quiz

### Q1. Your new ${asset} fails only the "specific" test. What should you do next?
- [ ] Rewrite the whole thing from a blank page
- [x] Rewrite the vague part and leave the passing parts alone
- [ ] Add a stronger promise to compensate
- [ ] Ask your team to vote on their favourite version

**Why:** Changing one failing part at a time shows you what made the difference, and avoids breaking the parts that already work.

### Q2. When should you choose the number that will judge the change?
- [x] Before you change anything
- [ ] After you see which numbers improved
- [ ] Only if the change seems to have failed
- [ ] Whenever a customer complains

**Why:** A metric chosen in advance cannot be picked to flatter the result, so it gives an honest read on whether the change helped.

### Q3. Why is an outsider a better tester than a colleague?
- [ ] Outsiders are more critical by nature
- [ ] Colleagues are too busy to give feedback
- [ ] Outsiders care more about your business
- [x] Colleagues already know the context and silently fill in what is missing

**Why:** Someone who knows the business cannot tell you what a stranger would misunderstand, because they supply the missing details themselves.
`;
  return `${frontmatter}\n${body}`;
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A file that must fail validation, so tests can cover how problems are reported. It is never served. */
const brokenLesson = `---
id: "offers/draft-without-sections"
title: "An Unfinished Draft That Must Never Be Served"
track: "offers"
module: 1
order: 4
level: "beginner"
---

## The Core Idea

This file is intentionally incomplete. The loader must report it as a problem and leave it out of the library.
`;

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'curriculum'), { recursive: true });
writeFileSync(
  join(out, 'tracks.json'),
  `${JSON.stringify({ categories, tracks: tracks.map(({ modules: _modules, ...track }) => track) }, null, 2)}\n`,
);
for (const track of tracks) {
  writeFileSync(join(out, 'curriculum', `${track.id}.json`), `${JSON.stringify(curriculumFor(track), null, 2)}\n`);
  mkdirSync(join(out, 'lessons', track.id), { recursive: true });
}
for (const lesson of written) {
  writeFileSync(join(out, 'lessons', lesson.track, `${lesson.slug}.md`), lessonMarkdown(lesson));
}
writeFileSync(join(out, 'lessons', 'offers', 'draft-without-sections.md'), brokenLesson);
console.log(`Wrote ${tracks.length} tracks, ${written.length} lessons and 1 intentionally invalid file to ${out}`);
