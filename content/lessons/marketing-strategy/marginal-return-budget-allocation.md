---
id: "marketing-strategy/marginal-return-budget-allocation"
title: "Allocate by the Next Dollar: Use Diminishing Returns to Move Money Between Channels"
track: "marketing-strategy"
module: 6
order: 4
level: "advanced"
summary: "Run stepped spend changes, calculate what each extra customer really costs in every channel, and shift budget toward the best next dollar while checking the move against blended results."
objectives:
  - "Distinguish average cost per customer from marginal cost per customer"
  - "Estimate marginal cost in each channel from stepped spend changes"
  - "Reallocate budget toward the best margin and verify the shift against blended business results"
builds_on:
  - "Established practice in media planning: diminishing-returns (response) curves"
  - "Established economics: the equimarginal principle of shifting resources until the return on the last unit is equal across uses"
tags: ["budget-allocation", "marginal-return", "diminishing-returns", "attribution", "incrementality", "paid-media"]
updated: "2026-12"
---

## The Core Idea

The channel with the best average result is often the worst place to put more money. What matters for allocation is what the *next* dollar buys, and that can be very different from what the average dollar bought. Measure the margin, and money starts moving to where it still has room to work.

## The Baseline

Two long-established ideas sit under this lesson.

**Diminishing returns.** Media planners describe the relationship between spend and results as a response curve. Early spend in a channel reaches the most receptive people. Each further increment reaches people who are less interested, costlier to reach, or already reached. The curve flattens.

**The equimarginal principle.** Economics teaches that a fixed resource is best divided when the return on the last unit is the same in every use. If the last dollar in channel A returns less than the last dollar in channel B, moving a dollar from A to B raises the total. You keep moving until the margins meet.

Large advertisers estimate these curves with marketing mix models, statistical models that relate sales to spend across channels over time. Those typically need years of data and specialist skill.

## The Upgrade

You can get most of the benefit with arithmetic, provided you correct for one trap.

### Measure the margin with steps

Change one channel's spend by a deliberate step, hold it long enough to cover a normal purchase cycle, and compare.

```text
Marginal cost per customer = (spend at step 2 - spend at step 1)
                             / (customers at step 2 - customers at step 1)
```

Set this beside the usual average (total spend divided by total customers). A channel can show an average of $100 and a margin of $250 at the same moment. The average says "our best channel." The margin says "full."

Steps can go down as well as up. Cutting a channel by 20 percent and losing almost no customers tells you the last 20 percent was buying very little.

### Apply a reallocation rule

```text
1. Compute marginal cost per customer for each channel.
2. Move 10-20 percent of the donor channel's budget from the worst margin
   to the best margin.
3. Never fund a channel past the point where its margin exceeds your
   allowable cost per customer.
4. Re-measure after the move. Margins shift as spend shifts.
```

Move in small amounts because the curve you have measured is only two points wide. The margin in the receiving channel will worsen as it absorbs more.

### Correct for attribution that flatters demand capture

Here is the trap. Channels that sit close to the purchase, such as branded search, retargeting and affiliate coupon sites, are present when a sale happens and are credited for it by click-based attribution. Many of those buyers were already on their way. Channels that create interest earlier get little credit because the tracking between an ad seen and a later purchase is patchy, more so under current privacy limits.

So do not compute margins from platform-reported conversions alone. Use two checks.

- **Blended check.** Count customers in the business's own system (orders, bookings, billing), not in the ad dashboards. After a shift at the same total budget, cost per new customer across all channels should hold or improve. If platform numbers improved while the blended figure got worse, the shift moved credit, not customers.
- **Step-down test for capture channels.** Reduce a demand-capture channel in one region or for a set period and watch total customers there. If total customers barely change, most of that channel's reported result was not incremental, meaning it was not caused by the spend.

## How to Apply It

1. **Set the allowable cost per customer** from your margins and how fast you need the money back.
2. **Record a baseline** for each channel: spend, platform-reported customers and total customers from your own records.
3. **Step one channel at a time** by 20-30 percent, up or down, and hold everything else as steady as you can.
4. **Hold the step for at least one purchase cycle.** Avoid weeks distorted by holidays or promotions.
5. **Calculate the marginal cost** for the step, using the change in total customers where possible.
6. **Rank channels by margin** and apply the reallocation rule.
7. **Run the blended check** over the following cycle and reverse the move if the blended figure worsens.
8. **Repeat each quarter.** Curves move with seasons, competitors and creative fatigue.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northlight Strength sells an online strength-training programme for people over 50. A new member is worth enough that the allowable cost per sign-up is $220. Monthly spend is $20,000 and the founder wants to add $3,000 to search ads, the channel with the best average.

