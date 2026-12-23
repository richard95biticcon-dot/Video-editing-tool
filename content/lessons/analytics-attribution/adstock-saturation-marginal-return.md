---
id: "analytics-attribution/adstock-saturation-marginal-return"
title: "Adstock and Saturation: Find the Spend Level Where the Next Dollar Stops Paying"
track: "analytics-attribution"
module: 8
order: 2
level: "advanced"
summary: "Estimate what your next dollar earns in each channel, even without a model, and move budget in capped steps toward the channels where it still pays."
objectives:
  - "Distinguish average return from marginal return on a response curve"
  - "Approximate marginal CAC for a channel from your own history of spend changes"
  - "Apply a capped-step rule to move budget from saturated channels to ones with room"
builds_on:
  - "Simon Broadbent — adstock: the carry-over of advertising's effect into later periods"
  - "Established practice: saturation (diminishing-returns) curves relating spend to response"
tags: ["marginal-return", "adstock", "saturation", "budget-allocation", "marginal-cac"]
updated: "2026-12"
---

## The Core Idea

Your dashboard shows what a channel earned on average across all its spend. Your budget decision is about the next dollar only, and the next dollar almost always earns less than the average. A channel with the best average return can be the worst place to add money.

## The Baseline

Two ideas describe how advertising spend turns into response.

**Adstock.** Simon Broadbent introduced the term for the way advertising keeps working after it runs. Someone who hears your ad this week may buy in three weeks. A common way to model this is to let each week carry forward a fixed fraction of the previous week's accumulated advertising pressure, so the effect fades gradually instead of stopping. The practical consequences: results lag spend, and a channel you just cut will look healthy for a while on momentum you already paid for.

**Saturation.** As you spend more in a channel, each extra dollar reaches people who are less interested, have already seen the ad, or cost more to reach. Plot spend against response and the line bends over. This is a **response curve**. Mix models estimate one per channel.

The curve gives two different numbers at any spend level. **Average return** is total response divided by total spend. **Marginal return** is the slope: the response added by the last dollar. On a curve that bends over from the first dollar, marginal is always below average. Where a channel needs a minimum spend before it responds at all, that holds only once spend is past the point where average return peaks.

## The Upgrade

Most teams have no response curves and allocate by average CAC or ROAS, which rewards channels for the cheap early customers they found long ago. Two tools fix this without a model.

### Tool 1: marginal CAC from your own spend changes

Find two periods in the same channel with clearly different spend, and compare the differences.

```text
Marginal CAC = (spend in higher period - spend in lower period)
               / (new customers in higher period - new customers in lower period)
```

Conditions that make the number usable:

- The spend difference is at least about 20%, or it drowns in normal weekly noise.
- Both periods are mature, meaning the usual conversion lag and any carry-over have played out. For channels with heavy adstock, skip the first weeks after a change.
- The periods are comparable: no promotion in one and not the other, and similar season. If season differs, compare each period with the same weeks a year earlier.
- Customers come from backend records, with the same counting method in both periods.

Treat the result as a rough range. One comparison is an anecdote; three that agree are evidence.

### Tool 2: the capped-step reallocation rule

Compare each channel's marginal CAC with your **allowable CAC** (the most you can pay for a customer and still hit your margin target, from the lesson Allowable CAC: Set a Spending Ceiling for Every Segment Before the Auction Does).

| Marginal CAC versus allowable | Action |
| --- | --- |
| Above allowable | Donor: reduce by one step |
| Below allowable | Receiver: increase by one step |
| Within about 10% either way | Hold |
| Unknown (spend never varied) | Create a deliberate step up or down to learn it |

One **step** is at most 15% of a channel's current budget. When money moves between two channels, size the step from the smaller budget, so neither side moves by more than 15%. After each step, wait one full maturity window, recompute, and repeat. Stop when marginal CACs across channels are roughly level, or all sit near allowable. Small steps matter because your estimate is local: it describes the curve near where you have been, not far beyond it.

