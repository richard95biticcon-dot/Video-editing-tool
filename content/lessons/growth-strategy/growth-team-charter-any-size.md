---
id: "growth-strategy/growth-team-charter-any-size"
title: "Who Owns Growth? Write a Growth Charter for a Team of Any Size"
track: "growth-strategy"
module: 7
order: 1
level: "intermediate"
summary: "Write a one-page charter that names who owns growth, the metric they answer for, what they may change and what they can ship without asking anyone."
objectives:
  - "Map the six growth team roles onto the people you actually have, including a solo operator or an agency-client pair"
  - "Write a one-page growth charter covering the metric owned, the surfaces in scope and the decision rights"
  - "Spot a growth role that carries responsibility without authority and correct it before work starts"
builds_on:
  - "Sean Ellis and Morgan Brown — Hacking Growth: the cross-functional growth team"
tags: ["growth-team", "growth-charter", "decision-rights", "roles", "operating-rhythm"]
updated: "2026-12"
---

## The Core Idea

Growth stalls when the person asked to move a number is not allowed to touch the things that move it. A growth charter is one page that settles this in advance: which metric is owned, which parts of the business may be changed, and what can go live without permission. It works the same for a team of eight and a team of one.

## The Baseline

In *Hacking Growth*, Sean Ellis and Morgan Brown argue that growth is not a marketing job. The biggest gains usually sit where functions meet: a signup flow belongs to product, the ad that feeds it belongs to marketing, and the data that explains the drop-off belongs to an analyst. In a normal org chart nobody owns the whole path, so nobody fixes it.

Their answer is a cross-functional growth team with six kinds of contributor: a **growth lead** who sets the focus and runs the process, a **product** person, **engineering**, **marketing**, **design** and **data analysis**. The team shares one goal and runs experiments across the boundaries that usually separate those departments.

The model assumes a company large enough to staff it and senior enough backing to let the team change the product. Most members of this community have neither.

## The Upgrade

Two changes make the idea usable at any size.

### 1. Roles are hats, not headcount

Each role answers a question. Someone must answer all six, even if it is the same person on different days.

| Role in the book | The question the hat answers | Solo or two-person version |
| --- | --- | --- |
| Growth lead | What are we focused on, and what runs next? | The owner of the charter |
| Product | Can we change what the customer gets or experiences? | Whoever controls the offer and onboarding |
| Engineering | Can we build it? | Whoever can edit the site, the forms and the automations |
| Marketing | Can we reach people and say it well? | Whoever runs channels and writes copy |
| Design | Will it be clear and usable? | Templates, plus a fixed review checklist |
| Analysis | What happened, honestly? | Whoever pulls numbers, on a set day each week |

When you work alone, the risk is that the analysis hat never goes on, because the same person who built the test wants it to win. Put a day on it. In an **agency-client pairing**, the agency usually holds marketing, design and analysis, while the client holds product and engineering. That split is exactly the silo the book warns about, so the charter has to bridge it in writing.

### 2. The charter states authority, not just responsibility

Sort every surface (a place the customer meets the business) into three lists.

```text
GROWTH CHARTER — [business], valid until [date]

Owner:            [one name]
Metric owned:     [one metric, current value, source of truth]
Counter-metric:   [what must not get worse, and its floor]

Hats:             Lead: __  Product: __  Build: __
                  Marketing: __  Design: __  Analysis: __

GREEN — ship without approval:
  [surfaces + limits, e.g. landing pages, emails to non-customers]
AMBER — ship after a 48-hour objection window:
  [surfaces, e.g. onboarding sequence, intro offer wording]
RED — needs a decision from [name]:
  [surfaces, e.g. list prices, contract terms, brand name]

Budget:           [amount per month the owner can spend unasked]
Tie-breaker:      [name], answers within [n] working days
Review date:      [date]
```

Then run the **authority test**: for the metric owned, list the three surfaces that influence it most. If none is green, or fewer than two are green or amber, the owner has a reporting job, not a growth job. Either move a surface up a colour or change the metric to one the owner can actually reach.

