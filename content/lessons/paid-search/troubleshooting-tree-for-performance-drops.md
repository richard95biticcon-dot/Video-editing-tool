---
id: "paid-search/troubleshooting-tree-for-performance-drops"
title: "Diagnose a Performance Drop in Order: A Troubleshooting Tree for Any Account"
track: "paid-search"
module: 8
order: 1
level: "advanced"
summary: "Trace any fall in conversions to its cause by checking tracking, demand, competition, your own changes and the website in that order, and apply the fix that matches."
objectives:
  - "Break a conversion drop into impressions, click rate and conversion rate to see which part moved"
  - "Check five possible causes in a fixed order, opening the right report at each step"
  - "Match the fix to the cause instead of reaching for bids and budgets first"
builds_on:
  - "Frederick Vallaeys — Digital Marketing in an AI World: the doctor, pilot and teacher roles of the search marketer"
tags: ["paid-search", "diagnostics", "troubleshooting", "conversion-tracking", "auction-insights"]
updated: "2026-12"
---

## The Core Idea

When results fall, the order in which you investigate matters more than how fast you react. Most bad fixes in a search account are correct treatments applied to the wrong illness: bids raised to cure a broken tag, budgets cut to cure a seasonal dip. A fixed checking order stops you from treating a symptom you have not yet explained.

## The Baseline

In *Digital Marketing in an AI World*, Frederick Vallaeys argues that as platforms automate bidding and targeting, three roles remain for the human. The **teacher** gives the machine good goals and data. The **pilot** monitors the automation and takes over when it drifts. The **doctor** examines an account, works out what is wrong and only then prescribes a treatment.

The doctor role carries the important discipline: diagnosis comes before prescription. What the role does not come with is a procedure. Told to diagnose first, most people still open the account, see cost per conversion up, and change the bid strategy.

## The Upgrade

Give the doctor a protocol with two parts: a decomposition and a checking order.

### Part 1: Find which number moved

Conversions are the product of three figures:

```text
conversions = impressions x click rate x conversion rate
```

Compare the bad period with an equal, earlier period and write down the percentage change in each of the three. One of them usually carries most of the drop, and that tells you which branches are live.

### Part 2: Check causes in this order

| Order | Cause | Report to open | Signature | Fix |
| --- | --- | --- | --- | --- |
| 1 | Tracking | Conversions by conversion action, by day, set against your own order or lead records | Clicks steady; one action falls sharply from a specific date while your records hold | Repair the tag; exclude the affected dates from bidding data; leave bids alone |
| 2 | Demand | Impressions next to search impression share, plus a search interest tool, against the same weeks last year | Impressions down while impression share holds | No account fix; reset expectations and budget for the period |
| 3 | Competition | Auction insights by week | Impression share lost to rank rises, cost per click rises, a new name appears or overlaps more often | Improve ad relevance and assets first; raise bids only where your economics allow |
| 4 | Your changes | Change history, lined up against the date the drop began | An edit to targets, budgets, match types, negatives or ads lands just before the drop | Revert it, or wait out the learning period if the change was deliberate |
| 5 | Website | Landing page report by device, plus a manual test of the form or checkout | Impressions and click rate steady, conversion rate down, tracking already verified | Repair the page; pause the affected ads until it is fixed |

The order is not arbitrary. Tracking goes first because a tracking fault corrupts every other reading and also feeds bad data to automated bidding. Demand and competition come next because they are outside your control, and no setting will undo them.

**Stop rule:** when a branch explains the size and the timing of the drop, apply its fix and stop. If it explains only part, carry the remainder to the next branch.

## How to Apply It

