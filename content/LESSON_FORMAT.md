# Lesson format and writing standard

Every lesson is one markdown file at `content/lessons/<track>/<lesson-slug>.md`. The planned lessons of a track
(slug, title, level, objective, baseline, upgrade) live in `content/curriculum/<track>.json`; the tracks themselves
are defined in `content/tracks.json`.

Validate before you finish — a lesson that fails validation is never shown in the app:

```bash
node scripts/validate-lessons.mjs content/lessons/<track>/<lesson-slug>.md   # one or more files
node scripts/validate-lessons.mjs <track>                                    # a whole track
node scripts/validate-curriculum.mjs <track>                                 # a curriculum file
```

## What a lesson is for

Members are people who love marketing and want to get better at it: founders, freelancers, in-house marketers,
creators. Each lesson takes one idea from the best marketing thinkers, teaches it accurately, and then goes one
step further than the original. A member should finish a lesson able to *do* something they could not do before.

## File structure

```markdown
---
id: "<track>/<lesson-slug>"
title: "<exact title from the curriculum>"
track: "<track>"
module: 1
order: 1
level: "beginner"
summary: "One sentence (40-240 characters) that promises the specific result of this lesson."
objectives:
  - "First thing the member will be able to do"
  - "Second thing the member will be able to do"
  - "Third thing the member will be able to do"
builds_on:
  - "Person — Work: the specific idea this lesson starts from"
tags: ["three-to-six", "lowercase", "kebab-case-tags"]
updated: "2026-12"
---

## The Core Idea
## The Baseline
## The Upgrade
## How to Apply It
## Worked Example
## Common Mistakes
## Action Step
## Quiz
```

Frontmatter rules (the parser is strict):

- Every string is a **double-quoted** string on one line. Escape an inner double quote as `\"`. No single quotes.
- `module` (1-8) and `order` (1-5) are bare integers. `id`, `title`, `module`, `order` and `level` must match the curriculum.
- `objectives` has exactly 3 items, `builds_on` has 1-4, `tags` has 3-6.
- `builds_on` names the real source of the baseline idea. If there is no single originator, say so plainly,
  for example `"Common direct-response practice: the deadline-driven promotion"`.

Body rules:

- Exactly the eight `##` sections above, in that order, with exactly those titles. No `#` heading, no text before the first section.
- 750-1,100 words before the quiz (hard limits: 650-1,500).
- Use `###` sub-headings, lists, tables, **bold**, and fenced code blocks for templates and scripts. No images, no HTML, no links.

### What each section must do

| Section | Job |
| --- | --- |
| The Core Idea | The single idea in 2-4 sentences, and why it matters. Start with the point, not a warm-up. |
| The Baseline | What the original thinker or established practice teaches, explained accurately in your own words, with credit. |
| The Upgrade | The improved version. This is the reason the lesson exists — see below. |
| How to Apply It | A numbered list of concrete steps (at least 3) someone can follow today. |
| Worked Example | One realistic, clearly hypothetical business taken through the steps, with specifics. |
| Common Mistakes | 3-5 mistakes, each with what to do instead. |
| Action Step | One task that takes about 15 minutes and produces something tangible. |
| Quiz | Exactly 3 questions that test judgment and application, not recall of trivia. |

### The Upgrade must be a real improvement

Do at least one of these, specifically and concretely:

1. **Fix a blind spot** — say where the original breaks down, for whom, and what to do instead.
2. **Update it** for how marketing works now: AI-generated sameness, privacy-limited tracking, rising ad costs,
   short-form video, creator-led and community-led buying, skeptical buyers.
3. **Combine it** with a complementary idea from a different thinker or field so the two cover each other's gaps.
4. **Turn the principle into a tool** — a diagnostic, scoring rubric, decision rule, formula, script or template.
5. **Add the measurement** — the metric that shows it is working, and what to do when it is not.

"Know your audience" and "test everything" are not upgrades. Name the thing to do.

### Quiz format

```markdown
## Quiz

### Q1. A question that makes the member apply the idea to a situation?
- [ ] A plausible wrong answer
- [x] The correct answer
- [ ] A plausible wrong answer
- [ ] A plausible wrong answer

**Why:** One or two sentences explaining why the correct answer is right.

### Q2. ...
### Q3. ...
```

Exactly 3 questions, each with exactly 4 options and exactly one `[x]`. Vary which position is correct.
Do not make the correct answer the longest option every time.

## Accuracy and honesty rules

These are not optional — members will act on what they read.

- **Write everything in your own words.** Never reproduce passages from books, courses, videos or articles, and
  do not use direct quotations. Explain the idea and credit the person.
- **Attribute only what you are sure of.** Name a person or work only when you are confident they originated or
  popularized the idea. If unsure, describe it as established practice instead of guessing. Never invent a framework
  and assign it to a real person.