The amber rule matters most. Silence after 48 hours counts as consent, which gives the cautious party a veto without giving them a bottleneck.

## How to Apply It

1. **Name one owner.** Shared ownership of a growth metric means nobody is asked why it did not move.
2. **Pick the metric and its counter-metric.** Use a number the owner sees weekly, with one agreed source.
3. **Assign the six hats.** Write a name beside each. A blank is a risk; note how you will cover it.
4. **List every customer-facing surface** and colour it green, amber or red with the person who currently controls it.
5. **Run the authority test** and renegotiate until it passes.
6. **Set a budget, a tie-breaker and a review date** no more than 90 days out, then both parties sign.

## Worked Example

*Hypothetical business; numbers are illustrative.* Harbor Reformer runs three Pilates studios. The owner, Ines, hires a freelance marketer, Tom, to grow memberships. After two months Tom has doubled trial bookings, yet memberships are flat. He can change ads and the booking page, but the trial itself, the follow-up at the front desk and the membership price are untouchable.

They write a charter. Metric owned: trial-to-member conversions per month, currently 22. Counter-metric: members cancelling inside 60 days, which must stay under 5 a month.

Hats: Tom takes lead, marketing, design and analysis. Ines holds product. The studio manager holds build, because she controls the booking software.

The first colour pass fails the authority test: the three biggest influences on conversion (the trial format, the follow-up message, the intro price) are all red. They renegotiate. The follow-up message goes green. The trial format goes amber. Intro pricing stays red, with Ines committing to answer within three working days. Tom gets a set monthly amount to spend unasked.

In the next cycle Tom rewrites the follow-up and proposes swapping a single free class for a paid two-week trial. Ines raises no objection inside the window, so it runs.

## Common Mistakes

- **Chartering a metric the owner cannot reach.** Run the authority test before agreeing the number, not after a bad quarter.
- **Leaving the analysis hat with whoever built the test and no fixed day.** Schedule the read-out, or ask a second person to check the numbers.
- **Making everything amber.** An objection window on trivial changes slows the work. Keep reversible, low-reach surfaces green.
- **Writing the charter once.** Scope should widen as trust builds. Revisit the colours at each review date.
- **Treating red as forbidden.** Red means someone else decides, by a deadline. Name the person and the response time.

## Action Step

Copy the template and fill in only three lines: the owner, the metric owned, and the three surfaces that most influence it with the colour each has today. If the authority test fails, write the one sentence you will send to the person who can move a surface up a colour.

## Quiz

### Q1. An agency is hired to increase qualified demo requests. It controls ads and landing pages; the client controls the demo form, the pricing page and lead routing. Requests rise but qualified ones do not. What should the charter change first?
- [ ] Add a second metric so the agency reports on more of the funnel
- [x] Move at least one surface that shapes lead quality, such as the form, into green or amber for the agency
- [ ] Increase the ad budget so volume makes up for quality
- [ ] Replace the owner with someone on the client side

**Why:** The agency owns a metric whose main influences are all outside its reach. The authority test says to move a surface or change the metric, and more reporting or spend does neither.

### Q2. You run a one-person business and wear all six hats. Which hat most needs a rule of its own?
- [ ] Marketing, because channels take the most time
- [ ] Design, because templates look generic
- [ ] Growth lead, because one person cannot prioritise
- [x] Analysis, because the person who built the test is inclined to read it kindly

**Why:** Solo operators rarely skip the building. They skip or soften the honest read-out, so it needs a fixed day and ideally a second pair of eyes.

### Q3. What is the purpose of the 48-hour objection window on amber surfaces?
- [x] It lets a stakeholder block a risky change without every change waiting on their approval
- [ ] It guarantees the stakeholder reviews every test in detail
- [ ] It removes the stakeholder from decisions about those surfaces
- [ ] It gives the growth owner time to gather more data before launch

**Why:** Silence counts as consent, so the cautious party keeps a veto while the default outcome is that work ships.
