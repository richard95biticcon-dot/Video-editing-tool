---
id: "retention-ltv/expansion-readiness-signals"
title: "Expand Only After Success: Readiness Signals That Tell You When to Offer More"
track: "retention-ltv"
module: 7
order: 3
level: "advanced"
summary: "Use a three-signal readiness check to decide which accounts get an expansion offer, and split net revenue retention so growth cannot hide a leak."
objectives:
  - "Define three observable readiness signals for your own product or service"
  - "Apply a rule that routes at-risk accounts to help instead of an offer"
  - "Report gross retention and expansion separately and read what the split reveals"
builds_on:
  - "Lincoln Murphy — customer success: success milestones and expansion as the logical next step after an achieved outcome"
tags: ["expansion-revenue", "net-revenue-retention", "customer-success", "upsell-timing", "b2b"]
updated: "2026-12"
---

## The Core Idea

An expansion offer is a request for more trust, so it only works on customers who have already been paid back for the trust they gave you. Offered after a visible win, more seats or a higher plan feels like the obvious next move. Offered to an account that is struggling, the same offer reads as a company that cares about its invoice more than their result, and it can speed up the cancellation it was meant to offset.

## The Baseline

Lincoln Murphy, whose writing shaped much of modern customer success practice, frames a customer's journey as a series of **success milestones**: points where the customer has achieved something they set out to achieve. His guidance on expansion follows from that. The best time to present an upgrade, an add-on or a larger commitment is straight after a milestone, when the customer has fresh evidence that working with you pays off and the next step is a logical continuation of what they just did.

The corollary is that expansion is not a calendar event. Offers tied to a renewal date, a quarter-end target or a sales rep's quota arrive when the vendor needs them, not when the customer is ready.

This is right, and hard to run. Murphy himself notes that not every milestone is a moment to sell more, and telling them apart leaves three questions open: how do you know the outcome really landed, is there a real reason to buy more, and is anyone with authority paying attention?

## The Upgrade

### The expansion-readiness check

Score each account on three signals. Each is yes or no, and each must be observable in your records, not a feeling.

| Signal | Yes means | Where to look |
| --- | --- | --- |
| **Outcome achieved** | The result the customer said they wanted has happened, and they have acknowledged it | Their success plan, a review meeting, a written reply |
| **Usage near a limit** | They are at roughly 80% or more of a seat, volume or feature limit for two periods running, or are working around a missing capability | Usage data, support tickets, requests |
| **Engaged decision-maker** | A person who can approve spending has attended a review or replied to you within the last 60 days | Meeting notes, email history |

Set the exact thresholds to fit your product; 80% and 60 days are starting points.

**The decision rule:**

- **Three of three:** make the offer now, framed around the outcome they just reached.
- **Two of three:** do not offer. Work on the missing signal. No outcome: help them reach it. No limit: there is nothing to sell yet. No decision-maker: get the result in front of one.
- **One or none:** not a candidate. Return to delivery.

### The override: at-risk accounts get help, not an offer

If an account is flagged at risk (a poor health score, an unresolved complaint, falling usage, a missed outcome) it is removed from the expansion list regardless of the other signals. This matters most when a struggling account hits a plan limit. An automated "upgrade to continue" prompt at that moment gives an unhappy customer a reason to leave. Have a person contact them, solve the problem, and raise the limit question only once the account is healthy.

### Report retention and expansion separately

Net revenue retention (NRR) blends two different things. Take the recurring revenue from a group of customers at the start of a period and follow only those customers:

```text
gross retention = (starting revenue - cancellations - downgrades) / starting revenue
expansion rate  = expansion revenue / starting revenue
net retention   = gross retention + expansion rate
```

Gross retention can never exceed 100% and tells you how well you keep what you have. Expansion tells you how much you add. Always show both, plus one more line: **what share of expansion came from your five largest expanding accounts.** A healthy-looking net figure built on a few accounts is a concentration risk, not a retention result.

## How to Apply It

