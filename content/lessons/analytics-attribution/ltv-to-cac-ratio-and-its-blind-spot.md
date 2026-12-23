---
id: "analytics-attribution/ltv-to-cac-ratio-and-its-blind-spot"
title: "LTV to CAC: Why a 3:1 Ratio Can Still Run You Out of Cash"
track: "analytics-attribution"
module: 1
order: 4
level: "beginner"
summary: "Read your LTV to CAC ratio next to payback months and use a four-quadrant table to decide whether to scale, fix cash timing, fix retention or stop."
objectives:
  - "Explain what an LTV to CAC ratio measures and the two things it leaves out"
  - "Place a channel or segment in a four-quadrant table using its ratio and its payback months"
  - "Recognize when a very high ratio signals under-investment instead of strength"
builds_on:
  - "David Skok — SaaS Metrics 2.0: lifetime value at least three times CAC, with CAC recovered in about twelve months"
  - "Alex Hormozi — $100M Leads: lifetime gross profit to CAC above 3:1"
tags: ["ltv-cac", "payback", "unit-economics", "cash-flow", "decision-rules"]
updated: "2026-12"
---

## The Core Idea

A ratio tells you how much comes back for each dollar spent on acquisition. It does not tell you when. A business can earn three dollars for every one it spends and still go broke, because the one dollar leaves today and the three arrive over four years. Read the ratio with a clock beside it.

## The Baseline

Two widely used benchmarks point at the same number.

David Skok, in his *SaaS Metrics 2.0* writing for subscription software companies, sets two guidelines: the lifetime value of a customer should be at least about three times the cost of acquiring them, and that cost should be recovered within roughly twelve months. Alex Hormozi, in *$100M Leads*, gives a similar target for any business: lifetime gross profit should be more than three times CAC.

The reasoning behind 3:1 is that acquisition is not your only cost. The gross profit a customer produces also has to cover overhead, salaries, product development and profit. At 1:1 you have bought customers at cost and paid for nothing else.

Notice that Skok gave two guidelines. In everyday use the second one is usually dropped, and "we are at 3:1" becomes the whole analysis.

## The Upgrade

A ratio alone has two blind spots.

**It ignores time.** A 3:1 ratio that takes five months to pay back and a 3:1 ratio that takes eighteen are different businesses. The second one needs a pile of cash to fund every month of growth.

**It ignores volume.** Ratios are averages, and a spectacular one is often a small one. If a channel returns 9:1, you are almost certainly leaving profitable customers unbought, because you could pay more per customer and still clear 3:1.

### Pair the ratio with payback months

```text
Ratio          = lifetime gross profit per customer / fully loaded CAC
Payback months = fully loaded CAC / gross profit per customer per month
```

Use gross profit, not revenue, in both. Fully loaded CAC includes team time, commissions and acquisition discounts, not only ad spend. Then set a **payback ceiling**: the longest you can wait to get your acquisition money back. Twelve months is the common default for subscription businesses; set yours lower if cash is tight. (The next lesson, "Payback Period: Measure How Fast Each Customer Repays Their Acquisition Cost", shows how to derive the ceiling from your reserves.)

### The four-quadrant decision table

| | **Payback within ceiling** | **Payback beyond ceiling** |
| --- | --- | --- |
| **Ratio 3:1 or better** | **Scale.** Raise spend in steps and recheck both numbers after each step. | **Fix cash timing.** The customers are worth it but pay too slowly. Pull money forward: annual prepay, a setup fee, a paid first project. |
| **Ratio below 3:1** | **Fix retention.** You get your money back quickly, then customers leave or stop buying. Work on churn (customers cancelling) and repeat purchase before buying more of them. | **Stop.** Slow and thin. Pause the spend and rework the offer or the audience before trying again. |

### The under-investment check

If the ratio is far above 3:1 and payback is short, do not celebrate yet. Ask what happens at the margin: raise spend by a fixed step, say 20%, and measure the CAC of the **additional** customers. Keep stepping until those extra customers land near 3:1 or payback reaches your ceiling. A business holding a 9:1 ratio has usually chosen efficiency over growth without deciding to.

Run the table per channel or segment. A blended ratio, averaged across every channel, can sit in "scale" while one segment inside it belongs in "stop".

## How to Apply It

