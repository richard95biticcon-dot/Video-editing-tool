---
id: "analytics-attribution/long-horizon-scorecard-for-brand-spend"
title: "Measure the Long Game: Give Brand Spending a Scorecard Short-Term Dashboards Cannot"
track: "analytics-attribution"
module: 8
order: 3
level: "advanced"
summary: "Build a four-indicator quarterly scorecard for brand spend, with a written rule that keeps it from being judged, and cut, on last-click results."
objectives:
  - "Explain why short-term metrics undervalue brand-building spend"
  - "Set up four long-horizon indicators from data you already have or can get cheaply"
  - "Write a judgment rule that states how and when brand spend is evaluated"
builds_on:
  - "Les Binet and Peter Field — The Long and the Short of It: activation effects are fast and fade, brand effects build slowly and last"
  - "Les Binet and James Hankins — share of search as an indicator of brand demand"
tags: ["brand-measurement", "share-of-search", "base-sales", "long-term-effects", "scorecard"]
updated: "2026-12"
---

## The Core Idea

Brand spending is usually cut for failing a test it was never able to pass. Its effects arrive over quarters and show up as people seeking you out, while the weekly dashboard counts clicks that convert within days. Give that spend its own scorecard, on its own clock, and decide in advance what would count as working.

## The Baseline

In *The Long and the Short of It*, Les Binet and Peter Field analyzed advertising effectiveness case studies and described two kinds of marketing effect. **Sales activation** targets people ready to buy now. It produces a quick, visible lift that fades when the activity stops. **Brand building** reaches a broad audience, most of whom are not in the market yet, and makes them more likely to choose you later. Its effect is small in any single week but accumulates, and decays slowly.

Their warning for anyone who measures: because activation shows up immediately and brand effects do not, any metric with a short window will favor activation. A team that optimizes only to short-term return gradually shifts everything into activation and wears down the base that activation harvests.

Binet, working with James Hankins, later promoted a practical indicator, **share of search**: your brand's share of all searches for brands in your category. In the categories Binet examined, it tracked market share and often moved first, though he is clear that it is an imperfect predictor.

## The Upgrade

The baseline tells you not to judge brand spend by short-term numbers. It leaves open what to judge it by. This lesson covers the measurement only; what to say and where to run it belongs to brand strategy.

### The four-indicator scorecard

| Indicator | How to calculate it | What a healthy trend looks like |
| --- | --- | --- |
| **Base sales** | Revenue in weeks with no promotion, or full-price revenue from new customers, compared with the same quarter last year | Rising without added activation spend |
| **Branded demand** | Searches containing your brand name plus direct visits, year on year | Rising faster than category interest |
| **Share of search** | Your brand searches divided by the total for you and a fixed list of named competitors | Rising or holding as competitors spend |
| **Discount reliance** | Share of revenue sold at a discount | Flat or falling |

Each indicator covers another's weakness. Branded search can jump from a news story; base sales will not follow unless demand was real. Base sales can rise from a price cut; discount reliance exposes it.

### The judgment rule

Write this down and get it agreed before the spend starts.

```text
Brand spend rule

1. Brand spend is tagged as its own budget line. It is excluded from
   last-click and platform ROAS reports and never ranked against
   activation campaigns on those numbers.
2. It is reviewed quarterly on the four-indicator scorecard, always
   against the same quarter one year earlier.
3. No verdict before four quarters. After four, it continues if at least
   three of four indicators have moved the right way beyond their normal
   quarter-to-quarter range.
4. If fewer than two have moved, the approach changes or the budget is
   reduced. Two is a hold: run a geo experiment before deciding.
5. Total efficiency is watched the whole time. If blended results fall
   below the agreed floor, the business may cut any line, brand included.
```

Clause 5 matters. The scorecard protects brand spend from the wrong test; it does not exempt it from all tests.

One honest limit: the indicators are correlations. Competitor moves, press coverage and category growth also shift them. Where your footprint allows, running the brand activity in some regions and not others gives firmer evidence than any trend line.