1. **Write your three signals** as yes-or-no tests with a named data source for each.
2. **List every account** in a sheet with three signal columns and an at-risk column.
3. **Apply the override first.** Strike at-risk accounts from the offer list and assign each an owner and a next action.
4. **Sort the rest.** Three of three get an offer this month. Two of three get a task aimed at the missing signal.
5. **Tie each offer to the outcome.** Open with what they achieved, state the limit they are approaching, and propose the next step with its price.
6. **Rebuild your revenue report** with gross retention, expansion rate, net retention and expansion concentration on separate lines.
7. **Review monthly.** Track the acceptance rate of offers made at three of three, and whether accounts that expanded are still customers six months later.

## Worked Example

*Hypothetical business; numbers are illustrative.* Rotaleaf sells staff-rostering software to independent hotels, priced per manager seat. The founder reports 103% net revenue retention and plans to push an "add five seats" campaign to all 160 hotels.

First, the split. Twelve months ago these hotels paid $80,000 a month in total. Since then:

| Line | Monthly amount |
| --- | --- |
| Cancellations | $9,600 |
| Downgrades | $2,400 |
| Expansion | $14,400 |

Gross retention is (80,000 - 9,600 - 2,400) / 80,000 = 85%. Expansion rate is 14,400 / 80,000 = 18%. Net is 103%. And $10,100 of the expansion, about 70%, came from five hotel groups opening new properties. Without it, net retention would be about 90%: a base shrinking by roughly a tenth a year.

Next, the readiness check. Each hotel's stated outcome at signup was fewer overtime hours. Of 160 hotels:

- **31 are at risk** (usage falling or a complaint open). They get a call from support, not a campaign.
- **22 pass all three signals:** overtime is down and the general manager said so in a review, at least 80% of seats have been in use for two months, and the general manager replied within 60 days.
- **107 pass two or fewer.** The most common gap, in 64 hotels, is that no outcome has been confirmed.

The blanket campaign is cancelled. The 22 ready hotels receive a personal note that opens with their own overtime reduction and proposes seats for the department heads currently sharing logins. The 64 hotels with no confirmed outcome get a 20-minute review to measure overtime before and after. The founder now reports 85% gross retention first.

## Common Mistakes

- **Offering on the calendar.** Renewal month is your milestone, not theirs. Trigger on the three signals.
- **Counting usage alone as readiness.** Heavy use without an acknowledged result can mean dependence and resentment. Confirm the outcome.
- **Pitching the daily user.** The person who loves the product often cannot approve spend. Get the result in front of someone who can.
- **Letting an automated paywall handle at-risk accounts.** Route those limit hits to a person.
- **Reporting only net retention.** Lead with gross retention so a leak cannot hide behind a few large upgrades.

## Action Step

Take your ten largest accounts. Next to each, mark yes or no for outcome achieved, usage near a limit and engaged decision-maker, plus whether the account is at risk. Circle every account with three yeses and no risk flag, and draft a two-sentence offer for one of them that starts with the result they achieved.

## Quiz

### Q1. An account has hit 95% of its plan limit for two months, but its usage score is falling and a complaint from last month is still open. What should happen?
- [ ] Send the automated upgrade prompt, since the limit signal is clear
- [x] Have a person resolve the complaint and stabilize the account before any offer is made
- [ ] Offer a discounted upgrade to rebuild goodwill
- [ ] Wait for the renewal date and raise it then

**Why:** The at-risk override comes before the readiness signals. A sales prompt to an unhappy account near its limit gives them a reason to leave.

### Q2. A company reports 108% net revenue retention. Gross retention is 78%, and most expansion came from three accounts. What is the correct reading?
- [ ] Retention is excellent and no action is needed
- [ ] Expansion efforts should be doubled across all accounts
- [ ] The figures must contain an error, because net cannot exceed gross
- [x] The business is losing over a fifth of its base each year and depends on a few accounts to cover it

**Why:** Net retention is gross retention plus expansion, so a high net figure can sit on top of a serious leak. Splitting the number exposes both the churn and the concentration.

### Q3. A customer has achieved their stated outcome and the budget holder attended last month's review, but they use 40% of their current plan. What is the right move?
- [x] Make no expansion offer yet; there is nothing they need
- [ ] Offer the higher plan, since two of three signals is a majority
- [ ] Mark the account at risk because usage is low
- [ ] Offer a discount to encourage them to use more

**Why:** With no limit being approached there is nothing useful to sell. Offering anyway spends trust on an upgrade the customer has no reason to want.
