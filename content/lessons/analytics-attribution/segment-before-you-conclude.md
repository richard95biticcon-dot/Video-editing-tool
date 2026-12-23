---
id: "analytics-attribution/segment-before-you-conclude"
title: "Segment Before You Conclude: Catch the Averages That Point the Wrong Way"
track: "analytics-attribution"
module: 5
order: 2
level: "intermediate"
summary: "Run a three-cut check and a mix-shift calculation on any rate change, so you never report a drop that was really a change in who showed up."
objectives:
  - "Check a change in any rate against three standard segment cuts before reporting it"
  - "Calculate how much of a rate change came from traffic mix and how much from real behaviour"
  - "Apply a minimum-sample rule that stops segmentation from turning into noise-hunting"
builds_on:
  - "Avinash Kaushik — Web Analytics 2.0: aggregate numbers hide what is happening; insight comes from segmenting them"
  - "Edward Simpson — Simpson's paradox: a trend in a total can reverse inside every subgroup"
tags: ["segmentation", "simpsons-paradox", "mix-shift", "conversion-rate", "reporting"]
updated: "2026-12"
---

## The Core Idea

A rate is an average, and an average moves for two reasons: people behaved differently, or different people turned up. Only the first is a change in performance. Before you report that a conversion rate, open rate or close rate went up or down, you need to know which of the two you are looking at, because the right response to each is opposite.

## The Baseline

Avinash Kaushik's *Web Analytics 2.0* makes segmentation the central habit of analysis. His argument is that a site-wide number blends visitors with completely different intentions, so it rarely tells you what to do. Break the total into meaningful groups (by source, by visitor type, by behaviour) and the groups that are doing well or badly become visible. An aggregate tells you that something moved; a segment tells you where.

Most marketers accept this and still report the aggregate, because segmenting feels optional: something you do when you have time to dig.

## The Upgrade

### Why segmenting is not optional

Statistics has a named trap that makes the case stronger than "segments add detail". In **Simpson's paradox**, associated with the statistician Edward Simpson, a trend in the combined data reverses inside the subgroups. Your overall conversion rate can fall while the rate in *every* segment rises. No calculation is wrong. The mix simply shifted toward a group that has always converted at a lower rate.

This is common in marketing for a plain reason: growth usually comes from colder audiences. Scale a paid channel and you add visitors who convert less often than your email list, so the blended rate drops on the day your marketing starts reaching more people.

### The three-cut check

Before reporting any rate change, cut it three ways:

1. **Source or channel** (email, paid, organic, referral).
2. **New versus returning** visitors or customers.
3. **Device or product**, whichever varies more in your business.

For each cut, look at two things per segment: its rate in both periods, and its share of the total in both periods.

### The mix-shift calculation

Ask what the overall rate would have been if the mix had stayed the same:

```
Mix-adjusted rate = sum of (each segment's OLD share of volume x its NEW rate)

Rate effect = mix-adjusted rate - old overall rate
Mix effect  = new overall rate - mix-adjusted rate
```

The rate effect is the change in behaviour. The mix effect is the change in who arrived. The two add up to the total change.

### The minimum-sample rule

Slice far enough and you will always find a segment that looks dramatic. Three guardrails:

- **Stop at the three standard cuts**, one at a time. Do not cross them (paid, new, mobile, product B) unless a single cut shows something worth chasing.
- **Ignore any segment with fewer than 30 conversions in either period.** This is a working floor, not a statistical law; below it, a handful of sales rewrites the rate.
- **Run a rough wobble check.** Take the conversion count, plus or minus twice its square root, and divide by visits. If the two periods' ranges overlap, call the segment "no clear change". It is an approximation that suits low rates and is good enough to stop false alarms.

## How to Apply It

1. **Write the claim you are about to make**, for example "booking rate fell from 4.0% to 3.3%".
2. **Pull visits and conversions by segment** for both periods, for the first cut (source).
3. **Compute each segment's rate and share of visits** in both periods.
4. **Calculate the mix-adjusted rate**, then the rate effect and the mix effect.
5. **Apply the sample rule**: drop segments under 30 conversions and run the wobble check on the rest.
6. **Repeat for the other two cuts.** If one cut shows a large mix effect, that is your story.
7. **Report in one sentence**: total change, how much is mix, how much is rate, and which segment drove it.

