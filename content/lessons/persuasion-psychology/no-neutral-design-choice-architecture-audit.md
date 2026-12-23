---
id: "persuasion-psychology/no-neutral-design-choice-architecture-audit"
title: "There Is No Neutral Design: Audit the Choice Architecture You Already Have"
track: "persuasion-psychology"
module: 6
order: 1
level: "intermediate"
summary: "Score one real decision point on Easy, Attractive, Social and Timely, then mark who each element favors so you can fix the architecture nobody chose."
objectives:
  - "List every element of one decision point that shapes what people choose"
  - "Score that decision point on the four EAST dimensions using evidence rather than taste"
  - "Label each element by who it benefits and decide what to keep, fix or remove"
builds_on:
  - "Richard Thaler and Cass Sunstein — Nudge: choice architecture and the absence of a neutral design"
  - "Behavioural Insights Team — EAST: Easy, Attractive, Social, Timely"
tags: ["choice-architecture", "nudge", "east-framework", "audit", "conversion"]
updated: "2026-12"
---

## The Core Idea

Every page where a customer picks something already has an order, a highlighted option, a pre-filled field and a
number of steps. Somebody put them there, often by accident, and each one tilts the choice. You cannot opt out of
influencing the decision; you can only find out what your current design is doing and decide whether you would
defend it.

## The Baseline

In *Nudge*, Richard Thaler and Cass Sunstein call the person who arranges a choice a **choice architect**: anyone
who decides how options are presented. Their central claim is that there is no neutral arrangement. Something has
to come first in the list. Some option has to be what happens when the person does nothing. The form has to have
some number of fields. Each of these affects what people pick, whether or not the architect meant it to.

They define a **nudge** as a feature of that arrangement that changes behavior predictably without forbidding any
option or meaningfully changing the incentives. People stay free to choose otherwise. The practical conclusion is
that "we just show the options and let customers decide" describes nothing real. The only open question is
whether the influence is deliberate.

## The Upgrade

*Nudge* gives you the lens but no worksheet. Two additions turn it into an audit you can finish in an hour.

**1. Use EAST as the scoring grid.** The Behavioural Insights Team, which began as a unit inside the UK government, condensed its
practical experience into four prompts: to encourage a behavior, make it **Easy, Attractive, Social and
Timely**. It was written as a design checklist. Used in reverse, it works as a scorecard for a decision point
that already exists.

| Dimension | Question to score | 0 | 1 | 2 |
| --- | --- | --- | --- | --- |
| Easy | How much effort and thought does the best-fit option take? | Customer must work it out alone | Clear but slow | Obvious and quick |
| Attractive | Does attention land on what helps the customer decide? | Attention goes to decoration or upsell | Mixed | Key differences stand out |
| Social | Is there honest evidence of what similar customers choose? | None, or vague | Present but generic | Specific to this customer type |
| Timely | Is the question asked when the customer can answer it? | Asked too early or too late | Workable | Asked when information and motive are both present |

Score with evidence: session recordings, support questions, drop-off by step. A score you cannot back with an
observation is a guess, so mark it as one.

**2. Add a "who benefits" column.** EAST measures how effective a design is at producing a behavior. It is silent
on whose behavior goal that is. So list every element of the decision point and tag it:

- **C** — helps the customer choose well, at some cost or no gain to you
- **B** — helps the business only
- **Both** — the customer gets a better decision and you get a better outcome
- **?** — nobody can say why it is like this

The "?" rows are the accidental architecture: the plan order inherited from a template, the field a developer
made mandatory three years ago. The **B** rows deserve the hardest look. Apply one test: would you be comfortable
explaining this element to the customer's face? If not, it is a candidate for removal, and it is probably costing
you in refunds or resentment that the conversion report never shows.

**Decision rule:** fix "?" rows first (cheap, no trade-off), then the lowest EAST score, then every **B** row
that fails the face-to-face test.

## How to Apply It

1. **Pick one decision point.** One screen or one conversation: a plan picker, booking form, checkout, quote call.
2. **Inventory the elements.** Write a row for each: option order, what is highlighted, what is pre-selected,
   required fields, number of steps, labels, what is shown before and after, what happens if the person does nothing.
