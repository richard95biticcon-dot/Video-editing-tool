---
id: "product-marketing/launch-tiering-rubric"
title: "Tier Your Launches So Big News Gets Big Effort and Small News Still Ships"
track: "product-marketing"
module: 3
order: 1
level: "intermediate"
summary: "Score any release on two axes, read its tier off a table, and run a fixed activity menu so launch scope is decided once at kickoff instead of argued in the final week."
objectives:
  - "Score a release on existing-customer impact and market power using evidence rather than enthusiasm"
  - "Assign a launch tier from the scores and apply a fixed activity menu for that tier"
  - "Hold the tier against late pressure with a cap on top-tier launches and a written re-score rule"
builds_on:
  - "Established product marketing practice: launch tiering, where releases are sorted into levels that set the size of the launch"
tags: ["launch-tiering", "product-launch", "go-to-market", "prioritization", "launch-planning"]
updated: "2026-12"
---

## The Core Idea

Launch effort is a budget, and every release draws on it. If the size of each launch is negotiated from scratch, the budget goes to whoever argues hardest, and the releases that could actually change who buys from you get the same half-effort as a settings page. A tiering rubric decides the size once, early, from the facts of the release.

## The Baseline

Launch tiering is long-standing practice in product marketing teams, with no single originator. Releases are sorted into levels, most often three. A Tier 1 is the rare, company-level moment: a new product or a capability that changes what the company can claim. A Tier 2 is a meaningful improvement worth a proper announcement. A Tier 3 is a small change that gets release notes and little else.

The practice exists because the alternatives are both bad. Treat everything as a major launch and the audience learns to ignore you while the team burns out. Treat everything as a release note and important work lands unnoticed.

Where the practice usually falls short is in the sorting. Most teams tier by feel: engineering effort, executive interest, or how excited the product manager is. None of those tells you how much the market will care.

## The Upgrade

The rubric below replaces sorting by feel. It has four parts.

### 1. Score two axes, each from 1 to 3

| Score | Axis A: impact on existing customers | Axis B: power to win new buyers or change perception |
| --- | --- | --- |
| 1 | Few will notice; nobody has to do anything | Gives no new reason to buy |
| 2 | A sizeable segment gets new value or a changed workflow | Removes an objection sales hears often, or opens a sub-segment |
| 3 | Most customers are affected, or anyone must act (migrate, re-learn, pay differently) | Creates a new reason to buy for a segment you could not win before, or changes what category people put you in |

Each score needs one line of evidence: a count of affected accounts, a tally of the objection in lost deals, a named segment. Engineering months are not evidence. A six-month rebuild of the billing engine can be an A1/B1.

### 2. Read the tier off the scores

- **B = 3:** Tier 1.
- **B = 2, or A = 3:** Tier 2.
- **Everything else:** Tier 3.

Axis B decides Tier 1 on purpose. A change that disrupts every customer but attracts nobody new (A3/B1) needs heavy customer communication, not a market moment. It is a Tier 2 whose effort goes to existing accounts.

### 3. Give each tier a fixed menu

| Activity | Tier 1 | Tier 2 | Tier 3 |
| --- | --- | --- | --- |
| Release notes and help article | Yes | Yes | Yes |
| In-product notice to affected users | Yes | Yes | Only if A is 2 or more |
| Customer email | All customers | Affected segment | No |
| Sales and support briefing | Live session plus one-pager | One-pager | Changelog entry |
| Web page | New or rebuilt page | Section updated | No |
| Customer proof | Named story at launch | One quote or result | No |
| Outreach to press, analysts or creators | Yes | No | No |
| Paid promotion and an event or webinar | Yes | Optional, one channel | No |

The menu is the default. Adding an item means naming what gets dropped.

### 4. Protect the decision

- **Cap Tier 1 launches** at a number you can staff, for example two or three a year. If another release scores B3 after the cap is full, bundle it into the next Tier 1 or announce it as a strong Tier 2. Shipping the code is never delayed by the cap; only the size of the announcement is.
- **Set the tier at kickoff.** It changes only if a score changes because a fact changed: scope was cut, proof fell through, a competitor shipped the same thing first. A re-score is written down with the new evidence. A stakeholder wanting more is not a fact.

