---
id: "analytics-attribution/platform-over-claim-ratio"
title: "Platform-Reported Conversions: Find Out How Many Sales Are Being Claimed Twice"
track: "analytics-attribution"
module: 4
order: 2
level: "intermediate"
summary: "Calculate one monthly ratio that shows how far your ad platforms collectively over-claim sales, then put their attribution settings on equal terms so you can compare them fairly."
objectives:
  - "Calculate an over-claim ratio from platform-reported conversions and backend orders"
  - "Audit each platform's attribution settings and move them to comparable windows and events"
  - "Report view-through conversions on their own line instead of blending them with click-through results"
builds_on:
  - "Established practice: each ad platform attributes conversions to its own ads within its own click and view windows"
tags: ["attribution", "ad-platforms", "over-claiming", "attribution-windows", "view-through"]
updated: "2026-12"
---

## The Core Idea

Add up the conversions your ad platforms report and you will usually get more sales than you made. Nobody is lying. Each platform counts every sale it touched, and several platforms often touch the same sale. Until you measure the size of that overlap and put the platforms on the same counting rules, you cannot compare them and you should never add them together.

## The Baseline

An ad platform can only see its own ads. When a conversion fires, it checks whether that person clicked one of its ads within a set number of days (the **click window**) or was shown one without clicking (the **view window**). If so, it claims the conversion in full.

Three consequences follow:

- A buyer who clicked ads on three platforms produces three reported conversions and one order.
- Platforms with longer windows, or with view-through counting switched on, claim more by design.
- Platforms differ in what they count (every conversion or one per person) and which date they assign it to (the day of the ad interaction or the day of the sale).

Default settings vary by platform and change over time, so read them in your own accounts instead of trusting a remembered list.

## The Upgrade

Three additions turn "platforms over-report" from a complaint into a monthly number.

### 1. The over-claim ratio

```text
Over-claim ratio = sum of conversions claimed by every platform
                   ÷ actual backend orders for the same period
```

Count claims from every tool that takes credit, including your email and SMS platforms. Use backend orders, net of cancellations, as the denominator. A ratio of 1.5 means that for every 100 real orders, platforms claimed 150.

Read it with one caution: it is a floor. Some real orders had no ad touch at all, so the claims are stacked on fewer orders than the denominator suggests. A ratio below 1 does not prove there is no double counting.

What it is good for is trend. Track it monthly against its own three-month average. A jump usually means overlap has grown: a new retargeting campaign, a newly enabled view window, or a duplicate event firing.

What it is not: a discount to apply evenly. Dividing every platform's number by 1.5 assumes each over-claims equally, which is almost never true. Sizing each platform's real contribution takes an experiment.

### 2. The attribution-window audit

Fill in one row per platform:

| Platform | Conversion event | Click window | View window | Counts | Date assigned |
| --- | --- | --- | --- | --- | --- |
| | | | | Every or one per person | Interaction or sale |

Then align them. Pick the same conversion event (the real purchase, not a softer step), the same click window, and the same counting rule. Where a setting cannot be changed, use the platform's attribution comparison view, if it has one, to read the numbers under the common setting.

### 3. A separate line for view-through

A view-through conversion means an ad was displayed to someone who later bought. It may have helped; it may have loaded below the fold for a person already heading to checkout. Report clicks and views as two lines, calculate the ratio both ways, and treat the view-through line as unverified until a lift test examines it.

## How to Apply It

1. **Get the true count.** Pull last month's completed orders from your payment or order system.
2. **Pull each platform's claimed conversions** for the same dates and purchase event, split into click-through and view-through.
3. **Calculate two ratios:** all claims over backend orders, and click-only claims over backend orders.
4. **Complete the audit table** and note every setting that differs.
5. **Align the settings** to one event, one click window and one counting rule, then recalculate the click-only ratio.
6. **Add three lines to your monthly report:** backend orders, aligned click-through claims with the ratio, and view-through claims shown separately.
7. **Set a trigger.** If the ratio moves more than 0.15 from its three-month average (a starting point; tighten it as you learn your normal variation), investigate before anyone reallocates budget.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northgate Climbing runs three bouldering gyms and sells memberships online. In March its payment system shows 500 new paid memberships.

