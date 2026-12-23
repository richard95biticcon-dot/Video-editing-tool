---
id: "paid-social/blended-efficiency-scoreboard"
title: "Steer by Blended Efficiency: A Three-Layer Scoreboard Beyond Platform ROAS"
track: "paid-social"
module: 7
order: 2
level: "advanced"
summary: "Build a three-layer scoreboard that assigns total budget, channel allocation and creative choices each to the one number that can support that decision."
objectives:
  - "Calculate marketing efficiency ratio and blended new-customer acquisition cost from business records"
  - "Assign budget, channel and creative decisions to the layer of data that can actually support each one"
  - "Interpret disagreement between blended and platform numbers and choose the next check"
builds_on:
  - "Established practice among direct-to-consumer advertisers: marketing efficiency ratio and blended new-customer acquisition cost"
tags: ["blended-metrics", "mer", "new-customer-cac", "scoreboard", "measurement"]
updated: "2026-12"
---

## The Core Idea

No single advertising number is trustworthy for every decision. Business-level totals are honest but blunt; platform figures are detailed but self-interested; ad-level figures are useful only for ranking. Match each decision to the layer that can bear its weight and most reporting arguments disappear.

## The Baseline

When per-platform attribution became unreliable, direct-to-consumer advertisers started steering by figures taken from their own books instead of from the ad platforms. Two became standard.

**Marketing efficiency ratio (MER)** is total revenue divided by total ad spend across every channel for the same period. Nothing is attributed to anything, so no platform can inflate it.

**Blended new-customer acquisition cost**, often shortened to nCAC, is total ad spend divided by the number of first-time customers in the period. It answers the question a growing business cares about most: what does a new customer cost, all in?

Both are hard to game. The practice has a well-known weakness, though: blended numbers tell you whether advertising as a whole is paying, and nothing about which channel or which ad deserves the next dollar. Teams that rely on blended figures alone end up making allocation decisions by instinct.

## The Upgrade

Keep the blended numbers and give each layer of data one job.

| Layer | Numbers | The decision it supports | What it cannot tell you |
| --- | --- | --- | --- |
| 1. Business | MER, nCAC, new-customer count | How much to spend in total: raise, hold or cut | Where the money should go |
| 2. Channel | Platform CPA divided by a tested correction factor | How to split budget between platforms and campaign types | Whether total spend is right |
| 3. Ad | Platform CPA and early indicators, as rankings | Which ads to scale, keep or cut within one campaign | Anything in absolute terms |

**Layer 2 needs a correction factor.** This is the share of a platform's reported conversions that an incrementality test found the ads truly caused (covered in the lesson Prove Your Ads Cause Sales: Lift Studies, Geo Holdouts and Switch-Off Tests). If the factor is 0.6, a reported CPA of $40 becomes $40 / 0.6, about $67. Until you have tested, use a deliberately cautious assumption, label it as untested, and apply a lower factor to retargeting than to prospecting.

**Layer 3 is relative only.** Ads in the same campaign are measured under the same rules and the same bias, so their order is informative even when their absolute numbers are not. Say "ad C beats ad A", never "ad C acquires customers for $22".

### When the layers disagree

Review the three layers together once a week. The pattern of disagreement is itself a diagnosis.

| What you see | Likely meaning | Next check |
| --- | --- | --- |
| Platform CPA improves, nCAC worsens | Spend is drifting toward existing customers or people already about to buy | New-customer share of orders; share of spend in retargeting |
| Platform CPA worsens, MER and nCAC hold | Tracking lost events, or the ads are driving sales the platform cannot see | Event match between platform and store orders |
| MER improves, nCAC worsens | Repeat buyers are carrying revenue while acquisition gets more expensive | Revenue split between new and returning customers |
| Everything worsens together | A real drop in demand or in conversion, not a measurement artefact | Site conversion rate, pricing, stock and season |

## How to Apply It

