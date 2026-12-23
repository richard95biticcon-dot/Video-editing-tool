---
id: "conversion-optimization/segment-first-analytics-leaking-pages"
title: "Find the Leaking Pages: A Segment-First Read of Your Analytics"
track: "conversion-optimization"
module: 2
order: 2
level: "intermediate"
summary: "Cut your analytics five fixed ways, score each landing page by the conversions it is losing, and know which page and visitor group to research first."
objectives:
  - "Run five fixed segment cuts instead of browsing reports without a question"
  - "Calculate an opportunity score that ranks pages by conversions lost against comparable pages"
  - "Read segment ratios correctly when consent choices and tracking limits remove part of the data"
builds_on:
  - "Avinash Kaushik — Web Analytics 2.0: aggregates hide the story, segments reveal it"
tags: ["web-analytics", "segmentation", "opportunity-score", "landing-pages", "conversion-research"]
updated: "2026-12"
---

## The Core Idea

A site-wide conversion rate is an average of groups that behave nothing alike, so it cannot tell you what to fix. Split the traffic the same five ways every time, then rank pages by how many conversions they are losing compared with similar pages. The output is a short list: this page, this visitor group, this size of loss.

## The Baseline

Avinash Kaushik has argued for years, in *Web Analytics 2.0* and his Occam's Razor writing, that data in aggregate is close to useless. A rate of 2% might be 6% for one group and 0.5% for another, and the average describes neither. His prescription is to segment: by where visitors came from, by what they did on the site, and by whether they reached the outcome you care about. Insight lives in the differences between segments, because a difference is a question you can investigate.

This is sound, and it is where most people stall. Analytics tools offer hundreds of dimensions. Without a plan you browse for an hour, find something curious, and close the tab without a decision.

## The Upgrade

Three additions turn "segment your data" into a routine with a ranked output.

### 1. Five fixed cuts, in this order

| Cut | What a gap usually means |
| --- | --- |
| Device (phone, desktop, tablet) | A layout or form problem on the weak device |
| Traffic source or campaign | A mismatch between the promise that brought them and the page |
| New versus returning | First-visit clarity or trust is lacking |
| Landing page | That page under-delivers compared with its siblings |
| Browser | A probable bug, covered in *Fix What Is Broken First* |

Run all five before forming an opinion. A fixed list stops you from hunting only where you already suspect a problem.

### 2. The opportunity score

A low rate on a page with little traffic is not worth your week. Weight the gap by volume:

```text
Opportunity score = visitors to the page  x  (comparable rate - page rate)
```

The comparable rate is the conversion rate of pages doing the same job for the same kind of traffic: other paid landing pages, other product pages in the category. Never compare a blog post with a pricing page. The score is a rough count of conversions the page would gain per period if it merely matched its peers. It ranks where to look; it is not a forecast.

Then apply the same formula inside the top page, by segment, to find *who* is being lost there.

### 3. Trust ratios, not totals

Analytics no longer records everyone. Visitors who decline consent, browsers that restrict cookies and ad blockers all remove sessions, and short-lived cookies turn some returning visitors into "new" ones. So absolute counts are understated and will not match your order system. What survives reasonably well is the comparison between segments measured the same way: one page converting at half the rate of its sibling is meaningful even when both counts are incomplete.

Two cautions. Take conversion totals from your backend, where orders and leads are recorded regardless of consent. And be wary of the new-versus-returning cut and of any segment that is likely to decline tracking at a very different rate from its comparison; treat those gaps as prompts, not findings.

## How to Apply It

1. **Set the window.** Use at least four full weeks so weekdays and weekends are balanced, and avoid periods with a sale or an outage.
2. **Export the five cuts** with three columns each: visitors, conversions, rate.
3. **Set a floor.** Ignore any segment with too few conversions to be stable; as a working rule, treat rows with under about 30 conversions as "too thin to rank" and look at them over a longer window.
4. **Group landing pages by job** and calculate each group's combined rate as the comparable rate.
5. **Score every page** with the formula and sort from highest to lowest.
6. **Split the top two pages** by device and source, and score those segments too.
7. **Write one sentence per finding** in this form: "On [page], [segment] converts at X against Y for [comparison], costing roughly N conversions a month."

