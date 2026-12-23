---
id: "market-selection/side-by-side-smoke-test"
title: "The Side-by-Side Smoke Test: Compare Markets With Small, Honest Ad Tests"
track: "market-selection"
module: 6
order: 2
level: "intermediate"
summary: "Run one identical small ad test in two or three candidate markets and choose between them on cost per committed signal, using a page that tells visitors the product is not ready."
objectives:
  - "Build one offer skeleton and adapt it to two or three markets while holding everything else constant"
  - "Calculate cost per committed signal from your own records instead of ad-platform reports"
  - "Apply a decision rule that separates a clear winner from a result too close to call"
builds_on:
  - "Tim Ferriss — The 4-Hour Workweek: micro-testing demand with inexpensive ads and a simple page"
tags: ["smoke-test", "validation", "paid-ads", "landing-pages", "market-comparison"]
updated: "2026-12"
---

## The Core Idea

A small ad test cannot tell you how big a market is, but it can tell you which of two markets responds better to the same offer. Stop asking "is this number good?" and ask "which market gave me a committed prospect for less?" Relative answers survive expensive clicks and unreliable tracking; absolute ones do not.

## The Baseline

In *The 4-Hour Workweek*, Tim Ferriss describes micro-testing a product before making it. You write a simple sales page, buy a small amount of search advertising aimed at people already looking for that kind of thing, and watch how many visitors try to order. If enough do, you produce the product. If not, you have lost a few days and a modest budget instead of months and an inventory order.

The principle has not aged: behaviour on a page beats opinions in a conversation.

## The Upgrade

Three things have changed since that method was written, and one part of it deserved changing anyway.

**Clicks cost more, so a single test buys few visitors.** With a small sample, a conversion rate on its own is mostly noise. You cannot judge "4 percent" without something to compare it with.

**Tracking is leakier.** Privacy settings, blocked cookies and cross-device behaviour mean the ad platform's count of conversions and your own count often disagree.

**A pretend checkout misleads people.** Letting visitors believe they are buying something that does not exist, then telling them afterwards, costs trust you will want later.

The fix is a side-by-side design with four parts.

### 1. One skeleton, several markets

Write one offer skeleton and change only the market-specific words.

```text
Headline:   [Result] for [market], without [their main obstacle]
Three bullets: what is included (same in every version)
Price:      identical in every version
Status line: "Not available yet. Planned for [month]."
Ask:        identical in every version
```

Same price, same page layout, same budget, same days, same ad platform, same ask. If two things differ, you will not know which one caused the gap.

### 2. An honest ask that still costs something

Pick one and use it for every market:

- **Refundable deposit:** "Reserve a place for $10. Refundable any time before launch, for any reason."
- **Qualified waitlist:** an email address *plus* two answered questions (for example, when they need it and what they use now). A bare email field is too cheap to count.

Either one is a **committed signal**. The page states plainly that the product is not ready and when you expect it to be.

### 3. One metric, counted by you

```text
Cost per committed signal = ad spend in that market / committed signals in that market
```

Count signals from your own payment or form records, never from the ad platform's dashboard. Each market gets its own page address so there is no doubt where a signal came from.

### 4. The decision rule

- **Clear winner:** the leading market has at least 10 committed signals *and* its cost per committed signal is half the runner-up's or less.
- **Too close to call:** anything else. Either rerun the top two with double the budget or break the tie with other evidence, such as the scorecard from Pain, Money, Reach, Growth: Score Any Market on Hormozi's Four Indicators.
- **Nobody passes:** if no market reaches 5 committed signals, the offer skeleton is the suspect, not the markets.

These thresholds are working conventions for small budgets, not statistical guarantees.

## How to Apply It

1. **Choose two or three candidate markets** that could plausibly want the same core product.
2. **Write the skeleton**, then one version per market. Change only the market name, the obstacle and one image or example.
3. **Build one page per market** from the same template, each with the status line and the same ask.
4. **Set an equal budget per market** that you can afford to lose completely, and a fixed run length that includes both weekdays and a weekend.
5. **Write down the decision rule** before launch.
6. **Run all versions over the same days.**
7. **Count committed signals from your records**, compute the metric for each market, apply the rule.
8. **Close the loop with people who signed up:** tell them what you decided, and refund every deposit from markets you are not pursuing.