| Source of claim | Click-through | View-through | Total claimed |
| --- | --- | --- | --- |
| Social platform A | 200 | 110 | 310 |
| Search platform | 260 | 0 | 260 |
| Short-video platform | 70 | 50 | 120 |
| Email tool | 140 | 0 | 140 |
| **All claims** | **670** | **160** | **830** |

Over-claim ratio: 830 ÷ 500 = **1.66**. Click-only: 670 ÷ 500 = **1.34**.

The audit explains much of it. The search platform uses a far longer click window than the others. The short-video platform is optimizing to, and counting, free day-pass registrations instead of paid memberships. The email tool counts a sale for anyone who opened an email, not only those who clicked.

After aligning everything to paid memberships, a seven-day click window and one conversion per person, the click-through claims become 200, 215, 45 and 95: a total of 555 and a ratio of **1.11**. The view-through line stays at 160, reported separately and marked unverified.

Two decisions change. The short-video platform, which looked like a cheap source of members, drops from 120 claims to 45 and no longer justifies the budget increase planned for it. And the report now opens with 500 memberships, never with 830.

One more check: 180 of the 500 memberships had no tracked ad or email click at all. The 555 aligned claims therefore sit on at most 320 orders, about 1.7 claims per touched order. Overlap among the platforms is still heavy, which is the case for a holdout test on the largest retargeting campaign.

## Common Mistakes

- **Summing platform conversions into a total.** Lead with backend orders; show platform figures as claims.
- **Comparing cost per acquisition across platforms on default settings.** A longer window always looks cheaper. Align first.
- **Deflating every platform by the same ratio.** The ratio measures the collective excess, not each platform's share of it.
- **Switching off view-through and forgetting it.** Keep the line visible and test it; some formats work without clicks.
- **Letting optimization events drift.** Check quarterly that every platform is counting the same real purchase.

## Action Step

Open each ad platform and your email tool, write down last month's claimed purchases, and divide the sum by your backend order count. Then fill in the audit table for every platform. You will finish with one ratio and a list of the settings that need aligning.

## Quiz

### Q1. Your over-claim ratio has been steady near 1.3 and jumps to 1.7 the month after you launch a retargeting campaign. Backend orders are flat. What is the most likely reading?
- [x] The new campaign is claiming orders that other channels already claim, without adding sales
- [ ] Retargeting has made every platform more effective
- [ ] Your backend order system is under-counting
- [ ] Ratios above 1.5 are normal and need no attention

**Why:** Claims rose while real orders did not, so the extra claims are overlap. That is exactly the pattern the trend in the ratio is meant to catch.

### Q2. Platform X reports a cost per sale of $20 using a long click window plus view-through. Platform Y reports $31 using a short click-only window. What should you do before shifting budget to X?
- [ ] Shift the budget, because $20 is lower than $31
- [ ] Divide both figures by the over-claim ratio and compare again
- [ ] Turn off Platform Y for a month
- [x] Read both platforms under the same event, click window and counting rule, with views split out

**Why:** The gap may be produced entirely by the settings. Only a comparison on aligned rules says anything about the platforms themselves.

### Q3. Your ratio is 0.9. A colleague concludes the platforms are not double counting. Is that right?
- [ ] Yes, because claims are below actual orders
- [ ] Yes, as long as view-through is switched off
- [x] No, because orders with no ad touch are in the denominator, so claims may still overlap on the orders ads did touch
- [ ] No, because a ratio below 1 means tracking is broken

**Why:** The ratio is a floor. If many orders arrive with no ad interaction, the claims are concentrated on a smaller set of orders and can still overlap heavily.
