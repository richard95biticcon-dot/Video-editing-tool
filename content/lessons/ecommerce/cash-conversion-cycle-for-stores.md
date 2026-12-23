---
id: "ecommerce/cash-conversion-cycle-for-stores"
title: "The Cash Conversion Cycle: Grow the Store Without Running Out of Money"
track: "ecommerce"
module: 8
order: 3
level: "advanced"
summary: "Measure how many days your cash is locked in stock, build a 13-week cash forecast, and work out how fast the store can grow before it outruns its bank balance."
objectives:
  - "Calculate a store's cash conversion cycle, including deposits paid before stock arrives"
  - "Build a 13-week cash forecast that links purchase orders, ad spend, payouts and tax"
  - "Estimate the monthly growth rate the store can fund from its own profit and choose the lever that raises it"
builds_on:
  - "Established finance practice: the cash conversion cycle (days inventory held plus days to collect minus days to pay suppliers)"
  - "Established finance practice: the rolling 13-week cash flow forecast"
tags: ["cash-flow", "cash-conversion-cycle", "inventory", "supplier-terms", "forecasting"]
updated: "2026-12"
---

## The Core Idea

A profitable store can still run out of money, because profit is counted when you sell and cash leaves when you buy stock. The faster you grow, the more stock you must pay for ahead of the sales that will repay it. Knowing how many days your cash is tied up tells you how fast you can safely grow, and which change would let you grow faster.

## The Baseline

The **cash conversion cycle** (CCC) is a standard finance measure of the time between paying for goods and being paid for them.

```text
CCC = Days inventory is held + Days to collect from customers - Days taken to pay suppliers
```

- **Days inventory held:** average stock value divided by cost of goods sold per day.
- **Days to collect:** for an online store, the delay before the payment processor or marketplace pays out.
- **Days to pay suppliers:** how long after receiving goods you pay for them.

A lower number means cash returns sooner. Large retailers with fast-moving stock and long supplier credit can run a cycle near zero or below it.

## The Upgrade

The textbook version assumes suppliers give you credit. Many small stores pay a deposit when they place an order and the balance before goods ship, so the third term is **negative**: you pay before you receive. A store holding stock for 95 days that pays 30 days before arrival has cash out for about four months. Three additions make the measure useful.

### 1. The 13-week cash forecast

One row per line, one column per week, updated every Monday:

```text
Opening cash
+ Store payouts (sales shifted by payout delay, net of fees and refunds)
+ Marketplace payouts (on their own schedule)
- Purchase orders: deposits and balances, in the week each is due
- Freight, duty and warehouse fees
- Ad spend, in the week the card or invoice is paid
- Payroll, software, rent
- Sales tax or VAT remittance, loan repayments
= Closing cash
Minimum cash line (the balance you refuse to go below)
```

Any week where closing cash dips under the minimum line is a decision you can make now instead of an emergency later.

### 2. The growth-speed limit

Extra sales need extra stock, paid for a full cycle ahead. A simplified estimate of the growth you can fund from your own profit:

```text
Max monthly growth rate = Net profit margin / (Cost of goods as % of revenue x CCC in months)
```

Use net margin after ad spend and overheads, and CCC divided by 30. This is a rough guide that assumes steady margins, not a guarantee; the forecast is the real check. Growing faster than the limit is possible, but only with outside money or a shorter cycle.

### 3. The lever ranking

Pull these in order, cheapest and safest first:

| Lever | Effect | Trade-off |
| --- | --- | --- |
| Supplier terms (smaller deposit, balance after delivery) | Raises days to pay | Needs a payment track record; ask after several on-time orders |
| Smaller, more frequent orders | Cuts days inventory held | Higher unit and freight cost, more stock-out risk |
| Pre-orders with an honest ship date | Customer cash arrives before supplier cash leaves | Only if the date is stated clearly, updated if it slips, and refunds are easy |
| Faster payouts | Cuts days to collect | Small gain; some providers charge for it |

Borrowing sits below all four. It buys time but does not shorten the cycle.

