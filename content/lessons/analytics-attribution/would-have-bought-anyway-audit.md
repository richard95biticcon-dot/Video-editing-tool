---
id: "analytics-attribution/would-have-bought-anyway-audit"
title: "The Would-Have-Bought-Anyway Problem: Audit Brand Search, Retargeting and Coupons"
track: "analytics-attribution"
module: 4
order: 3
level: "intermediate"
summary: "Score every campaign by how close its audience already was to buying, flag the likely demand harvesters, and run a staged pause of brand search without gambling your sales."
objectives:
  - "Explain why campaigns aimed at people already close to buying look best in click-based attribution"
  - "Score campaigns with a three-question proximity rubric and pick the largest likely harvester to test"
  - "Run a staged brand-search pause with clear metrics, a stop rule and an adjustment for competitor bidding"
builds_on:
  - "Thomas Blake, Chris Nosko and Steven Tadelis — eBay paid search field experiments: branded search ads added little because those shoppers arrived through organic results anyway"
tags: ["incrementality", "brand-search", "retargeting", "coupons", "attribution"]
updated: "2026-12"
---

## The Core Idea

The campaigns with the best attributed numbers are often the ones doing the least. An ad shown to someone who was about to buy collects credit for a sale it did not cause. The closer an audience already is to purchasing, the more flattering the report and the smaller the real effect, so your best-looking campaigns deserve your hardest questions.

## The Baseline

Economists Thomas Blake, Chris Nosko and Steven Tadelis ran large field experiments on eBay's paid search advertising. When ads on eBay's own brand keywords were switched off, nearly all the lost paid clicks reappeared as organic clicks: people searching for the brand by name still found it, because the free listing sat just below the ad. For non-brand keywords, the measured effect was small on average and concentrated among new and infrequent shoppers. People who already used the site often bought regardless.

The lesson was about method as much as search. Attributed returns measured who clicked before buying. The experiment measured what the ads changed. The two were very far apart.

One fair caveat: this was a famous brand with strong organic rankings. The study does not show that brand search is wasteful for every business. It shows that you have to test.

## The Upgrade

The same logic applies well beyond brand search: retargeting people with a full cart, discount codes handed to shoppers at checkout, emails to customers who reorder like clockwork. You need a way to find these campaigns and a safe way to test the biggest one.

### The proximity rubric

Score each campaign on three questions, 0 to 2 each.

| Question | 0 | 1 | 2 |
| --- | --- | --- | --- |
| Did the audience already know you by name? | Strangers | Mixed | All of them (searched your name, visited, subscribed) |
| Had they already shown intent to buy? | None | Browsed | Cart, checkout, pricing page, trial started |
| Was a free route to you open at that moment? | No | Partly | Yes (top organic listing, already on your site, already emailed) |

- **5-6: likely harvester.** Attributed results probably overstate the effect by a wide margin. Test before spending more.
- **3-4: mixed.** Split the audience if you can (new versus returning visitors, for instance) and score again.
- **0-2: likely demand creation.** Click-based attribution tends to understate these.

Rank the 5-6 group by monthly cost, including the margin given away in discounts. The most expensive one gets tested first.

### The staged brand-search pause

Brand search is usually the cleanest first test because the free route, your organic listing, is easy to observe.

**Stage 0: baseline (four weeks, no changes).** Record weekly paid brand clicks, organic brand clicks from your search console, their sum, and total orders from your backend. Note how much the combined figure moves in an ordinary week. Check the auction report for competitors appearing on your name, and search your brand to see what sits at the top without your ad.

**Stage 1: partial pause (two weeks).** Pause brand ads for a slice only: half your regions, or exact-match searches for your name alone.

**Stage 2: full pause (two to four weeks),** only if Stage 1 held.

**Watch two numbers.** Combined paid plus organic brand clicks, and total backend orders. Ignore attributed conversions; they will fall by definition.

**Stop rule.** If combined brand clicks drop by more than your normal weekly variation and total orders fall with them, restore the ads. The size of the drop is your estimate of what brand ads really add.

### When competitors bid on your name

