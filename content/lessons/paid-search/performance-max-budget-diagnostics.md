---
id: "paid-search/performance-max-budget-diagnostics"
title: "Open the Performance Max Black Box: Find Where the Budget Really Goes"
track: "paid-search"
module: 7
order: 4
level: "advanced"
summary: "Run a four-question monthly scorecard on any Performance Max campaign and attach a decision rule to each answer, so the reports lead to action."
objectives:
  - "Extract channel, brand, product coverage and overlap figures from the reports Performance Max exposes"
  - "Recalculate the campaign return with brand demand removed and compare it with break-even"
  - "Apply a decision rule to each scorecard answer and track the figures month over month"
builds_on:
  - "Established practice: analyzing Performance Max through its channel, search term, asset group and product-level reports"
tags: ["performance-max", "campaign-diagnostics", "brand-search", "channel-reporting", "product-coverage"]
updated: "2026-12"
---

## The Core Idea

A Performance Max campaign reports one return figure for spending that happens in very different places. That single figure can be excellent while most of the budget does something you would not choose. Four questions, asked on the same day each month, separate the parts.

## The Baseline

Performance Max shows less than a Search campaign does, though it is no longer the sealed box it was at launch. Practitioners analyze it through the reports it does provide: a breakdown of results by channel, search term reporting or grouped search term insights, asset group and asset reports, and product-level results for campaigns with a feed. The reports available have expanded over time and will keep changing.

The established habit is to open these reports and look for anything odd. That is a start, and it has a weakness. With no fixed questions and no thresholds, each review turns into browsing. You notice something interesting, do nothing in particular, and close the tab.

## The Upgrade

Replace browsing with a scorecard: four questions, each with a number and a rule. The thresholds below are starting points. Set your own once, write them down, and keep them fixed so months can be compared.

### Question 1: Which channels take the spend?

Record each channel's share of cost and share of conversion value. **Rule:** if a channel takes more than a quarter of spend and returns less than half the campaign's overall rate, act. Direct channel controls inside Performance Max have been limited and are changing, so check what your account offers. Where there is no switch, the levers are indirect: add placement exclusions, replace or remove the weak assets that feed that channel, split the affected asset group, or tighten the target.

### Question 2: How much is brand search?

In the search term report, total the conversion value from terms containing your brand name. Then recalculate:

```text
Non-brand return = (total conversion value - brand conversion value)
                   / (total cost - brand cost)
```

**Rule:** if the non-brand return is below your break-even, or brand supplies more than about a third of the conversion value, the headline figure is leaning on demand you already owned. Add a brand exclusion, serve brand from its own Search campaign, and judge Performance Max on what remains.

### Question 3: Which products get no coverage?

From the product report, count in-stock products with almost no impressions over the month. **Rule:** if more than a fifth of the catalog is starved, or any product you have marked as a priority is, move those products into their own campaign or asset group with a looser target, after checking their feed data for disapprovals and weak titles.

### Question 4: Where does it overlap your Search campaigns?

Compare the campaign's top search terms with the keywords in your Search campaigns. **Rule:** when a term you intend Search to own shows meaningful spend in Performance Max, check that the Search campaign is not limited by budget, add the term there as an exact match keyword, and exclude it from Performance Max where the platform allows.

### The scorecard

```text
PERFORMANCE MAX SCORECARD - month: ______
                               This month   Last month   Rule triggered?
1. Largest channel share of spend   ____%       ____%        Y / N
   Weakest channel return           ____        ____
2. Brand share of conversion value  ____%       ____%        Y / N
   Non-brand return vs break-even   ____ / ____
3. Starved in-stock products        ____%       ____%        Y / N
4. Overlap terms with real spend    ____        ____         Y / N
Action taken (one per triggered rule): ______________________
```

The trend column matters as much as the level. Brand share creeping from 20 to 40 percent over three months is a finding even if no single month crossed a line.

## How to Apply It

