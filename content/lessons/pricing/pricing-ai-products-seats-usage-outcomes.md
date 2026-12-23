---
id: "pricing/pricing-ai-products-seats-usage-outcomes"
title: "Pricing AI Products and Services: Seats, Usage, Credits or Outcomes?"
track: "pricing"
module: 8
order: 4
level: "advanced"
summary: "Answer three questions to choose between seat, usage, credit, outcome and hybrid pricing for an AI offer, then set an allowance and overage price that protect your margin."
objectives:
  - "Choose a pricing model for an AI-powered offer using three questions about cost, measurability and predictability"
  - "Calculate an included allowance and an overage price from a target gross margin and a cost per unit"
  - "Design a credit system that buyers can estimate in advance and that does not expire unfairly"
builds_on:
  - "Established practice in software pricing, discussed publicly by Madhavan Ramanujam and Kyle Poyar among others: the shift from per-seat fees toward usage, credits and outcomes as AI does more of the work"
tags: ["ai-pricing", "usage-based-pricing", "credits", "outcome-pricing", "gross-margin"]
updated: "2026-12"
---

## The Core Idea

AI breaks the two assumptions that made per-seat pricing comfortable: that serving one more request costs you almost nothing, and that value grows with the number of people logging in. When software does the work itself, a customer may need fewer seats while costing you more to serve. The model you charge on has to follow both where the value lands and where your costs arise, or your best customers become your least profitable.

## The Baseline

Traditional software was sold per user per month. It suited both sides: the buyer could predict the bill, and the seller's cost barely changed with use.

People who study software pricing, including Madhavan Ramanujam and Kyle Poyar, have described how AI is pulling the industry away from that default. The alternatives in circulation are **usage pricing** (pay per unit consumed), **credits** (prepaid units drawn down by different actions), **outcome pricing** (pay only when a defined result is delivered), and **hybrids** that combine a fixed fee with one of these. The general direction they describe is toward charging closer to the work done or the result achieved.

That tells you which way the wind blows. It does not tell a particular business which model to choose, or how to stop variable costs from eating the margin.

## The Upgrade

### Three questions, one model

1. **Does your cost to serve rise meaningfully with use?** Model calls, compute and human review all count.
2. **Can the result be measured and credited to you?** Both sides must be able to see the same number and agree your product caused it.
3. **How much bill predictability does the buyer need?** A consumer or a budget-holder with a fixed annual line needs a lot; a team that already buys cloud services by consumption needs less.

| Cost varies with use? | Result measurable and yours? | Predictability need | Model |
| --- | --- | --- | --- |
| No | Either | Any | Seat or flat fee |
| Yes | No | Low | Usage, billed on a unit the buyer already counts |
| Yes | No | High | Hybrid: fixed fee with an included allowance, or prepaid credits |
| Yes | Yes | Low | Outcome, with a clear written definition of the result |
| Yes | Yes | High | Hybrid: platform fee plus an included number of outcomes, then per outcome |

Two notes. Outcome pricing shifts risk to you, so it needs a definition tight enough that nobody argues about an invoice. And when in doubt, the hybrid is the safe default: the fixed part gives the buyer a predictable floor and you a covered cost base.

### Margin guardrails

Work from your own cost data, not a supplier's price page, since model prices change.

```text
Cost per unit        = model + compute + review cost for one unit,
                       measured on heavy accounts, not the average
Model-cost budget    = plan price x (1 - target gross margin - other variable cost share)
Included allowance   = model-cost budget / cost per unit
Minimum overage price = cost per unit / (1 - target gross margin - other variable cost share)
```

Then add three protections:

- **A fair-use line, stated before purchase.** "Unlimited" is a promise you cannot keep when each request has a cost.
- **A margin alert per account.** Flag any customer whose monthly cost to serve passes a set share of what they pay, and talk to them before the renewal, not after.
- **A repricing clause in plain words:** how much notice you give if your own costs change materially.

### Credits without the usual failures

Credits fail in two predictable ways.

**Units nobody can estimate.** If a buyer cannot tell whether 10,000 credits lasts a week or a year, they either refuse to buy or feel tricked later. Fix: tie one credit to one thing the buyer already counts (a document, a call minute, a resolved ticket), publish a short table of what common tasks cost, and offer an estimator based on their current volume.