- **No invented facts.** No made-up statistics, studies, survey results, benchmarks, dates or "research shows" claims.
  If you are not certain a number is real, leave it out.
- **Examples are hypothetical and labelled that way.** Invent a plausible small business, give it a name, and say the
  numbers are illustrative. Do not invent stories about real companies or real people.
- **No promises of results** and no income claims. Marketing outcomes depend on the offer, market and execution.
- **No deceptive tactics.** No fake scarcity, fake urgency, fabricated testimonials, hidden terms or dark patterns.
  When a classic technique can cross the line, say exactly where the line is.
- **Legal and compliance topics** are educational, not legal advice; note that rules differ by country.
- **Platforms change.** Teach the durable principle first. Describe platform features so the lesson stays true when
  an interface or algorithm changes; never state exact limits, prices or ranking rules as permanent facts.
- **Respect the people you cite.** Disagreeing with an idea is fine; be fair and specific about why.

## Voice

Direct, concrete and practical. Second person ("you"). Short paragraphs. Plain words over jargon; define a term
the first time it appears. Confident where the evidence is strong, honest about trade-offs where it is not.
No hype, no filler openers, no "in today's fast-paced world", no summary paragraph that repeats the lesson.

## Example lesson

The file below is a complete, valid lesson. Match its depth and specificity — but never reuse its wording,
its example business, or its structure sentence-for-sentence. If your assigned lesson covers the same idea,
teach it from the angle in your curriculum entry with a different worked example.

````markdown
---
id: "offers/value-equation-bottleneck-lever"
title: "The Value Equation: Find the One Lever That Is Holding Your Offer Back"
track: "offers"
module: 1
order: 2
level: "beginner"
summary: "Score your offer on four value levers, find the weakest one, and fix that instead of making a bigger promise."
objectives:
  - "Explain the four levers of the value equation and why they multiply rather than add"
  - "Diagnose which lever is limiting an offer using real buyer objections"
  - "Redesign one part of an offer to raise the weakest lever without cutting the price"
builds_on:
  - "Alex Hormozi — $100M Offers: the value equation"
  - "April Dunford — Obviously Awesome: competitive alternatives"
tags: ["offers", "value-equation", "objections", "offer-design"]
updated: "2026-12"
---

## The Core Idea

People do not pay for your product. They pay for the distance between where they are and where they want to be,
discounted by their doubt, the wait, and the hassle. An offer feels expensive when one of those discounts is too
large. Find the largest one and shrink it, and the same price starts to feel like a bargain.

## The Baseline

In *$100M Offers*, Alex Hormozi describes perceived value as a ratio. On top are the **dream outcome** (how much
the buyer wants the result) and the **perceived likelihood of achievement** (how sure they are it will work for
them). On the bottom are **time delay** (how long until they see it) and **effort and sacrifice** (what they must
do and give up to get there). Raise the top, shrink the bottom, and value climbs.

His sharpest point is about the bottom half. Most businesses compete by promising more. The offers that win
tend to make the result arrive sooner and ask less of the buyer, because speed and ease are far harder for
competitors to copy than a bold promise.

## The Upgrade

The equation tells you what the levers are. It does not tell you which one to pull. Three additions turn it
into a diagnostic.

**1. Score against the buyer's real alternative, not in a vacuum.** April Dunford's positioning work starts with
what a customer would do if you did not exist. That is the reference point for every lever. A course is not
compared with nothing; it is compared with free videos, an AI assistant, or hiring someone. Score each lever
*relative to that alternative*.

**2. Treat the weakest lever as the bottleneck.** The levers multiply. A huge dream outcome multiplied by almost
no belief is still almost nothing, so improving a lever that is already strong barely moves the result. The
lowest score is where the money is.

**3. Let objections tell you the score.** Buyers reveal the weak lever in their own words:

| What they say | Weak lever |
| --- | --- |
| "Is this really worth it?" | Dream outcome |
| "Will this work for someone like me?" | Likelihood |
| "How long until I see something?" | Time delay |
| "How much work is this going to be?" | Effort and sacrifice |

One caution for the current market: bold promises now cost nothing to produce, so buyers discount them heavily.
Belief is usually the scarce lever. Proof that matches the buyer's exact situation beats a bigger claim.

## How to Apply It

1. **Name the alternative.** Write down what your best-fit buyer does today instead of buying from you.
2. **Collect 20 objections.** Pull them from sales calls, emails, chats and "not right now" replies. Use their words.
3. **Tag each objection** with one lever: outcome, likelihood, time or effort.
4. **Count the tags.** The lever with the most objections is your bottleneck. Ignore the rest for now.
5. **Redesign one element to move that lever.** Likelihood: a guarantee, proof from similar customers, a clear
   explanation of the mechanism. Time: a fast first win in the first week. Effort: templates, done-for-you setup,
   fewer decisions.
6. **Rewrite your headline around the fixed lever** and track close rate and refund rate for the next 30 days.