1. **Calculate lifetime gross profit** per customer for each channel or segment, using customers old enough to show real retention.
2. **Calculate fully loaded CAC** for the same groups.
3. **Compute both numbers**: the ratio and payback months.
4. **Write down your payback ceiling** before looking at the results.
5. **Place each group in a quadrant** and note the action from the table.
6. **Run the under-investment check** on anything above roughly 5:1 with short payback.
7. **Recalculate quarterly.** CAC drifts up as you scale, and groups change quadrant.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tallgrass Payroll sells payroll software to independent restaurants at $150 a month. Variable costs leave a 70% gross margin, so each customer produces $105 of gross profit a month. The founders have set a payback ceiling of 12 months. Their blended ratio is "over 3:1" and they are preparing to double spend.

Split by source, the picture is less tidy:

| Source | Avg. months retained | Lifetime gross profit | CAC | Ratio | Payback | Quadrant |
| --- | --- | --- | --- | --- | --- | --- |
| Paid search, sit-down restaurants | 48 | $5,040 | $1,600 | 3.2:1 | 15.2 months | Fix cash timing |
| Accountant referrals | 48 | $5,040 | $560 | 9:1 | 5.3 months | Scale, and check for under-investment |
| Paid social, food trucks | 10 | $1,050 | $900 | 1.2:1 | 8.6 months | Fix retention |

**Paid search** passes the 3:1 test and would still drain the bank. Adding 20 customers a month costs $32,000 a month, and each month's group returns only $2,100 a month. After six months Tallgrass would have spent $192,000 and collected $44,100 back. The fix is timing: offer an annual plan paid upfront at a modest discount, and charge a setup fee for migrating payroll history.

**Accountant referrals** at 9:1 are the under-investment case. Tallgrass could triple the referral fee to $1,680 per customer and still hold 3:1 with a 16-month payback, so the realistic move is somewhere between: raise the fee in steps and add a partner manager while payback stays under 12 months.

**Food trucks** repay within the ceiling and then cancel when the season ends. More ad spend would buy more of the same. The work is on retention, or on a seasonal pause option, before any scaling.

## Common Mistakes

- **Using revenue in the ratio.** Lifetime revenue over CAC flatters every business. Use gross profit after all variable costs.
- **Using media-only CAC.** The ratio is a viability measure, so the CAC must be fully loaded.
- **Treating 3:1 as a law.** It is a rule of thumb. A business with heavy overhead needs more; one with almost none can live on less.
- **Reporting one blended ratio.** Calculate it per channel and segment, or good sources will hide bad ones.
- **Assuming a long lifetime you have not seen.** If your oldest customers are 14 months old, a 48-month lifetime is a guess. Say so, and lean on payback, which you can observe.

## Action Step

For your two largest acquisition channels, write down four numbers each: lifetime gross profit per customer, fully loaded CAC, the ratio, and payback months. Write your payback ceiling at the top of the page, place each channel in a quadrant, and copy out the action the table gives you.

## Quiz

### Q1. A channel shows a 4:1 ratio and a 22-month payback. Your ceiling is 12 months. What does the table tell you to do?
- [ ] Scale it, because 4:1 beats the benchmark
- [ ] Stop it, because payback is too long
- [ ] Work on retention so customers stay longer and the ratio climbs further
- [x] Keep it, and pull cash forward with prepay or a setup fee

**Why:** A strong ratio with slow payback is a cash-timing problem. The customers are valuable; the money simply arrives too late to fund growth.

### Q2. Your only paid channel returns 11:1 with a two-month payback, and you have kept its budget flat for a year. What is the most likely reading?
- [x] You are under-investing; raise spend in steps and track the added customers' CAC
- [ ] The channel is perfectly optimized, so the budget should be left exactly where it is
- [ ] The ratio proves the tracking is broken
- [ ] You should cut the budget to push the ratio even higher

**Why:** A very high ratio means you could pay more per customer and remain profitable. Stepping spend up until marginal customers approach your thresholds captures growth you are currently declining.

### Q3. A segment has a 1.5:1 ratio and pays back in three months. Which action fits?
- [ ] Scale spend, because payback is fast
- [x] Fix retention or repeat purchase before buying more customers like these
- [ ] Add a setup fee to pull cash forward
- [ ] Ignore the ratio, since payback is what matters

**Why:** Cash returns quickly, but customers produce little after that. More spend multiplies a thin result; the lever is how long they stay and how much more they buy.
