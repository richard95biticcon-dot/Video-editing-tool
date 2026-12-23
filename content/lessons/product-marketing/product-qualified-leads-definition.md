---
id: "product-marketing/product-qualified-leads-definition"
title: "Product-Qualified Leads: Tell Sales Which Free Users Are Ready for a Conversation"
track: "product-marketing"
module: 6
order: 3
level: "intermediate"
summary: "Write a three-part definition of a product-qualified lead, backtest it against accounts that did and did not pay, and hand sales a rule and a script they can use."
objectives:
  - "Write a product-qualified lead definition that combines customer fit, a core-value usage threshold and an intent signal"
  - "Backtest the definition on past accounts using precision and coverage before sales acts on it"
  - "Set a handoff rule with a helpful-first outreach script and a monthly false-positive review"
builds_on:
  - "Established practice in product-led growth: the product-qualified lead, an account whose product behavior signals readiness to buy"
tags: ["product-qualified-leads", "product-led-growth", "lead-qualification", "sales-handoff", "free-users"]
updated: "2026-12"
---

## The Core Idea

When hundreds of people use your product for free, the question for sales is which twenty to call this week. A product-qualified lead (PQL) is the answer: an account whose behavior inside the product suggests it is ready to buy. The definition is only worth having if it has been checked against what past accounts did, because a wrong one sends sellers to interrupt people who were doing fine alone.

## The Baseline

Product-led companies qualify leads differently from companies that rely on forms and content. A marketing-qualified lead is judged by what someone did around the product: downloaded a guide, attended a webinar. A PQL is judged by what they did in it.

The usual approach is to pick an activation event or a usage score, flag accounts that cross it, and pass them to sales. Where this goes wrong is predictable: the event is chosen in a meeting because it sounds meaningful, nobody tests it, and sales gets a list in which heavy users who will never pay sit beside good prospects.

## The Upgrade

### A three-part definition

Usage alone is not readiness. A student can be your most active user. Require all three parts:

```text
An account is a PQL when:
1. FIT:    it matches [firmographic rule: size, industry, role, region]
2. USAGE:  it has [done the core-value action] at least [N] times in [period]
3. INTENT: it has done at least one of [hit a plan limit / invited colleagues /
           viewed pricing or a paid feature / asked a question about plans]
```

Fit removes accounts that could never buy. Usage must be the action that delivers the core value, not logins. Intent shows the account is reaching the edge of free.

### The backtest

Before sales sees a single PQL, apply the definition to history. Take accounts that signed up six to twelve months ago, long enough for the outcome to be known. Mark which ones would have met the definition in their first 30 days, and which ones later paid. Then calculate two numbers:

| Measure | Formula | What it tells you |
| --- | --- | --- |
| Precision | PQLs that paid / all PQLs | How often a flagged account is worth a call |
| Coverage | Payers that were PQLs / all payers | How many real buyers the definition catches |

Compare precision with the **base rate**, the share of all signups that paid. A definition is useful when precision is several times the base rate and coverage is high enough that sales is not missing most buyers. If precision is low, tighten the usage threshold or the fit rule. If coverage is low, widen the intent signals, unless the missed buyers convert without help.

A caution: a backtest shows association, not cause. It tells you which accounts tended to pay, not that calling them made the difference. Hold back a small share of PQLs from outreach for a quarter to see whether contact changes the outcome.

### The handoff rule and script

Write the rule in one line: who is notified, within how long, with what context.

The first message should be useful even if the person never replies:

```text
Subject: Your [limit / thing they are doing] in [product]

Hi [name], I saw your team has [specific usage, in their terms] and is close to
[the limit they are approaching]. Two things that may help:
- [a concrete tip that works on the free plan]
- [what happens at the limit, stated plainly]
If it would be useful to talk through [the scaling need], I am glad to. If not,
no reply needed.
```

Say what you can see; outreach that pretends to be a coincidence feels intrusive. Make sure your privacy notice covers this use of product data; rules differ by country, and this is not legal advice.

### The monthly review