## Worked Example

*Hypothetical business; numbers are illustrative.* Brightline Books sells monthly bookkeeping to trade
contractors for $600 a month. Calls go well, then prospects go quiet.

The owner tags 20 recent objections. Twelve are versions of "my last bookkeeper disappeared on me" — likelihood.
Five ask how long cleaning up a year of backlog will take — time. Only three mention price.

The instinct was to discount. The data says belief is the bottleneck, with time second. So the offer changes,
not the price:

- **Likelihood:** a "caught up in 14 days or your first month is free" guarantee, plus three one-page reports
  from other contractors showing before and after.
- **Time:** a 14-day catch-up sprint with a named person and a date on the calendar.
- **Ongoing proof:** a short money snapshot sent every Friday, so silence never returns.

The new headline leads with the guarantee and the Friday snapshot. Over the next eight weeks the close rate on
qualified calls improves and nobody claims the guarantee — a sign the promise was safe to make all along.

## Common Mistakes

- **Inflating the promise.** If doubt is the problem, a bigger claim makes it worse. Add proof instead.
- **Fixing the lever you enjoy fixing.** Founders love adding features. Follow the objection count, not your taste.
- **Averaging the scores.** A strong average hides a fatal weak lever. Look at the minimum.
- **Saying "fast" and "easy" without showing how.** Name the mechanism: the sprint, the template, the person.
- **Using a guarantee you cannot honor.** Only guarantee what your delivery already achieves most of the time.

## Action Step

Open your last ten lost deals or unanswered proposals. Next to each, write the objection in the buyer's words
and tag it O, L, T or E. Count the letters, circle the winner, and write one sentence describing a change to
your offer that would move that lever this week.

## Quiz

### Q1. Most of your lost prospects say some version of "I'm not sure this would work for my situation." Which change addresses the bottleneck?
- [ ] Add two more bonuses to raise the total value
- [ ] Cut the price by twenty percent
- [x] Add proof from customers in the same situation and a guarantee you can honor
- [ ] Promise a bigger result in the headline

**Why:** The objection signals low perceived likelihood. Proof and risk reversal raise belief; bonuses, discounts and bigger promises act on other levers.

### Q2. Why does improving your strongest lever usually do little for sales?
- [x] The levers multiply, so the weakest one limits the total no matter how strong the others are
- [ ] Buyers only ever care about price
- [ ] Strong levers cannot be improved further
- [ ] The dream outcome is the only lever that matters

**Why:** Because value is a product of the levers, a near-zero score on one of them drags the whole offer down until it is fixed.

### Q3. When you score your offer's levers, what should you compare against?
- [ ] An ideal version of your own product
- [ ] The most expensive competitor in the market
- [ ] Your offer from last year
- [x] What your best-fit buyer would do instead if you did not exist

**Why:** Buyers judge value relative to their real alternative — including doing nothing or doing it themselves — so that is the honest reference point.
````

## Curriculum file format

`content/curriculum/<track>.json`:

```json
{
  "track": "<track id>",
  "overview": "80-700 characters: what this track covers, who it is for, and what changes for them.",
  "outcomes": ["3-5 things a member can do after finishing the track"],
  "modules": [
    {
      "number": 1,
      "title": "Module title",
      "description": "40-400 characters on what this module builds.",
      "lessons": [
        {
          "slug": "lowercase-kebab-case-slug",
          "title": "Specific, benefit-led lesson title",
          "level": "beginner",
          "objective": "What the member will be able to do after this lesson.",
          "baseline": "The source teaching this starts from: person, work and the specific idea.",
          "upgrade": "The specific improvement this lesson adds beyond the baseline."
        }
      ]
    }
  ]
}
```

Exactly 8 modules, each with exactly 5 lessons (40 per track). Slugs and titles are unique within the track.
Modules progress from foundations (mostly `beginner`) through `intermediate` to `advanced` by modules 7-8.

### Renaming a lesson

A lesson's id is `<track>/<slug>`, and everything a member has on a lesson is stored under that id: progress,
quiz results, notes, bookmarks, XP and streak days. To rename a lesson without taking that away:

1. Change the `slug` in the curriculum, rename the file to match, and change the `id` in its frontmatter.
2. Add the old slug to `"formerSlugs"` on the same curriculum entry:

   ```json
   { "slug": "write-your-offer-statement", "formerSlugs": ["offer-statement-basics"], "title": "..." }
   ```

When the library loads (at start-up and on every reload) the server moves what members stored under the old id
to the new one, and links to the old address open the lesson at its new one. A former slug must be a slug, must
not be the slug of a lesson that still exists in the track, and may be listed by one lesson only; the curriculum
validator checks this. Keep the entry for good: a lesson renamed twice lists both old slugs. A rename that is
not declared loses nothing on disk, but members see the lesson as new until the old slug is added; the server
log names the lesson that disappeared.
