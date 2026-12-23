---
id: "conversion-optimization/test-archive-program-health-metrics"
title: "Build a Test Archive That Compounds: Institutional Memory for a Team of Any Size"
track: "conversion-optimization"
module: 8
order: 3
level: "advanced"
summary: "Set up a one-page test record, four program measures and a quarterly theme review so every finished experiment changes what you test and believe next."
objectives:
  - "Write a one-page test record that a newcomer could understand a year later"
  - "Calculate four program measures and say what each reveals about how you test"
  - "Run a quarterly review that groups tests by theme and changes the backlog"
builds_on:
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: institutional memory from documented experiments"
  - "Stefan Thomke — Experimentation Works: experimentation as an organizational system in which results outrank seniority"
tags: ["ab-testing", "test-archive", "experimentation-program", "documentation", "program-metrics"]
updated: "2026-12"
---

## The Core Idea

A single test tells you about one change on one page. A record of thirty tests tells you about your customers. Most teams throw the second kind away, because results live in a chat thread and in the memory of whoever ran them. An archive is what turns a string of experiments into a program that gets smarter.

## The Baseline

Kohavi, Tang and Xu devote part of *Trustworthy Online Controlled Experiments* to institutional memory. When every experiment is documented and searchable, an organization can see which kinds of ideas tend to work, avoid repeating failed tests, and give newcomers the reasoning behind the current design.

Stefan Thomke, in *Experimentation Works*, studies companies that run experiments at large scale. His argument is that their advantage comes less from any one test than from the system around testing: shared tools, shared standards, and a culture in which a result can overrule the opinion of the most senior person in the room.

Both describe organizations with platforms, analysts and thousands of experiments a year, not a team running ten.

## The Upgrade

At small scale the archive matters more, not less. You run so few tests that each one is expensive, and forgetting one wastes a month. The scaled-down system has three parts.

### Part 1: The one-page test record

One record per test, filled in at two moments: the top half before launch, the bottom half at the decision.

```
TEST RECORD  #__   Page: ______   Dates: ______ to ______
Theme: ______ (one of your fixed theme labels)

BEFORE LAUNCH
Evidence:      what we observed, and where (poll, recordings, analytics)
Hypothesis:    because [evidence], changing [what] for [whom] will move [metric], because [mechanism]
Screenshots:   control and variation, phone and desktop
Plan:          deciding metric, guardrails, sample needed, stopping rule

AT THE DECISION
Valid?         split check, tracking check, whole weeks: yes / no (why)
Result:        observed difference with its interval
Decision:      ship / do not ship / re-run
What we now believe:  one sentence about customers, not about the page
```

The last line carries the value. "Variation B won" expires when the page changes. "Buyers on this page want to see the syllabus before the price" can guide the next five decisions.

### Part 2: Four program measures

Count these once a quarter.

| Measure | How to count | What it reveals |
| --- | --- | --- |
| Tests concluded | Tests that reached their stopping rule | Your pace of learning |
| Valid conclusion share | Concluded tests that passed validity checks, divided by tests launched | The quality of your setup and discipline |
| Win rate | Valid tests where the variation won, divided by valid tests | How good your ideas are, and how bold |
| Tested share of changes | Significant page changes that went through a test, divided by all significant page changes shipped | How much of the site still changes on opinion |

No measure is a target on its own. A win rate that is very high should make you suspicious rather than proud: it can mean tests are being stopped early or that only safe ideas get tested. A low valid-conclusion share says to fix the plumbing before running anything else.

### Part 3: The quarterly theme review

Give every test one theme from a short fixed list, such as *clarity of offer*, *proof*, *reassurance*, *friction*, *urgency* and *price presentation*. Once a quarter, sort the archive by theme and count wins, losses and flat results in each. Then apply two rules:

- **Three or more valid tests on a theme with no win:** stop generating ideas on that theme until new research gives a reason.
- **Two or more wins on a theme:** move untested pages that share the same problem up the backlog, and look for the next step of the same idea.

## How to Apply It