## Worked Example

*Hypothetical business; numbers are illustrative.* Wrenfield Print makes custom packaging for small brands and counts sample-kit requests. Over four weeks its three paid landing pages look like this:

| Page | Visitors | Sample requests | Rate |
| --- | --- | --- | --- |
| Mailer boxes | 4,000 | 120 | 3.0% |
| Product labels | 2,500 | 100 | 4.0% |
| Tissue and inserts | 900 | 9 | 1.0% |

The group's combined rate is 229 out of 7,400, about 3.1%. The marketer's instinct is to fix the "tissue and inserts" page, the obvious laggard. Its score is 900 x (3.1% - 1.0%), about 19 sample requests, resting on nine conversions, which is too thin to rank.

The mailer boxes page sits almost exactly at the group rate, so its page-level score is near zero. The device cut inside it tells a different story: phones bring 2,400 visitors at 1.5% (36 requests) while desktop brings 1,600 at 5.25% (84). Scoring phones against desktop gives 2,400 x 3.75%, about 90 requests a month.

The finding sentence: "On the mailer boxes page, phone visitors convert at 1.5% against 5.25% on desktop, costing roughly 90 sample requests a month." That is where recordings and a phone walkthrough go next. Whether phone traffic can ever fully match desktop is unknown, so 90 is a ceiling, not a promise.

## Common Mistakes

- **Chasing the lowest rate.** A terrible page nobody visits loses little. Sort by score, not by rate.
- **Comparing unlike pages.** Judge a page only against pages with the same job and similar traffic.
- **Stopping at the page.** An average page can hide one badly served segment, as in the example. Always split the top pages again.
- **Reconciling analytics to the order system.** They will not match. Use the backend for totals and analytics for comparisons.
- **Treating a gap as a diagnosis.** Segments tell you where and who. Why comes from recordings, polls and user tests.

## Action Step

Export one table from your analytics: landing pages with visitors and conversions for the last four full weeks. Group pages by job, compute each group's combined rate, add an opportunity score column, and sort. Write the finding sentence for the top row and note which segment cut you will run on it first.

## Quiz

### Q1. Page A has 300 visitors at 0.5% and Page B has 6,000 visitors at 2.5%. Comparable pages convert at 3.5%. Which deserves research first?
- [x] Page B, because its gap multiplied by traffic is far larger
- [ ] Page A, because its rate is furthest below the comparable rate
- [ ] Neither, because both are below the comparable rate
- [ ] Page A, because small pages are quicker to fix

**Why:** Page A's score is 300 x 3% = 9 conversions; Page B's is 6,000 x 1% = 60. The opportunity score weights the gap by volume, so B loses far more.

### Q2. Your analytics shows 410 orders last month and your store backend shows 520. What should you do?
- [ ] Assume the backend is double-counting and use 410
- [ ] Stop using analytics until the two match
- [ ] Multiply every analytics number by 1.27 and treat the result as exact
- [x] Use the backend for totals and analytics for comparing segments measured the same way

**Why:** Consent choices and tracking limits remove sessions from analytics, so totals are understated. Ratios between segments remain useful because the loss affects both sides of the comparison in a broadly similar way.

### Q3. A landing page converts at the same rate as its sibling pages. What does the segment-first method tell you to do before moving on?
- [ ] Mark it as healthy and exclude it from future analysis
- [ ] Redesign it anyway, since average is not good enough
- [x] Split it by device and source, because an average page can hide one badly served group
- [ ] Compare it with the blog to find a larger gap

**Why:** A page-level rate is itself an aggregate. A strong segment can mask a weak one, and the loss only appears when the page is cut again.