1. **Fix your thresholds** and your break-even return before opening any report.
2. **Set the date range** to the last full calendar month, long enough to cover your conversion delay.
3. **Pull the channel breakdown** and fill in question 1.
4. **Export search terms**, filter for your brand name and its misspellings, and compute the non-brand return.
5. **Export product results**, filter to in-stock items, sort by impressions and count the starved ones.
6. **List the top 20 non-brand terms** and check each against your Search keywords.
7. **Take at most one action per triggered rule**, log it with the date, and leave the campaign alone until the next scorecard.

## Worked Example

*Hypothetical business; numbers are illustrative.* Calder Skin sells skincare online: 140 products, gross margin 40 percent, so break-even return is 2.5. Its Performance Max campaign spent $12,000 last month and reports a return of 5.2. The founder considers it the best campaign in the account.

**Question 1.** Search took 38 percent of spend, Shopping 34 percent, video 17 percent, display 8 percent, other surfaces 3 percent. Video returned 1.1, under half the campaign rate, but its share was below the quarter threshold. No rule triggered; noted for the trend column.

**Question 2.** Terms containing "Calder" produced $27,500 of the $62,400 conversion value on $1,900 of cost. Non-brand return: $34,900 divided by $10,100, about 3.5. Above break-even, so the campaign is sound, though far from the 5.2 on the dashboard. Brand supplied 44 percent of value, so the exclusion was added and brand moved to a Search campaign.

**Question 3.** Fifty-two in-stock products, 37 percent, had almost no impressions, including the whole new sunscreen line. Rule triggered. The sunscreen products went into a separate campaign with a looser target and rewritten titles.

**Question 4.** "Vitamin c serum" and "retinol night cream", both exact match keywords in Search, appeared with real spend. The Search campaign turned out to be budget-limited by mid-afternoon most days. Its budget was raised.

Three actions, each logged. The founder now reports the campaign's return as 3.5 non-brand, and plans around that figure.

## Common Mistakes

- **Trusting the blended return.** One figure hides brand demand. Always compute the non-brand version.
- **Changing five things after one review.** You will not know which change mattered, and the campaign has to readjust each time. One action per rule, then wait.
- **Reading a starved product as a rejected product.** No impressions means it was never shown. Give it a fair test before judging it.
- **Moving thresholds to avoid acting.** If a rule triggers, act or record why not. Shifting the line defeats the scorecard.
- **Waiting for a channel off switch.** Direct channel controls are limited and vary by account. Where you lack one, use assets, exclusions, structure and targets.

## Action Step

Export last month's search terms from one Performance Max campaign. Filter for your brand name, total the brand cost and brand conversion value, and calculate the non-brand return with the formula above. Write it next to the dashboard figure and your break-even.

## Quiz

### Q1. A campaign reports a return of 6.0. Brand terms account for $30,000 of its $48,000 conversion value and $1,000 of its $8,000 cost. Break-even is 3.0. What does the scorecard say?
- [ ] The campaign is strong at twice break-even and deserves more budget
- [ ] The campaign should be paused immediately
- [ ] Brand terms should be added as search themes
- [x] Non-brand return is about 2.6, so exclude brand and reassess

**Why:** $18,000 divided by $7,000 is roughly 2.6. The headline figure was produced mostly by people already searching for the brand.

### Q2. Display takes 30 percent of spend and returns a third of the campaign rate. Which response fits the rule?
- [ ] Pause the whole campaign until display stops spending
- [x] Use a channel setting if your account offers one; otherwise placement exclusions, asset changes, an asset group split or a tighter target
- [ ] Do nothing, because channel mix cannot be influenced
- [ ] Add more image assets so display can spend more

**Why:** The rule is triggered. Where no direct channel control is offered, the available levers are exclusions, assets, structure and targets.

### Q3. Forty percent of your in-stock products had almost no impressions last month. What is the best first move?
- [ ] Remove them from the feed, since a month without impressions shows buyers are not interested
- [ ] Raise the campaign budget and wait
- [x] Check their feed data, then give them their own campaign or asset group
- [ ] Lower prices on all of them

**Why:** Starved products have not been tested by buyers at all, so the fix is clean data and a structure that gives them exposure.
