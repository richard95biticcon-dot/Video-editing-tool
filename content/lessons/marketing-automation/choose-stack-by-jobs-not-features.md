---
id: "marketing-automation/choose-stack-by-jobs-not-features"
title: "Pick a Marketing Stack by the Jobs It Must Do, Not the Feature List"
track: "marketing-automation"
module: 7
order: 1
level: "intermediate"
summary: "Score candidate tools on your ten real workflows and their three-year cost, then use a simple rule to choose between all-in-one and specialist tools."
objectives:
  - "List the ten workflows a stack must run and score each candidate tool on those alone"
  - "Calculate total cost of ownership including admin hours and the cost of switching later"
  - "Apply a decision rule for all-in-one versus specialist tools based on who will maintain them"
builds_on:
  - "Scott Brinker — Martec's Law: technology changes faster than organizations can absorb"
tags: ["martech-stack", "tool-selection", "total-cost-of-ownership", "marketing-ops"]
updated: "2026-12"
---

## The Core Idea

A tool is worth what it does for the handful of workflows your business runs every week, minus what it costs to keep running. Feature lists measure neither. Choose by scoring each candidate on your own workflows and its full cost, and most tool decisions stop being arguments about demos.

## The Baseline

Scott Brinker, who writes the Chief Martec blog, proposed what he calls Martec's Law: technology changes very quickly, while organizations change slowly. The gap between what tools can do and what a team has absorbed keeps widening.

His conclusion is about strategy, not shopping. Since you cannot adopt everything, the real management job is deciding which changes your organization will take on and which it will deliberately let pass. Every tool you add spends some of a limited budget of attention, training and habit change.

That explains a familiar pattern: a team buys a powerful platform, uses a small slice of it, and concludes the tool was the wrong one. Often the tool was fine. The team's capacity to absorb it was the constraint.

## The Upgrade

Martec's Law says to choose deliberately. It does not say how. The scorecard below turns it into a selection method with three parts.

### Part 1: Score on your ten workflows only

A workflow is a repeatable job with a start and an end, such as "web inquiry arrives, gets an instant reply, is assigned, and has a task due within an hour." Write the ten your stack must run. Weight each 1-3 by how close it sits to revenue. Score every tool 0-3 per workflow:

| Score | Meaning |
| --- | --- |
| 0 | Cannot do it |
| 1 | Possible with a workaround or a third-party connector |
| 2 | Does it natively with setup your team can do |
| 3 | Does it natively, and you watched it run with your data in a trial |

A 3 requires that you built the workflow yourself in a trial. A salesperson's demo earns at most a 2. Features outside the ten workflows score nothing, however impressive.

### Part 2: Three-year total cost of ownership

```text
TCO (3 years) = subscription at your expected contact and user count
              + setup and migration (hours x hourly cost, plus any consultant)
              + admin hours per month x 36 x hourly cost
              + connectors and add-ons needed to cover gaps
              + exit cost (hours to export data and rebuild automations elsewhere)
```

Price the subscription at the size you expect to reach, not the entry tier. Estimate exit cost honestly: ask what you can export, in what format, and whether automations and history come with it. A tool that is cheap to enter and expensive to leave is not cheap.

Then compare **weighted workflow score per 1,000 of TCO**, alongside the raw score. Reject any tool that scores 0 on a workflow weighted 3, whatever its total.

### Part 3: The all-in-one versus specialist rule

Specialist ("best-of-breed") tools usually do one job better. Each one adds an integration someone must own. So the deciding question is who maintains the stack.

- **No one has operations as a named part of their job:** choose an all-in-one, even if it scores lower on some workflows. Integrations without an owner break quietly.
- **One person owns operations part-time:** all-in-one core, plus at most one or two specialists, each allowed only if it beats the core by 2 points on a weight-3 workflow.
- **A dedicated operations person or team:** specialists are reasonable where they win clearly, with the CRM as the hub.

This rule is a judgment, not a law. Its purpose is to keep your stack within what your team can absorb, which is Brinker's point applied to your payroll.

## How to Apply It