## How to Apply It

1. **List every release planned for the next two quarters**, one row each.
2. **Score A and B** for each with the product manager, writing the evidence line beside each number.
3. **Read off the tier** and count your Tier 1s against the cap. Resolve any overflow now by bundling or downgrading.
4. **Adapt the menu to your channels** once, then publish the table where product, sales and leadership can see it.
5. **Record tier, scores and evidence in the kickoff note** for each release. That note is what you point to when the scope is challenged.

## Worked Example

*Hypothetical business; numbers are illustrative.* Pawledger sells practice management software to 900 independent veterinary clinics. Three releases are due next quarter, and the head of product wants all three treated as major.

| Release | A | B | Evidence | Tier |
| --- | --- | --- | --- | --- |
| Online pharmacy refills that pet owners request from their phone | 2 | 3 | Lets Pawledger sell to multi-site groups, who named this gap in 11 of 30 lost deals | 1 |
| Redesigned appointment calendar | 3 | 1 | Every clinic uses it daily and must re-learn it; no prospect has asked for it | 2 |
| Dark mode | 1 | 1 | Requested by about 40 users | 3 |

The calendar took the most engineering time, which is why it was assumed to be the big one. Under the rubric it becomes a customer-heavy Tier 2: in-product walkthrough, email to every clinic, a support briefing, and no outside promotion. The refill feature gets the Tier 1 menu, including a named clinic story.

Two weeks before launch the chief executive asks for press outreach on the new calendar. The marketer opens the kickoff note: B is still 1, no fact has changed, and outreach is a Tier 1 activity, so adding it means taking time from the refill launch. The request is declined, and the calendar gets an extra in-product tip instead.

## Common Mistakes

- **Tiering by build effort.** Hard to build and important to buyers are different things. Score the market, not the sprint count.
- **Letting Tier 3 mean nothing ships.** Small releases still get notes and a help article every time. Skipping them is how customers miss features they already pay for.
- **Inflating scores to win budget.** Require the evidence line. A score without one defaults to 1.
- **Treating the cap as a quota.** If only one release earns B3 this year, run one Tier 1.
- **Holding back a finished release to wait for a launch slot.** Ship it; schedule the announcement separately.

## Action Step

Take your last three releases and score each on A and B with one line of evidence per score. Read off the tier the rubric gives and compare it with the launch each actually received. Write one sentence for every mismatch saying what you would have cut or added.

## Quiz

### Q1. A release forces every customer to migrate to a new login method but gives prospects no new reason to buy. How should it be handled?
- [ ] Tier 1, because every customer is affected
- [x] Tier 2, aimed at existing customers
- [ ] Tier 3, because it will not generate pipeline
- [ ] No tier at all, since it is a technical change

**Why:** It scores A3/B1. High customer impact earns Tier 2 and serious customer communication, but without market power there is nothing to announce to the outside world.

### Q2. Your cap of two Tier 1 launches is already used when a third release scores B3. What does the rubric tell you to do?
- [ ] Delay shipping the release until next year
- [ ] Raise the cap, since the release qualifies
- [ ] Downgrade it to Tier 3 so it does not distract
- [x] Ship it on time and either bundle its announcement into the next Tier 1 or run it as a strong Tier 2

**Why:** The cap limits how many top-tier announcements the team and audience can absorb. It governs the size of the announcement, never the release of working product.

### Q3. Ten days before launch, a senior stakeholder asks to move a Tier 2 release up to Tier 1. Which response fits the rule?
- [x] Ask what fact has changed in either score, and re-score in writing only if one has
- [ ] Agree, because senior sponsorship raises a launch's chance of success
- [ ] Refuse, because tiers can never change after kickoff
- [ ] Add the Tier 1 activities quietly and keep the Tier 2 label

**Why:** The tier follows the scores, and scores move only on new evidence. That keeps the decision open to facts while closing it to pressure.
