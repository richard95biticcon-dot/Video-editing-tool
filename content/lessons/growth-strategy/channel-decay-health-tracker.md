---
id: "growth-strategy/channel-decay-health-tracker"
title: "Every Channel Decays: Spot the Slide Before It Hits Your Numbers"
track: "growth-strategy"
module: 5
order: 5
level: "intermediate"
summary: "Build a monthly tracker that follows response rate and marginal cost per channel, labels each one emerging, working or saturating, and tells you what to do at each stage."
objectives:
  - "Track response rate and marginal cost trends for each active channel every month"
  - "Label a channel emerging, working or saturating using explicit rules instead of last month's result"
  - "Set a capped exploration budget for testing new formats and platforms while they are uncrowded"
builds_on:
  - "Andrew Chen — The Law of Shitty Clickthroughs: every marketing channel's performance declines over time"
tags: ["channel-decay", "channel-health", "saturation", "exploration-budget", "growth-metrics"]
updated: "2026-12"
---

## The Core Idea

Channel decline is slow, and slow is what makes it dangerous. Total sales can keep rising for months while the rate at which people respond is already falling, because you are covering the drop with more spend or more posts. By the time revenue shows it, you have lost the months you needed to prepare a replacement. Watch the rates, not the totals, and you see it early.

## The Baseline

Andrew Chen named this pattern the Law of Shitty Clickthroughs: given enough time, every marketing tactic ends up with poor response rates. He pointed to how far banner ad clickthroughs had fallen since the format was new, argued that email and other formats follow the same path, and gave three reasons that apply to any channel:

- **Novelty fades.** People respond to what is new and learn to ignore it once it is familiar.
- **Being first does not last.** A tactic that works gets copied, and the audience is soon surrounded by lookalikes.
- **Scale dilutes.** The first people you reach are the keenest. Growing further means reaching people who care less.

His conclusion is that the lasting advantage goes to those who find the next untapped channel or format early, since optimising an ageing one only slows the fall.

## The Upgrade

The law tells you decline is coming. It gives no way to know where each of your channels stands today, and "decline" is easy to confuse with one bad month. A monthly health tracker fixes both.

### The tracker

One row per channel, updated on the same day each month.

```text
Channel | Response rate | 3-mo avg | Prior 3-mo avg | Change % |
        | Marginal cost per customer | 3-mo avg | Prior 3-mo avg | Change % |
        | Stage | Action this month
```

- **Response rate** is the one rate that best shows whether the audience still reacts: clickthrough for ads, click rate for email, reply rate for outbound, profile visits per view for video.
- **Marginal cost per customer** is the cost of the most recent customers, counting your hours at a fixed rate.
- **Compare three-month averages**, never single months. Where you have last year's data, also check the same months a year ago so a seasonal dip is not mistaken for decay.

### Stage rules

These thresholds are sensible defaults. Tighten or loosen them once you know how noisy your numbers are.

| Stage | Rule | Action |
| --- | --- | --- |
| **Emerging** | Under three months of data, or too little volume to trust the rates | Keep spend small. Learn what format works. Do not scale until a result repeats. |
| **Working** | Response and marginal cost both within 10 percent of the prior three-month average, or better | Add budget in steps. Refresh creative on a schedule. Write down the playbook. |
| **Saturating** | Response down more than 20 percent, or marginal cost up more than 20 percent, against the prior three-month average | Freeze budget. Make one real refresh: new format, new segment or new offer. If two more months bring no recovery, cut to a maintenance level and move the difference. |

A channel between 10 and 20 percent is **on watch**: no change in budget, but it goes first on next month's review.

The key discipline is acting on the stage. A saturating channel can have a great month, and a working one a poor month. The label, built on six months of data, outranks either.

### The exploration budget

Chen's advice to get in early is right and also risky, because most new formats and platforms lead nowhere. So cap the bet:

- **Size:** a fixed share of marketing time and money, with 10 percent as a reasonable starting cap.
- **One bet at a time**, for at most four weeks.
- **A pass line written beforehand**, as in the lesson The Bullseye Framework: Test Your Way to One Core Channel.
- **Funded first from saturating channels**, never from working ones.