1. **Define the drop.** Pick the bad period and an equal comparison period with the same weekdays. Note the date the fall began.
2. **Decompose.** Record the change in impressions, click rate and conversion rate. Mark the largest.
3. **Reconcile tracking.** Count conversions per action per day and compare them with orders or leads in your own system. A gap that opens on one date is a tracking fault until proven otherwise.
4. **Check demand.** If impressions fell but impression share did not, fewer people searched. Confirm against the same weeks a year earlier.
5. **Check competition.** Open auction insights. Look for a new entrant, rising overlap or impression share lost to rank.
6. **Read the change history.** List every edit in the ten days before the drop, including automatically applied recommendations.
7. **Test the site.** Submit the form or place a test order on a phone and a desktop. Check the landing page report for a page whose conversion rate collapsed.
8. **Write the diagnosis in one sentence** before touching a setting: the cause, the evidence, the fix.

## Worked Example

*Hypothetical business; numbers are illustrative.* Ashby Motor Works runs three repair garages and uses a target cost per acquisition strategy. Booking requests in the account fall from 84 to 51 across two fortnights. The owner wants to raise the target so the system bids harder.

The marketer decomposes first. Impressions: 21,000 to 20,400, nearly flat. Click rate: 6.1% to 6.0%. Conversion rate: 6.6% to 4.2%. Demand and competition look quiet, so the suspects are tracking and the website.

Step 1 settles it. Split by action, phone call conversions are steady at 44 and 42. Online booking form conversions go from 40 to 9, and the fall starts on the 9th. The workshop diary shows online requests roughly unchanged across both fortnights. Customers are still booking; the account has stopped seeing them. The booking software was updated on the 9th and its confirmation page moved to a new address, so the tag that fired on the old one went silent.

The diagnosis sentence: form tracking broke on the 9th when the confirmation address changed; real bookings are steady; repair the tag and exclude the 9th onward from bidding data. No target changes. Had the target been raised, the garages would have paid more per click to fix a problem that did not exist.

## Common Mistakes

- **Starting at bids.** Bids are the easiest lever to reach and the cause least often. Reach them last.
- **Comparing unequal periods.** A week with a public holiday against a normal week manufactures a drop. Match weekdays and length.
- **Reading account totals only.** A fault in one conversion action or one campaign hides in the total. Segment before you conclude.
- **Stopping at the first plausible story.** A competitor did appear, but did it appear on the date the drop began? Check size and timing.
- **Forgetting conversion delay.** If buyers take days to convert, the latest days always look weak. Exclude the most recent days from the comparison.

## Action Step

Create a one-page diagnosis sheet. Put the five causes in order down the left, and for each write the exact report you would open in your account and where your own order or lead records live. Then run steps 1 and 2 on last week against the week before, so you know your normal variation before a real drop arrives.

## Quiz

### Q1. Conversions are down by a third. Impressions and click rate are unchanged, and conversion rate fell sharply from one specific date. What do you check first?
- [ ] Auction insights for a new competitor
- [x] Conversions per action against your own order or lead records
- [ ] Whether the daily budget is limiting the campaign in the afternoons and evenings
- [ ] Search interest compared with last year

**Why:** Steady impressions and clicks with a sudden conversion rate fall points to tracking or the website, and tracking is checked first because a fault there distorts every other reading.

### Q2. Impressions fell by a quarter, but search impression share is unchanged and auction insights shows the same competitors as before. What is the right response?
- [ ] Raise bids across the account until the lost impressions have been recovered
- [ ] Switch every keyword to broad match
- [ ] Rewrite the ads to improve click rate
- [x] Treat it as lower demand and reset expectations for the period

**Why:** Holding the same share of a smaller number of searches means fewer people are searching. No bid or ad change creates searches that are not happening.

### Q3. You find that a competitor entered the auction three weeks ago, but your drop began four days ago, the day after a target change in your change history. How should you read this?
- [x] The target change fits the timing and should be examined as the cause before the competitor
- [ ] The competitor is the cause, because competition is checked before your own changes
- [ ] Both are equally likely, so raise bids and revert the change together
- [ ] Neither matters until the website has been tested

**Why:** A cause must explain when the drop began as well as how large it was. The competitor's arrival does not match the date; the change does.