1. **Write the ten workflows.** Use verbs and endpoints. Pull them from what already happens weekly, not from what you hope to do one day.
2. **Weight them 1-3** by closeness to revenue. Limit yourself to three or four workflows at weight 3.
3. **Shortlist three tools** and run a trial of each. Build your two highest-weighted workflows in every trial.
4. **Score each tool 0-3 per workflow** and multiply by the weight.
5. **Fill in the TCO formula** for each. Ask the vendor in writing about export formats and pricing at your projected size.
6. **Apply the maintenance rule** to decide all-in-one or specialist, then pick the highest value option that passes the weight-3 veto.
7. **Write down what you chose not to adopt** and a date to revisit it.

## Worked Example

*Hypothetical business; numbers are illustrative.* Gritstone Climbing runs two indoor climbing gyms selling classes and memberships. The owner and one gym manager share marketing; nobody has operations in their title.

Their weight-3 workflows: trial-class inquiry to booked class, class reminder and no-show follow-up, and trial attendee to membership offer. Seven others, such as birthday-party inquiries and lapsed-member outreach, are weighted 1 or 2.

They trial three options:

| Option | Weighted score (max 60) | 3-year TCO | Score per 1,000 |
| --- | --- | --- | --- |
| All-in-one gym platform | 44 | 9,000 | 4.9 |
| Specialist CRM + email tool + booking tool | 52 | 16,500 | 3.2 |
| Booking tool plus spreadsheets | 27 | 6,000 | 4.5 |

The specialist stack wins on raw score. Its TCO is higher mainly because of admin time: three tools, two connectors, and an estimated six hours a month keeping them aligned. The spreadsheet option scores 0 on no-show follow-up, a weight-3 workflow, so it is vetoed.

With no operations owner, the rule points to the all-in-one. They choose it, and record one deferred item: revisit a specialist email tool in twelve months if the manager's role grows to include operations.

## Common Mistakes

- **Scoring from the demo.** Demos show the best path. Build your own workflow in a trial before giving a 3.
- **Counting features you might use someday.** If it is not one of the ten workflows, it scores nothing. Add it to the revisit list instead.
- **Leaving admin hours out of cost.** People's time is usually the largest line in TCO. Estimate it, even roughly.
- **Ignoring the exit.** Ask about data export before you sign, when the vendor is most willing to answer.
- **Buying for the team you plan to hire.** Choose for who maintains the stack today; revisit when that changes.

## Action Step

Open a blank document and write your ten workflows, one line each, in the form "trigger, then steps, then end state." Mark each with a weight from 1 to 3. Then score the tool you use today from 0 to 3 on each. You now have a baseline any replacement must beat.

## Quiz

### Q1. A tool scores highest overall on your scorecard but scores 0 on a workflow you weighted 3. What should you do?
- [ ] Choose it, because the total is what matters
- [ ] Lower that workflow's weight to 1, since the tool's strength elsewhere suggests it matters less than you thought
- [x] Reject it, or confirm a tested way to cover that workflow before reconsidering
- [ ] Choose it and plan to handle that workflow by memory

**Why:** A weight-3 workflow sits next to revenue, so a tool that cannot run it fails the veto regardless of its total. Changing the weight to fit the result defeats the scorecard.

### Q2. Two founders with no operations role are deciding between an all-in-one platform and three specialist tools that score slightly higher. Which choice fits the maintenance rule?
- [x] The all-in-one, because nobody is assigned to own the integrations
- [ ] The specialists, because raw workflow score should decide
- [ ] The specialists, because off-the-shelf connectors mean the integrations need no ongoing attention
- [ ] Neither, until they can afford an enterprise platform

**Why:** Specialist tools add integrations that need an owner. Without one, the stack exceeds what the team can absorb, which is the constraint Martec's Law describes.

### Q3. Which item is most often missing when a team compares tools on price?
- [ ] The monthly subscription fee
- [ ] The number of email templates included
- [ ] The discount for annual billing
- [x] Admin hours and the cost of leaving the tool later

**Why:** Subscription price is visible on the pricing page. Ongoing admin time and exit cost are not, yet they often decide which option is truly cheaper over three years.