## How to Apply It

1. **Compute the three terms** from the last 90 days: average stock at cost, daily cost of goods, payout delay, and the average gap between paying suppliers and receiving goods (negative if you pay first).
2. **Add them into your CCC** and convert to months.
3. **Calculate the growth-speed limit** and compare it with the growth your marketing plan assumes.
4. **Build the 13-week forecast** with every known purchase order and tax date entered first.
5. **Mark weeks below the minimum line** and pick the highest-ranked lever that fixes them.
6. **Re-run the limit** with the new cycle before you raise ad spend.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernhouse Baskets sells handwoven storage baskets online and does $60,000 a month. Cost of goods is 42% of revenue and net margin is 9%. The owner plans to grow 12% a month through spring.

- Days inventory held: 95
- Days to collect: 3
- Days to pay suppliers: minus 30 (full payment a month before the container arrives)

CCC = 95 + 3 + 30 = 128 days, or 4.27 months.

Growth-speed limit = 0.09 / (0.42 x 4.27) = about 5% a month. The plan asks for more than double that. The 13-week forecast confirms it: closing cash falls below the $15,000 minimum line in week 9, when a deposit and a VAT payment land together.

The owner works down the ranking. After two years of on-time payments, the workshop agrees to 30% on order, still a month before arrival, and 70% thirty days after delivery. That moves the weighted days to pay from minus 30 to plus 12 (0.3 x -30 + 0.7 x 30). Ordering every six weeks instead of every ten cuts days held to 70, at a slightly higher unit cost that trims net margin to 8%.

New CCC = 70 + 3 - 12 = 61 days, about 2 months. New limit = 0.08 / (0.42 x 2.03) = about 9.4% a month. The spring plan is reset to 9% growth, and week 9 stays above the line.

## Common Mistakes

- **Reading the profit report as a cash report.** Stock you bought and have not sold is not in your costs yet. Keep the 13-week forecast alongside it.
- **Leaving tax out of the forecast.** Sales tax or VAT you collected is not your money. Enter remittance dates first.
- **Scaling ads the week a big order lands.** Both drain cash together. Check the forecast before raising budgets.
- **Chasing the lowest unit price with a huge order.** The saving can cost more in locked-up cash than it returns. Price the extra weeks of cover.
- **Taking pre-orders with a vague date.** That damages trust and may breach consumer rules, which differ by country. State the date and honor refunds.

## Action Step

Write down three numbers: your average stock at cost divided by your daily cost of goods, your payout delay in days, and the days between paying your main supplier and receiving the goods. Add them into a CCC, divide by 30, and calculate your growth-speed limit. Put it next to the growth rate in your current plan.

## Quiz

### Q1. A store has a 6% net margin, cost of goods at 50% of revenue and a 120-day cycle. Its plan assumes 10% monthly growth funded from profit. What does the estimate say?
- [x] The limit is about 3% a month, so the plan needs a shorter cycle or outside funding
- [ ] The limit is about 12% a month, so the plan is safe
- [ ] Growth is unlimited because the store is profitable
- [ ] The limit cannot be estimated without the ad budget

**Why:** 0.06 / (0.50 x 4) = 3%. Profit alone cannot fund stock for 10% monthly growth at that cycle length.

### Q2. Your supplier requires full payment 20 days before goods arrive, stock is held 60 days, and payouts take 2 days. What is the cycle?
- [ ] 42 days
- [ ] 38 days
- [x] 82 days
- [ ] 62 days

**Why:** Paying before delivery makes days to pay negative, so it is added: 60 + 2 + 20 = 82.

### Q3. Your forecast shows cash dropping below your minimum line in week 7. You have paid your supplier on time for three years. What should you try first?
- [ ] Take a short-term loan to cover the week
- [ ] Pause all advertising until week 8
- [ ] Launch a pre-order with the ship date left open
- [x] Ask the supplier to move part of the balance until after delivery

**Why:** Better supplier terms shorten the cycle itself at little cost and rank first; a loan only delays the problem, and an open-ended pre-order is not honest.