## Worked Example

*Hypothetical business; all figures are illustrative.* Packlight plans to rent pre-packed outdoor gear kits by post for $85 a weekend. The founder cannot decide between three markets: families on a first camping trip, solo hikers, and festival-goers.

The skeleton headline becomes three versions, for example: "A complete camping kit for your family's first trip, without buying gear you will use once." Each page shows the same three bullets, the same $85 price, the line "Not available yet. Planned for May." and a $10 refundable deposit button. Each market gets $300 of ads over the same nine days.

| Market | Spend | Visitors | Deposits (own records) | Cost per committed signal |
| --- | --- | --- | --- | --- |
| First-trip families | $300 | 210 | 14 | $21.43 |
| Solo hikers | $300 | 340 | 5 | $60.00 |
| Festival-goers | $300 | 410 | 9 | $33.33 |

Festival-goers were cheapest to bring to the page, which would have won if the founder had judged on clicks. Families were the most expensive visitors and the cheapest deposits. Checking the rule: families have 14 signals, above the minimum of 10. Half of the runner-up's $33.33 is $16.67, and $21.43 is higher than that, so this is **too close to call** between families and festival-goers. Solo hikers are out.

She reruns the top two at $600 each. Families produce 32 deposits, $18.75 each; festival-goers produce 14, $42.86 each. Half of $42.86 is $21.43, so families clear the rule. She refunds the hiker and festival deposits with a short note and emails the families a launch date.

## Common Mistakes

- **Judging on cost per click or click-through rate.** Cheap attention is not commitment. Use cost per committed signal only.
- **Tailoring the price or the ask to each market.** It destroys the comparison. Hold them constant now; tune later.
- **Trusting the dashboard's conversion count.** Reconcile against payments or form entries you can open and read.
- **Declaring a winner on a thin lead.** Six signals against four is a coin toss. Follow the rule and rerun.
- **Leaving deposits and waitlists hanging.** Everyone who committed gets an update and, where relevant, a refund within days of your decision.

## Action Step

Write your offer skeleton using the template above, then write the headline and obstacle line for two candidate markets underneath it. Add the status line and choose your ask (refundable deposit or qualified waitlist). Finish by writing the decision rule and the per-market budget at the bottom of the page.

## Quiz

### Q1. Market A produced 300 visitors and 6 deposits for $250. Market B produced 120 visitors and 12 deposits for $250. Which conclusion fits the method?
- [x] B is a clear winner: 12 signals, at half of A's cost per committed signal
- [ ] A wins, because it attracted more than twice as many visitors for the same money
- [ ] It is too close to call, because B's lead rests on only six more deposits from far fewer visitors
- [ ] Neither result counts, because the visitor numbers were not equal

**Why:** B costs about $20.83 per deposit against about $41.67 for A, with 12 signals. Both conditions of the clear-winner rule are met; visitor volume is not the metric.

### Q2. You want to raise response in your weakest market by offering it a lower price than the other two. What is the problem?
- [ ] Lower prices always attract worse customers
- [ ] Ad platforms penalise pages that show different prices
- [ ] It makes the test more expensive to run, because the cheaper version needs more buyers to cover its ad spend
- [x] You would no longer know whether any difference came from the market or from the price

**Why:** The design works only because one thing varies. Change the price in one arm and the comparison between markets is lost.

### Q3. Which page is an honest smoke test?
- [ ] A full checkout that takes payment details, then shows an out-of-stock message
- [ ] A page with a countdown timer saying only three units remain
- [x] A page stating the product is planned for a named month, with a refundable deposit to reserve a place
- [ ] A page that hides the price until the visitor enters an email address

**Why:** It tells the visitor the truth about availability and still asks for a real commitment. The others rely on a false impression to produce the signal.
