---
id: "analytics-attribution/blended-mer-new-versus-returning"
title: "Blended MER: Read Total Efficiency Without Letting Repeat Buyers Hide a Problem"
track: "analytics-attribution"
module: 3
order: 2
level: "intermediate"
summary: "Split blended MER into new-customer and returning-customer lines so you can spot acquisition weakening months before the total shows it."
objectives:
  - "Calculate blended MER, new-customer MER and blended new-customer CAC from backend records"
  - "Recognize the masked-decline pattern where a steady total hides falling acquisition"
  - "Follow a fixed order of investigation when the pattern appears"
builds_on:
  - "Established practice in DTC e-commerce: the marketing efficiency ratio (MER), total revenue divided by total marketing spend"
tags: ["mer", "blended-metrics", "new-customer-cac", "retention", "ecommerce"]
updated: "2026-12"
---

## The Core Idea

Blended MER is the one efficiency number no ad platform can inflate, which is why it is worth tracking. It is also an average of two very different things: revenue from people you just acquired and revenue from people who already knew you. When the second grows, it can hold the total perfectly flat while the first quietly deteriorates.

## The Baseline

The marketing efficiency ratio is total revenue for a period divided by total marketing spend for the same period. A store that takes $120,000 and spends $30,000 on marketing has a MER of 4.0.

Online retailers adopted it as privacy changes and overlapping attribution made channel-level reports harder to trust. Each ad platform claims conversions using its own rules, and their totals often add up to more sales than the store made. MER sidesteps the argument. Both inputs come from records you control: revenue from the store or payment processor, spend from invoices. Nothing is attributed, so nothing can be double-counted.

Used this way, MER is a sanity check. If platforms report improving results while MER is flat or falling, the platforms are probably taking credit for sales that were coming anyway.

## The Upgrade

The strength of MER, that it counts everything, is also its blind spot. Total revenue includes repeat orders from customers acquired last year, who would mostly have reordered if you had spent nothing this month. A growing customer base produces more of that revenue every period, and it lands in the numerator as though this month's marketing earned it.

### Three numbers, side by side

| Metric | Formula | What it answers |
| --- | --- | --- |
| Blended MER | Total revenue ÷ total marketing spend | Is the whole business efficient? |
| New-customer MER | First-order revenue from new customers ÷ total marketing spend | Is acquisition efficient? |
| Blended new-customer CAC | Total marketing spend ÷ number of new customers | What does a new customer cost, all in? |

New-customer MER is sometimes called acquisition MER. It deliberately charges all marketing spend against new customers. That is harsh, since some spend does reactivate past buyers, but it is consistent, and consistency is what lets you read a trend. Add a fourth line for context: **new-customer share of revenue**.

### The masked-decline pattern

The warning pattern has a precise shape:

- Blended MER stays within about 5% of its recent average, **and**
- New-customer MER falls for three periods running, or blended new-customer CAC rises for three periods running.

Treat the 5% and the three periods as starting settings and adjust them to how noisy your own numbers are. The point is to define the pattern before you see it.

### What to investigate, in order

1. **Spend mix first.** What share of spend goes to audiences made mostly of existing customers: retargeting, branded search, campaigns that do not exclude past buyers? Automated campaigns tend to drift toward these people because they convert cheaply. This is a frequent cause and usually the quickest to correct.
2. **Prospecting efficiency second.** Within campaigns that reach strangers, look at cost per first-time visitor and the first-order conversion rate. Rising cost points to saturation or tired creative; falling conversion points to the offer or landing page.
3. **The calendar third.** A sale aimed at your list, or a seasonal reorder wave, can lift returning revenue for a few weeks and exaggerate the gap.

Only after those three should you conclude that the market itself has become more expensive.

## How to Apply It

1. **Fix one definition of a new customer:** first-ever order, matched on email or customer ID in your store or CRM. Write it down so it cannot shift between reports.
2. **Define marketing spend once:** decide whether agency fees, creative and software are in or out, and never change it mid-series.
3. **Export monthly figures for the last six months:** total revenue, first-order revenue from new customers, new customer count, total marketing spend.
4. **Calculate the four lines** and lay them out as a table with months as columns.
5. **Check the pattern.** If blended MER is steady while the new-customer lines slide, run the three-step investigation in order.
6. **Review all four lines together every month.** A report that shows blended MER alone is incomplete.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northlight Roasters sells coffee beans online, with many customers reordering every few weeks. The founder reports MER to her business partner monthly and it has been a reassuring 4.0 since spring.