3. **Tag each row** C, B, Both or ?. Do it with one colleague; disagreements are findings.
4. **Score the four EAST dimensions** 0-2 and write the evidence beside each score.
5. **Choose three changes** using the decision rule, and record the measure you will watch for each: completion
   rate, the mix of options chosen, and a regret signal such as downgrades or refund requests within 30 days.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tidewater Desks is a coworking space with three memberships:
Day Pass Pack ($120), Flex ($240 a month, 10 days) and Resident ($420 a month, unlimited). The membership page
was built from a template two years ago.

The manager and the community lead inventory eleven elements. A sample:

| Element | Tag | Note |
| --- | --- | --- |
| Resident listed first and labelled "Most popular" | B | 22% of members hold it; the label is not true |
| Flex described only as "10 days" | ? | No one knows why days-per-week is missing |
| Start date pre-filled as today | ? | Template default; several members asked to move it |
| Free tour button below the fold | C | Helps, but few see it |
| "Pause any month" policy shown on plan cards | Both | Reduces fear, reduces churn |

EAST scores: Easy 1 (people email to ask which plan suits three days a week), Attractive 0 (the eye goes to a
banner about meeting-room credits), Social 0 (the only social cue is the inaccurate label), Timely 1 (the page
asks for a commitment before the tour).

Three changes follow, in the order the decision rule sets. The two "?" rows come first: each plan gets a "best
if you come in..." line, and the start date is left for the member to pick. Next come the lowest scores,
Attractive and Social: the tour button takes the banner's place above the plan cards, and the false label is
replaced with a true one, "Most chosen by people here 2-3 days a week" on Flex, which the member data supports.
That swap also deals with the B row that failed the face-to-face test. They will watch plan mix, sign-up completion and downgrades in the first 60 days.

## Common Mistakes

- **Auditing the whole funnel.** You end up with forty vague rows. Do one decision point thoroughly.
- **Scoring from the designer's chair.** You know the product, so everything looks easy. Use recordings, support
  tickets or five-minute observations of real people.
- **Treating B rows as automatically bad.** A business has to earn money. The problem is a B element that works
  against the customer or relies on them not noticing.
- **Fixing a false social cue by inventing a nicer one.** If you lack data on what similar customers choose, score
  Social 0 and leave it blank until you have it.
- **Skipping the question mark rows.** They feel trivial, and they are where most accidental steering lives.

## Action Step

Open your most important decision page. In a two-column table, list ten elements on it and tag each C, B, Both
or ?. Circle every "?" and the one B row you would least like to explain to a customer. That short list is your
next design ticket.

## Quiz

### Q1. A colleague says the checkout should stay as it is because "we don't want to manipulate anyone, we just present the options." What is the most accurate reply?
- [ ] Agree, since leaving the page untouched avoids influencing customers
- [x] The current layout already steers choices, so the real decision is whether that steering is examined
- [ ] Nudging is only a concern for governments, not small businesses
- [ ] Randomize the order of options so that the page becomes neutral

**Why:** Order, defaults and emphasis exist whether or not anyone chose them. Declining to look at them does not remove their effect.

### Q2. Your audit finds an element tagged "?": the annual plan toggle is switched on when the pricing page loads and nobody knows who set it. What should you do first?
- [ ] Leave it, because annual plans bring in more cash
- [ ] Score it under Social and move on
- [ ] Remove the annual plan entirely
- [x] Decide deliberately what the starting state should be and who it serves, then tag it again

**Why:** A "?" element is architecture nobody chose. The fix is a conscious decision with a stated beneficiary, which may or may not keep the current setting.

### Q3. A booking form scores 2 on Easy, Attractive and Timely, and most of its elements are tagged B. What does that combination tell you?
- [x] It drives a behavior that mainly serves the business, so the B rows need the face-to-face test
- [ ] The form is finished, because three top scores show that customers find it easy, clear and well timed
- [ ] EAST scores are unreliable and should be ignored
- [ ] The form needs more social proof to balance it

**Why:** EAST measures how well a design drives behavior, not whose interest that behavior serves. High scores with mostly B tags is the pattern that calls for the closest scrutiny.