A bet that passes enters the tracker as an emerging channel. One that fails costs you a small, known amount.

## How to Apply It

1. **List your active channels** and choose one response rate for each.
2. **Pull six months of that rate and of cost per customer.** Estimates are fine for the first pass.
3. **Calculate both three-month averages and the percentage change.**
4. **Label each channel** using the stage rules.
5. **Write one action per channel** from the table. Nothing else changes this month.
6. **Set the exploration cap** in hours and money, and name the single bet it will fund.
7. **Book a recurring 30-minute monthly review** on a fixed date.

## Worked Example

*Hypothetical business; numbers are illustrative.* Slowtide Sketch Club runs an online drawing membership at $22 a month. The founder spends about 30 hours and $1,200 a month on marketing. Her first tracker, built in December from June to November data:

| Channel | Response rate: prior 3 mo to latest 3 mo | Marginal cost per trial | Stage |
| --- | --- | --- | --- |
| Paid social ads | Clickthrough 1.8% to 1.3% (down 28%) | $14 to $21 (up 50%) | Saturating |
| Weekly email | Click rate 4.2% to 4.3% | Flat | Working |
| Short-form video | Profile visits per 1,000 views 31 to 27 (down 13%) | Flat | On watch |
| Podcast guest spots | Three appearances, 40 trials in total | Too few to say | Emerging |

Membership grew in every one of those months, which is why she had not noticed the ads sliding: she had raised the budget twice.

**Actions.** Ads: no further increases, and the budget drops from $920 to $800 as $120 moves to exploration. The single refresh replaces polished studio clips with members' own sketchbook videos. Review in February. Email: add a second weekly send to half the list as a stepped increase. Video: no change, first on January's agenda. Podcasts: book two more before judging.

**Exploration.** Three hours and $120 a month, taken from the ad budget. First bet: a live drawing session co-hosted with a calligraphy teacher inside that teacher's paid community, passing if it yields at least 10 trials within four weeks.

## Common Mistakes

- **Watching totals.** Customers and revenue hide decay while spend rises. Track the rate and the marginal cost.
- **Reacting to one month.** A single dip is noise. Use three-month averages and wait for the rule to trigger.
- **Refreshing forever.** Each new creative buys a shorter recovery. One real refresh, two months, then cut to maintenance.
- **Funding exploration from what works.** Taking budget from a healthy channel swaps a known return for a guess. Draw from saturating channels.
- **Chasing every new platform.** Without a cap and a pass line, exploration becomes distraction. One bet, four weeks.

## Action Step

Open a blank spreadsheet with the tracker columns. Enter your highest-spend channel and fill in its response rate for each of the last six months, even if some figures are estimates. Calculate the two three-month averages and the change, and write the stage label next to it.

## Quiz

### Q1. Your search ads brought in a record number of customers last month. On the tracker, the three-month average clickthrough is down 24 percent and marginal cost is up 30 percent. What do you do?
- [ ] Raise the budget, because last month was the best yet
- [ ] Wait for a bad month before changing anything
- [x] Freeze the budget and make one real refresh, since the channel is saturating
- [ ] Move the whole budget to a new platform at once

**Why:** Both trends cross the saturating thresholds, and the stage label outranks one strong month, which was probably bought with extra spend.

### Q2. A new community platform produced eight customers from your first two weeks of posting, at almost no cost. How should the tracker treat it?
- [ ] As working, so add budget in steps
- [x] As emerging, so keep spend small and see whether the result repeats
- [ ] As saturating, because novelty will fade
- [ ] Leave it off the tracker until it reaches the size of your main channel

**Why:** With under three months of data and little volume, the rates cannot be trusted yet; the emerging stage calls for cheap learning before scaling.

### Q3. Where should the money for your exploration budget come from first?
- [ ] From your best-performing channel, since it can spare it
- [ ] From an equal cut across every channel
- [ ] From new borrowing, so no channel is reduced
- [x] From the frozen or reduced spend on saturating channels

**Why:** Saturating channels return less for each extra dollar, so redirecting their spend costs the least while leaving working channels intact.