## How to Apply It

1. **List monthly spend and backend new customers** per channel for the past 12 to 18 months.
2. **Mark usable pairs:** periods at least 20% apart in spend with no promotion or season mismatch.
3. **Compute marginal CAC** for each pair, and note the range per channel.
4. **Classify each channel** as donor, receiver, hold or unknown against allowable CAC.
5. **Move one capped step** from the clearest donor to the clearest receiver.
6. **Wait one maturity window,** recompute, and log the result as a new data point on that channel's curve.

## Worked Example

*Hypothetical business; numbers are illustrative.* Gleamline books mobile car detailing online in a dozen cities. Allowable CAC for a new customer is $120.

| Channel | Lower month | Higher month | Average CAC at higher level |
| --- | --- | --- | --- |
| Paid search | $20,000, 250 customers | $26,000, 280 customers | $93 |
| Video ads | $8,000, 64 customers | $11,000, 94 customers | $117 |

On averages, search wins easily. Now the margins:

- **Paid search:** $6,000 more bought 30 more customers. Marginal CAC is $200, well above $120.
- **Video ads:** $3,000 more bought 30 more customers. Marginal CAC is $100, below $120.

Search is the donor despite its better average, because its early dollars captured people already looking for a detailer and the extra dollars are bidding on weaker queries. Video has the smaller budget, so one step is 15% of $11,000, or $1,650, moved from search to video.

The team waits six weeks, since their data shows video-driven bookings trail spend by about a month. At $12,650, video gained 15 customers for the extra $1,650, a marginal CAC of $110. That is within 10% of allowable, so video moves to hold. Search, now at $24,350, lost only 8 customers for the $1,650 removed, a marginal CAC of about $206 on the dollars cut. One more step comes out of search and goes to a test of a third channel.

## Common Mistakes

- **Ranking channels by average CAC.** Compute the marginal figure before adding budget anywhere.
- **Judging a cut too early.** Carry-over props up results for weeks. Wait the full window before declaring a channel was not needed.
- **Moving the whole budget at once.** Your estimate holds near current spend. Step, measure, step again.
- **Comparing a promotion month with a normal month.** The promotion, not the spend, explains the difference. Discard that pair.
- **Using platform-reported conversions.** Over-claiming grows with spend in some channels. Count customers from the backend.

## Action Step

Pick your largest channel. Find its highest-spend and lowest-spend comparable months from the past year, pull backend new customers for both, and compute marginal CAC. Write it next to the channel's average CAC and your allowable CAC, then label the channel donor, receiver or hold.

## Quiz

### Q1. Channel A has an average CAC of $60 and a marginal CAC of $180. Channel B has an average CAC of $110 and a marginal CAC of $90. Allowable CAC is $130. Where does the next budget step go?
- [ ] To A, because its average CAC is far lower
- [x] From A to B: A's next dollar costs too much, B's does not
- [ ] Nowhere, because both averages are under allowable
- [ ] Out of both channels, because marginal figures are unreliable

**Why:** Allocation decisions concern the next dollar. A is past the point where extra spend pays; B still has room.

### Q2. You cut a radio budget by 15% and sales did not change in the following two weeks. What is the sound conclusion?
- [ ] The cut dollars were wasted, so cut again immediately
- [ ] Radio has no effect on sales at all
- [ ] The marginal CAC of radio is zero
- [x] It is too early to tell, because carry-over from earlier advertising can hold sales up for a while

**Why:** Adstock means past advertising keeps working after it stops. Judge the change only after a full maturity window.

### Q3. Why does the reallocation rule cap each move at a small share of the channel's budget?
- [x] The marginal estimate only describes the curve near your current spend, so large jumps go beyond what you know
- [ ] Ad platforms penalize any budget change above that size
- [ ] Small moves guarantee that the result will be profitable
- [ ] Large moves make average CAC impossible to calculate

**Why:** A response curve bends, and your estimate comes from a narrow spend range. Small steps let you re-measure before the curve changes shape under you.