Over three months the team steps each channel in turn, counting sign-ups in the billing system:

| Channel | Step 1 spend / sign-ups | Step 2 spend / sign-ups | Average at step 1 | Marginal cost |
| --- | --- | --- | --- | --- |
| Non-brand search | $9,000 / 90 | $12,000 / 102 | $100 | $3,000 / 12 = $250 |
| Paid social video | $6,000 / 40 | $8,000 / 52 | $150 | $2,000 / 12 = $167 |
| Retirement-newsletter sponsorships | $4,000 / 20 | $6,000 / 31 | $200 | $2,000 / 11 = $182 |
| Branded search | $1,000 / 30 reported | $500 / 28 reported | $33 | See below |

Search has the best average and the worst margin. At $250 it is past the $220 limit, so search goes back to $9,000. Of the $3,000 the founder meant to add there, $2,000 goes to paid social, the best margin, and $1,000 to sponsorships.

Branded search looked unbeatable at $33. When its spend was halved, total sign-ups in the billing system barely moved. Most people searching the company's name were going to join anyway. The team keeps $500 to defend against competitors bidding on the name, moves the other $500 to sponsorships, and stops counting those sign-ups as won by the ads.

**Blended check.** Baseline: $20,000 for 180 sign-ups, or $111 each. The founder's plan, $23,000 with the increase in search, would have brought about 192, or $120 each. The month after the actual changes, $23,000 brings 199, or $116 each. The move stays, and social will be stepped again next quarter to see where its margin now sits.

## Common Mistakes

- **Scaling the channel with the best average.** Ask what the last step cost, not what the whole budget averaged.
- **Changing several channels at once.** You cannot tell which change caused the result. Step one at a time.
- **Reading a step after one week.** Short windows are noisy and miss slower buyers. Wait a full purchase cycle.
- **Trusting platform conversions for capture channels.** Check against total customers; reduce spend and see what is actually lost.
- **Moving everything in one go.** Two data points do not define a curve. Shift 10-20 percent, then measure again.

## Action Step

Pick your largest channel. Find two past periods of similar season when its spend differed by at least 20 percent. Calculate the marginal cost per customer between them with the formula above and write it next to the channel's average.

## Quiz

### Q1. Channel A has an average cost per customer of $80; its last spend increase produced extra customers at $300 each. Channel B averages $140 and its last increase cost $160 per extra customer. Your allowable cost is $200. Where should the next budget go?
- [ ] Channel A, because its average cost per customer is far lower than Channel B's
- [x] Channel B, because its marginal cost is lower and within the allowable limit
- [ ] Split evenly, because both are profitable on average
- [ ] Neither, because both margins are above their averages

**Why:** Allocation depends on what the next dollar buys. A's margin of $300 exceeds the limit, while B still adds customers at $160.

### Q2. You shift budget from paid social to retargeting. The retargeting dashboard reports many more conversions, but total new customers in your order system fall slightly. What is the most likely explanation?
- [ ] The order system is undercounting
- [ ] Retargeting needs a larger budget and more time before its real effect shows up
- [ ] Paid social was never producing customers
- [x] Retargeting is being credited for buyers who would have purchased anyway

**Why:** Capture channels sit near the sale and collect credit. When reported conversions rise but the blended count falls, credit moved and real demand shrank.

### Q3. You cut a channel's spend by 25 percent for a full purchase cycle and total customers drop by only 2 percent. What does this tell you?
- [x] The last quarter of that spend was buying very few customers and can be redeployed to a better margin
- [ ] The channel does not work and should be switched off entirely
- [ ] The test was invalid because spend went down rather than up
- [ ] The channel should be restored and doubled

**Why:** A step down measures the margin as well as a step up. It shows the removed portion had a very high marginal cost, though it says nothing about the remaining spend, so cutting everything would go beyond the evidence.