1. **Build layer 1 from your own records.** Each week, take total revenue, new-customer count and total ad spend from the store and the ad invoices, not from ad dashboards.
2. **Set layer 1 targets.** Derive a maximum nCAC from your margins and a minimum MER you need to stay profitable.
3. **Add layer 2.** For each platform, record spend, reported CPA, correction factor and adjusted CPA. Mark each factor as tested or assumed, with a date.
4. **Add layer 3 as ranks.** Inside each campaign, list ads in order of reported CPA and show the rank, not the dollar figure, in the summary.
5. **Write the decision rule on the scoreboard.** Total budget moves only on layer 1. Channel split moves only on adjusted CPA. Ad decisions never move the total budget.
6. **Run the weekly disagreement check** using the table above and note which pattern, if any, you saw.

## Worked Example

*Hypothetical business; numbers are illustrative.* Saltgrass Skincare sells refillable skincare online. Its maximum nCAC is $65 and it needs MER of at least 3.5.

Week one: revenue $60,000, ad spend $15,000, 250 new customers. MER is 4.0 and nCAC is $60. Layer 1 says the total is healthy and can rise modestly, so the team adds $1,500 a week.

Layer 2 shows where:

| Platform | Spend | Reported CPA | Factor | Adjusted CPA |
| --- | --- | --- | --- | --- |
| Meta | $11,000 | $40 | 0.6 (tested in spring) | $67 |
| TikTok | $4,000 | $50 | 0.8 (assumed) | $63 |

On reported CPA, Meta looks clearly better. Adjusted, the two are close, and TikTok's factor is only an assumption. The team sends the extra $1,500 to TikTok and books a test to replace the assumed factor.

Week four: Meta's reported CPA drops to $32 and the media buyer asks for more budget. Layer 1 disagrees: new customers have slipped to 236 on $16,500 of spend, so nCAC is about $70, over the limit. That is the first pattern in the table. A look at the campaigns shows an automated campaign shifting delivery toward past buyers. The team adds an existing-customer exclusion, holds total spend, and declines the increase.

## Common Mistakes

- **Raising total budget because one platform's ROAS looks strong.** Total budget is a layer 1 decision. Check nCAC first.
- **Using MER alone when repeat revenue is large.** A loyal customer base can hold MER up while acquisition quietly fails. Always pair it with nCAC.
- **Treating an assumed correction factor as a finding.** Label it, date it and schedule the test that replaces it.
- **Reporting ad-level CPA in dollars to the business owner.** Report ranks and the action taken; absolute ad-level figures invite false precision.
- **Reading one week.** Blended figures swing with promotions and paydays. Use a trailing four-week view alongside the weekly one.

## Action Step

Create a one-tab spreadsheet with three blocks labelled Business, Channel and Ad. Fill the Business block for last week from your store and ad invoices: revenue, ad spend, new customers, MER and nCAC. In the Channel block, enter each platform's reported CPA and write "factor: assumed" beside it with the value you will use for now.

## Quiz

### Q1. Your platform dashboard shows CPA falling for three weeks while blended new-customer cost rises. What is the most useful next check?
- [ ] Increase the budget, because three weeks of falling CPA show the platform has become more efficient
- [x] Check the new-customer share of orders and how much spend reaches existing customers
- [ ] Switch to a longer attribution window
- [ ] Replace all running ads with new creative

**Why:** Improving platform CPA alongside worsening nCAC usually means the platform is claiming sales from people who already buy from you. New-customer share confirms or rules that out.

### Q2. Which decision should be made from ad-level platform CPA?
- [ ] Whether to raise the company's total advertising budget next month
- [ ] How to split spend between two different platforms
- [ ] What the business's true cost per new customer is
- [x] Which of four ads inside one campaign to scale and which to turn off

**Why:** Ads in one campaign share the same measurement bias, so their relative order is reliable even though the absolute figures are not.

### Q3. A platform reports a CPA of $45 and your tested correction factor for it is 0.75. Your maximum acceptable cost is $55. What do you conclude?
- [x] Adjusted CPA is $60, so this channel is over the limit
- [ ] Adjusted CPA is about $34, so the channel has plenty of headroom
- [ ] The factor is irrelevant because reported CPA is under $55
- [ ] The channel should be switched off immediately without further review

**Why:** Dividing reported CPA by the factor gives $45 / 0.75 = $60. The correction makes costs higher, not lower, because only part of the reported conversions were caused by the ads.