If rivals advertise on your brand terms, your ad also pushes theirs down the page, and pausing may hand them visitors. Run Stage 1 regardless, since it measures exactly that leak. If the loss is real, keep a defensive version: exact-match brand terms only, with a low bid ceiling, and value it at the measured loss, not the attributed total.

## How to Apply It

1. List every campaign, automated email flow and discount code with its monthly cost.
2. Score each with the rubric. Use the audience definition, not the campaign name.
3. Sort the 5-6 group by cost and choose the top one.
4. If it is brand search, run the staged pause. For retargeting or coupons, withhold the ad or code from a random share of the audience and compare total purchase rates.
5. Convert the result into incremental orders and cost per incremental order.
6. Move the freed budget to a 0-2 campaign and watch total orders, not attributed ones.

## Worked Example

*Hypothetical business; numbers are illustrative.* Ledgerleaf sells invoicing software to freelancers on a free trial.

| Campaign | Monthly cost | Know you | Intent | Free route | Score |
| --- | --- | --- | --- | --- | --- |
| Brand search | $4,200 | 2 | 2 | 2 | 6 |
| Retargeting of trial users | $2,600 | 2 | 2 | 1 | 5 |
| 20% annual-plan code on the pricing page | $3,100 in margin | 2 | 2 | 2 | 6 |
| Non-brand search | $5,500 | 0 | 2 | 0 | 2 |
| Podcast sponsorships | $3,000 | 0 | 0 | 0 | 0 |

Brand search is the most expensive harvester, so it goes first. In the baseline, combined brand clicks average 9,000 a week and vary by about 400. Paid trials average 310 a week. One competitor shows up on the brand term occasionally.

In Stage 1, with ads paused in half the regions, combined brand clicks in those regions slip about 3 percent, inside normal variation. In Stage 2, the full pause, combined clicks average 8,750 and paid trials 306. Neither change stands out from ordinary weeks.

Ledgerleaf keeps a $500 exact-match defensive campaign, moves $3,700 a month to non-brand search and podcasts, and schedules the pricing-page discount code as the next test.

## Common Mistakes

- **Judging the pause by attributed conversions.** They drop automatically. Use total orders and combined brand clicks.
- **Pausing everything overnight.** Stage it, so that a real loss shows up while it is still small.
- **Treating the eBay result as a universal rule.** A young brand with weak organic rankings or aggressive competitors can get a different answer.
- **Scoring by channel label.** "Retargeting" covers cart abandoners and people who read one article months ago. Score the audience.
- **Leaving coupons out.** A code given to someone already at checkout costs margin on a sale you had. It belongs in the audit.

## Action Step

List your five highest-cost campaigns, flows or discount codes. Score each on the three rubric questions and total them. Circle the most expensive one scoring 5 or 6 and write down the two numbers you would watch if you paused it.

## Quiz

### Q1. Your brand search campaign shows the highest attributed return in the account. What does the rubric suggest?
- [ ] Increase its budget, since it is the most efficient campaign
- [ ] Leave it alone, because brand search always protects sales
- [ ] Cut it immediately, because brand search never works
- [x] Treat the high return as a reason to test it, because its audience already knew you and had a free route to your site

**Why:** High proximity produces flattering attribution whether or not the ad changed anything. Only a staged test tells you which case you are in.

### Q2. During a partial brand pause, paid brand clicks fall to zero, organic brand clicks rise by almost the same amount, and total orders are unchanged. What is the reasonable conclusion?
- [ ] The test failed because paid clicks disappeared
- [x] Most of the paid brand clicks were replacing organic clicks, so the ads added little in that slice
- [ ] Organic search improved for unrelated reasons
- [ ] You need to increase bids to recover the lost clicks

**Why:** The combined figure and total orders held, which means searchers reached you through the free listing. That supports moving to the next stage.

### Q3. Two competitors bid on your brand name. How should that change your test?
- [ ] Skip the test, because competitor bidding proves brand ads are essential
- [ ] Pause all brand ads fully for a quarter to get a clean reading
- [x] Still run the partial pause, measure the loss, and keep a low-cost exact-match campaign if the loss is real
- [ ] Bid on the competitors' names instead

**Why:** Competitor ads can divert some searchers, but how many is a measurable quantity. The staged pause sizes the leak so you pay for defense in proportion to it.