| | March | April | May | June |
| --- | --- | --- | --- | --- |
| Total revenue | $120,000 | $124,000 | $128,000 | $132,000 |
| Marketing spend | $30,000 | $31,000 | $32,000 | $33,000 |
| **Blended MER** | **4.0** | **4.0** | **4.0** | **4.0** |
| New-customer revenue | $66,000 | $62,000 | $57,600 | $52,800 |
| Returning revenue | $54,000 | $62,000 | $70,400 | $79,200 |
| New customers | 1,100 | 1,000 | 900 | 800 |
| **New-customer MER** | **2.2** | **2.0** | **1.8** | **1.6** |
| **New-customer CAC** | **$27.27** | **$31.00** | **$35.56** | **$41.25** |
| New-customer share | 55% | 50% | 45% | 40% |

Revenue is up 10% and MER has not moved. Underneath, the store is winning 300 fewer new customers a month than in March while spending $3,000 more, and each one costs 51% more. The pattern is met: blended flat, new-customer MER down three periods in a row.

She starts with spend mix. In March, 20% of spend went to retargeting and branded search. By June it is 38%, because the main shopping campaign had no exclusion for past buyers and had learned to chase reorders. She adds a customer-list exclusion to prospecting campaigns and caps retargeting and brand at 20% of spend.

She also tells her partner what to expect: blended MER may dip while the change beds in, because some reorders will no longer be recorded alongside ad spend that did not cause them. The number to watch is new customers per month.

## Common Mistakes

- **Reporting blended MER as proof that ads are working.** It proves the business is efficient overall. Show the new-customer lines beside it.
- **Using the ad platform's new-customer label.** Platforms cannot see your full order history. Flag new customers from your own records.
- **Comparing new-customer MER with break-even ROAS on a first order and panicking.** For a business with strong repeat purchase, a low first-order figure may be fine. Judge the level against lifetime gross profit and payback; judge the trend on its own.
- **Changing what counts as marketing spend partway through.** Adding agency fees in month four creates a fake decline. Restate the whole series or leave the definition alone.

## Action Step

Export last month's orders and marketing spend. Calculate blended MER, new-customer MER, blended new-customer CAC and new-customer share of revenue, then do the same for the month three months earlier. Put the two columns side by side and write one sentence: is acquisition holding, improving or sliding behind the total?

## Quiz

### Q1. Over four months your blended MER holds at 3.5 while blended new-customer CAC climbs from $40 to $58. What should you look at first?
- [ ] Whether email open rates have fallen
- [x] The share of spend reaching existing customers through retargeting, brand search and campaigns without buyer exclusions
- [ ] Whether to raise prices to protect the ratio
- [ ] Nothing, because a steady blended MER means marketing is healthy

**Why:** This is the masked-decline pattern, and drift of spend toward people who already buy from you is a common cause and the quickest one to fix.

### Q2. Why can blended MER stay flat while acquisition gets worse?
- [ ] Ad platforms adjust their reporting to keep the ratio stable
- [ ] Marketing spend is usually understated in the calculation
- [ ] New customers always spend less than returning ones
- [x] Revenue from past customers grows with the customer base and is counted in the numerator regardless of this period's spend

**Why:** Repeat revenue accumulates as the base grows, so it can offset a shrinking flow of new-customer revenue and leave the total ratio unchanged.

### Q3. A store with strong repeat purchasing sees new-customer MER of 1.4, below its first-order break-even ROAS of 2.0, but the figure has been stable for a year. What is the best reading?
- [x] The level may be acceptable if lifetime gross profit and payback support it; the stable trend shows no new deterioration
- [ ] Acquisition is failing and spend should be cut immediately
- [ ] The calculation must be wrong, since MER cannot be below break-even ROAS
- [ ] Returning revenue should be added to the numerator to fix the number

**Why:** New-customer MER counts only first orders against all spend, so its level must be judged against what customers are worth over time. The warning sign in this lesson is a slide, not a low but steady figure.