**Balances that vanish.** Credits expiring at month end with no warning feel like a penalty for under-using. Fix: roll unused credits over for at least one further period, send a warning as the balance or expiry approaches, never trigger overage charges silently, and print all of this beside the price.

## How to Apply It

1. **Measure cost per unit** for your heaviest tenth of accounts over the past month.
2. **Answer the three questions** in writing and read the model off the table.
3. **Pick the unit** in the buyer's vocabulary, not yours. Buyers do not think in tokens.
4. **If outcome-based, write the definition** of a delivered result and how disputes are handled.
5. **Run the guardrail formulas** to set allowance and overage.
6. **Write the fair-use line, rollover rule and warnings** and put them on the pricing page.
7. **Set the per-account margin alert** and review flagged accounts monthly.
8. **Check the bill from the buyer's side:** could they predict next month's invoice within a reasonable range? If not, add a cap or a larger allowance.

## Worked Example

*Hypothetical business; numbers are illustrative.* Replywise sells an AI agent that answers customer-support messages for online retailers. It charges $60 per human agent seat. The trouble: its best customers let the AI handle most messages, cut their seat count, and cost Replywise more in model usage every month.

The three questions: cost clearly varies with use. The result is measurable, because the help desk records whether a conversation closed without a human. Buyers are small retailers with tight budgets, so predictability matters. The table points to a hybrid with included outcomes.

The definition: a resolved conversation is one closed with no human handoff and not reopened within 72 hours.

The guardrails: on heavy accounts a resolved conversation costs $0.16 in model and compute. The target gross margin is 70 percent and other variable costs take 10 percent, leaving 20 percent for model costs.

- Plan price $400 a month: model-cost budget $80
- Included allowance: $80 / $0.16 = 500 resolved conversations
- Minimum overage: $0.16 / 0.20 = $0.80 per extra resolution

Replywise publishes: $400 a month including 500 resolutions, $0.80 each after that, a warning at 80 percent of the allowance, an optional monthly cap, and unused resolutions rolling over one month. A retailer resolving 450 conversations a month can see its bill before signing, and one resolving 900 pays $720 at the same margin.

## Common Mistakes

- **Keeping per-seat pricing while your product removes seats.** Move at least part of the price to the work done.
- **Setting allowances from average usage.** Heavy users set your cost. Calculate on them.
- **Charging in technical units.** Translate into documents, minutes, tickets or results.
- **Outcome pricing with a loose definition.** Write what counts, the time window and what happens in a dispute, before the first invoice.
- **Advertising unlimited use.** State a fair-use line you can afford and defend.

## Action Step

Answer the three questions for your AI-powered offer and read off the model. Then fill in the four guardrail formulas with your current price, target margin and best estimate of cost per unit on a heavy account, and write the single sentence that would appear on your pricing page describing what is included and what happens beyond it.

## Quiz

### Q1. An AI tool drafts social posts. Costs rise with each draft, nobody can attribute sales to a specific post, and the buyers are freelancers on fixed budgets. Which model fits?
- [ ] Pure outcome pricing per sale generated
- [x] A fixed fee with an included allowance of drafts, or prepaid credits tied to drafts
- [ ] Per-seat pricing with unlimited drafts
- [ ] Pure usage pricing billed per token

**Why:** Variable cost rules out unlimited seats, unattributable results rule out outcomes, and high predictability need points to an allowance or credits in a unit the buyer counts.

### Q2. A plan costs $200 a month. Target gross margin is 60 percent, other variable costs are 15 percent, and a unit costs $0.10 on heavy accounts. What allowance holds the margin?
- [x] 500 units
- [ ] 2,000 units
- [ ] 1,200 units
- [ ] 800 units

**Why:** The model-cost budget is 25 percent of $200, or $50, and $50 divided by $0.10 is 500 units.

### Q3. Customers complain that credits disappear at month end. Which fix addresses the fairness problem without giving up cost control?
- [ ] Rename credits as tokens so the expiry seems technical
- [ ] Remove the balance display so customers stop watching it
- [x] Roll unused credits over for at least one period and warn before balances expire
- [ ] Keep the expiry and add a larger sign-up bonus

**Why:** Rollover and advance warnings remove the sense of being penalised while the allowance still bounds your cost; hiding or relabelling the balance is deceptive.