## Worked Example

*Hypothetical business; numbers are illustrative.* Lanternfish runs escape rooms in three cities. Its key rate is the share of landing-page visitors who book a session. In the monthly review the rate has fallen from 4.0% to 3.3%, and the proposal on the table is to roll back last month's page redesign.

The first cut, by source:

| Source | Visits (before) | Bookings | Rate | Visits (after) | Bookings | Rate |
| --- | --- | --- | --- | --- | --- | --- |
| Email | 4,000 | 320 | 8.0% | 4,000 | 340 | 8.5% |
| Organic search | 5,000 | 190 | 3.8% | 5,000 | 200 | 4.0% |
| Paid social | 6,000 | 90 | 1.5% | 16,000 | 280 | 1.75% |
| **Total** | **15,000** | **600** | **4.0%** | **25,000** | **820** | **3.3%** |

Every source converts at a higher rate than before, yet the total fell. Paid social went from 40% of visits to 64% after the budget was raised.

**Mix-adjusted rate**, using old shares (email 26.7%, organic 33.3%, paid social 40%) and new rates:

(0.267 x 8.5%) + (0.333 x 4.0%) + (0.40 x 1.75%) = 4.3%

- Rate effect: 4.3% - 4.0% = **+0.3 points**
- Mix effect: 3.3% - 4.3% = **-1.0 points**

**Sample check.** All three segments clear 30 bookings. The wobble check on paid social gives roughly 1.2% to 1.8% before and 1.5% to 2.0% after. The ranges overlap, so the honest wording is "no evidence any source got worse", not "every source improved".

The report becomes: "Booking rate fell 0.7 points. Mix took off 1.0 point as paid social grew from 40% to 64% of traffic; rates within sources added back 0.3. At a constant mix the rate would be 4.3%. Total bookings rose from 600 to 820." The redesign stays. The real question, whether the extra paid bookings are worth their cost, moves to the paid budget review.

## Common Mistakes

- **Reporting the blended rate alone.** Always pair it with the mix-adjusted rate when volume by source has changed.
- **Treating a mix-driven drop as a page problem.** Changing the page will not undo a change in who is arriving. Judge the new traffic on its own economics.
- **Using mix as an excuse.** If the rate effect is negative, behaviour really did get worse. Say so.
- **Slicing until something turns red.** Stick to the three cuts and the 30-conversion floor; a finding in a tiny cross-segment is usually chance.
- **Comparing segments with different definitions across periods.** If the "paid" bucket changed between months, fix the definition before comparing.

## Action Step

Take the last rate change you reported or were shown. Pull visits and conversions by source for both periods into a five-column sheet, compute the mix-adjusted rate, and write one sentence splitting the change into mix effect and rate effect. Save the sheet as your template for the next review.

## Quiz

### Q1. Your email click rate dropped from 3.2% to 2.6% in the month you added 20,000 subscribers from a giveaway. What should you check first?
- [ ] Whether the subject lines got worse
- [x] The click rate of pre-existing subscribers and of giveaway subscribers separately
- [ ] Whether the sending domain was penalized
- [ ] Nothing; a larger list always clicks less

**Why:** A large new group with different behaviour entered the average. Splitting old from new subscribers shows whether anyone's behaviour changed or the mix alone moved the rate.

### Q2. Overall conversion rose from 2.0% to 2.4%. The mix-adjusted rate, using old shares and new rates, is 1.9%. What is the correct reading?
- [ ] Performance improved by 0.4 points
- [ ] The data must contain an error
- [ ] Mix had no effect on the result
- [x] Behaviour got slightly worse and a favourable mix shift hid it

**Why:** The rate effect is 1.9% minus 2.0%, a small decline, while the mix effect is plus 0.5 points. The headline improvement came from a shift toward higher-converting segments, not better performance.

### Q3. Cutting by device, you find tablet conversion fell from 5.0% to 2.5%: 6 orders, then 3. What should you do with this?
- [x] Note it as too small to read
- [ ] Report it as the main cause of the month's change
- [ ] Cut tablets further by source and by new versus returning to find the problem
- [ ] Pause all campaigns that reach tablet users

**Why:** Both periods fall far below the 30-conversion floor, so the halving is three orders' difference. Slicing it further would only produce smaller, noisier numbers.