Each month, pull every PQL that sales contacted and that did not progress. Tag the reason: wrong fit, not the decision maker, too early, already self-serving. The most common tag tells you which part of the definition to tighten.

## How to Apply It

1. **Name the core-value action** in one phrase a customer would recognise.
2. **Draft the three parts** using the template, with a first guess at the threshold.
3. **Pull a historical cohort** and mark PQL yes or no and paid yes or no for each account.
4. **Calculate precision, coverage and the base rate.** Adjust the threshold and re-run until precision clearly beats the base rate.
5. **Write the handoff rule and the script**, and agree a response time with the sales lead.
6. **Schedule the false-positive review** for the same day each month.

## Worked Example

*Hypothetical business; numbers are illustrative.* Buffcheck is a quality-check app for commercial cleaning companies. Supervisors complete a checklist on a phone at each client site; the paid plan adds unlimited sites and company-wide reporting at $40 per user a month.

Sales currently calls anyone who logs in five times, and reps complain that most are sole traders with one contract.

Product marketing drafts a definition. Fit: a cleaning company with 20 or more employees. Usage: at least 10 completed site checks in 14 days. Intent: a third site created (free allows three), or two or more colleagues invited.

The backtest uses 800 accounts from last spring. Sixty-four eventually paid, a base rate of 8 percent. The definition flags 90 accounts, of which 45 paid.

- Precision: 45 / 90 = 50 percent, about six times the base rate.
- Coverage: 45 / 64 = 70 percent.

The 19 payers it missed mostly upgraded by card without any contact, so the team leaves them to self-serve. Under the old five-login rule, 400 accounts were flagged and 52 paid: 13 percent precision.

The script goes out: "I saw your team completed 14 site checks across three sites this fortnight and has reached the free site limit. You can archive a site you no longer clean to free a slot. If you are taking on more sites, I can show how company reporting works." The first monthly review finds a third of the non-progressing PQLs were supervisors with no buying authority, so the script gains a line asking who handles software for the firm.

## Common Mistakes

- **Defining readiness by activity alone.** Add the fit rule, or your best PQLs will be people who cannot buy.
- **Picking the threshold in a meeting.** Backtest it, and state precision next to the base rate.
- **Opening with a pitch.** Lead with help that works on the free plan, then offer the conversation.
- **Never revisiting the definition.** Plans, limits and segments change. Run the false-positive review monthly and the backtest twice a year.

## Action Step

Fill in the three-part template for your product with your best current guesses. Then list ten accounts that paid and ten similar-sized accounts that did not, and mark which would have met the definition in their first 30 days. Count the matches in each group.

## Quiz

### Q1. Your backtest shows a definition with 9 percent precision when 8 percent of all signups pay. What should you conclude?
- [ ] The definition is working, because precision is above the base rate
- [ ] Sales should call more of the flagged accounts
- [ ] The base rate is too low to qualify leads from product data
- [x] The definition barely separates buyers from other signups

**Why:** Precision close to the base rate means a flagged account is hardly more likely to pay than a random signup, so sales time is not being directed anywhere useful.

### Q2. An account from a 300-person company in your target industry has two users who logged in once. They viewed the pricing page. Is it a PQL under the three-part definition?
- [ ] Yes, because fit and intent are both present
- [x] No, because the usage threshold has not been met
- [ ] Yes, because pricing-page views are the strongest signal
- [ ] No, because large companies never convert from free plans

**Why:** All three parts are required. Without real use of the core-value action there is nothing proven to build the conversation on; marketing can nurture the account until usage appears.

### Q3. In the monthly review the most common tag is "already self-serving": these accounts did not answer the outreach and upgraded by card on their own. What is the sensible change?
- [x] Exclude accounts on a clear self-serve path and focus sales on those needing a scaling conversation
- [ ] Increase the number of calls to every PQL
- [ ] Remove the intent signal from the definition
- [ ] Stop tracking false positives, since these accounts paid anyway

**Why:** Those accounts would have paid without a seller, so the outreach added cost without changing the result. Sales effort belongs where a conversation makes the difference.