1. **Choose a home** everyone can search: a shared spreadsheet with one row per test linking to a one-page document is enough.
2. **Fix your theme list** at five to seven labels and write a one-line definition for each.
3. **Backfill** the last five tests from memory and tool exports. Incomplete records are better than none; mark gaps as unknown.
4. **Make the record a gate.** No test launches without the top half; no result is announced without the bottom half.
5. **Calculate the four measures** at the end of the quarter.
6. **Hold the theme review** in under an hour: sort, count, apply the two rules, and re-rank the backlog before leaving the room.

## Worked Example

*Hypothetical business; numbers are illustrative.* Larkrise Garden Rooms sells self-assembly garden office kits online. Its marketing team is three people.

At the end of the quarter the team counts:

- Tests launched: 7. Concluded: 6. One was abandoned when a site redesign interrupted it.
- Valid conclusions: 5. One concluded test failed its split check. Valid conclusion share: 5 of 7, or 71 percent.
- Wins among valid tests: 2, a win rate of 40 percent.
- Significant page changes shipped: 9, of which 4 were tested. Tested share: 44 percent.

The tested share is the uncomfortable number. Five changes went live on opinion, including a new pricing layout. The team agrees that pricing and checkout changes will always be tested from now on.

Then the theme review, across the 11 valid tests in the archive so far:

| Theme | Tests | Wins | Flat | Losses |
| --- | --- | --- | --- | --- |
| Urgency | 4 | 0 | 3 | 1 |
| Clarity of offer | 3 | 2 | 1 | 0 |
| Proof | 2 | 0 | 2 | 0 |
| Friction | 2 | 1 | 1 | 0 |

Urgency has four valid tests and no win, so the first rule applies: no more deadline and countdown ideas until research suggests otherwise. Both clarity wins involved showing the stage-by-stage build guide before the price. The "what we now believe" lines say the same thing twice: buyers want to see how much work the build is before committing. Three kit pages still hide the build guide, and they move to the top of the backlog.

## Common Mistakes

- **Recording only winners.** Losses and flat results are what stop you repeating a test. Record every one.
- **Writing the belief as a description of the page.** Rephrase until the sentence is about the customer.
- **Letting themes multiply.** Thirty labels with one test each show no pattern. Keep the list short and fixed.
- **Treating win rate as a performance score.** People will then test only sure things. Judge the program on valid conclusions and learning.
- **Storing the archive inside the testing tool.** Tools get switched. Keep records in a format you own.

## Action Step

Create the archive now: a spreadsheet with columns for test number, page, dates, theme, valid, result, decision and belief. Fill in one row for your most recent test, and write its "what we now believe" sentence about the customer.

## Quiz

### Q1. A team's archive shows a win rate of 85 percent over twenty tests. What is the best first response?
- [ ] Raise the testing budget, since the ideas are clearly strong
- [x] Check stopping rules and how bold the tested ideas are
- [ ] Stop testing, because almost everything wins anyway
- [ ] Lower the significance threshold to find even more wins

**Why:** An unusually high win rate often comes from stopping tests early or testing only safe changes. It is a prompt to inspect discipline and ambition, not proof of brilliance.

### Q2. Which "what we now believe" entry will be most useful a year from now?
- [ ] The green button beat the blue button
- [ ] Variation B won with a strong result
- [ ] The new page performed better on phones than the old one did in the same weeks
- [x] First-time buyers hesitate until they see a delivery date

**Why:** A belief stated about customers and their reasons transfers to other pages and later decisions. Statements about a specific variation stop being useful when the page changes.

### Q3. Your theme review shows five valid tests on "price presentation" with no wins, and two wins from three tests on "reassurance". What should change in the backlog?
- [ ] Add more price presentation ideas, since a win is overdue
- [ ] Remove reassurance ideas, because that theme is already solved
- [x] Pause price presentation ideas and promote untested pages with the same reassurance problem
- [ ] Nothing, because each test should be judged only on its own

**Why:** Repeated results on a theme are evidence about your customers. A theme with no wins is paused until research gives a new reason, while a theme with repeated wins is extended to pages that share the problem.