## How to Apply It

1. **Fix the competitor list.** Choose three to six brands a buyer would genuinely consider instead of you. Do not change the list later.
2. **Pull eight quarters of history** for all four indicators so you know their normal range before the spend begins.
3. **Record the normal range.** Note the largest year-on-year swing each indicator made without any brand activity. A move must exceed that to count.
4. **Tag the budget line** and remove it from short-term return reports.
5. **Agree the rule** with whoever controls the budget, in writing, including the blended floor.
6. **Review each quarter** in one table: indicator, same quarter last year, now, change, beyond normal range or not.

## Worked Example

*Hypothetical business; numbers are illustrative.* Marlow Optics sells prescription glasses online. It commits $15,000 a month to podcast sponsorships and online video aimed at people who are not shopping for glasses yet. In the platform reports the spend shows a return well under break-even, and the finance lead wants it gone by month three.

The marketer presents the rule instead and gets four quarters. History shows branded demand swinging up to 6% year on year by itself, and share of search moving within two points.

After four quarters:

| Indicator | A year ago | Now | Beyond normal range? |
| --- | --- | --- | --- |
| Base sales (non-promo weeks, quarterly) | $410,000 | $468,000 | Yes, up 14% |
| Branded demand (searches plus direct visits) | 52,000 | 63,400 | Yes, up 22% |
| Share of search against four competitors | 11% | 15% | Yes, up four points |
| Discount reliance | 38% | 37% | No |

Three of four moved, and blended efficiency stayed above the floor. The spend continues. The flat discount figure becomes next year's question: demand is growing, yet the company still runs the same number of sales, so it plans to remove one promotion and watch base sales.

## Common Mistakes

- **Reading the scorecard monthly.** Monthly figures are mostly noise for slow effects. Hold to the quarterly, year-on-year comparison.
- **Changing the competitor set.** Dropping a rival that is surging flatters your share. Fix the list at the start.
- **Counting promoted weeks in base sales.** Strip out any week with a discount, or the promotion takes the credit.
- **Agreeing the rule after results arrive.** Criteria chosen afterwards will fit whatever happened. Set them first.
- **Using the scorecard as a permanent shield.** Four flat quarters is an answer. Act on it.

## Action Step

Write your competitor list of three to six brands. Using a search-trend tool, note the relative search interest for each brand name and yours over the past 12 months, and compute your share of the total. Then calculate last quarter's discount reliance from your order data. You now have two of the four baseline figures.

## Quiz

### Q1. Three months into a brand campaign, the platform dashboard shows a return far below your activation campaigns. Under the judgment rule, what do you do?
- [ ] Pause it, since three months is long enough to see a return
- [ ] Move the budget into the best-performing activation campaign
- [ ] Change the attribution window until the return looks acceptable
- [x] Keep it off the short-term ranking and review the four indicators at the quarterly check

**Why:** Short-window return cannot see slow-building effects. The rule sets a different yardstick and a four-quarter clock, agreed in advance.

### Q2. After a year, branded demand is up strongly but base sales are flat and discount reliance has risen. What is the most reasonable reading?
- [ ] The brand spend is clearly working
- [x] The evidence is weak: interest rose, but it is not turning into full-price demand
- [ ] Share of search must also be up, so continue
- [ ] Base sales are irrelevant to brand measurement

**Why:** The indicators are meant to check each other. A rise in searches without base sales, alongside heavier discounting, fails the three-of-four test and calls for a change or an experiment.

### Q3. Why should you record each indicator's normal range before brand spending starts?
- [x] So a later change can be told apart from the swings that happen without any brand activity
- [ ] So the scorecard can be reviewed weekly
- [ ] Because search-trend tools require a baseline to function
- [ ] So you can adjust the competitor list each quarter

**Why:** Every indicator moves from quarter to quarter anyway. Only a change larger than its usual swing is evidence that something new is happening.
