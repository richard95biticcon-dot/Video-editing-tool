---
id: "funnels/revenue-per-visitor-equal-lift"
title: "Revenue per Visitor and the Equal-Lift Rule: Where a Fix Pays Most"
track: "funnels"
module: 7
order: 2
level: "advanced"
summary: "Break revenue per visitor into its component rates, then rank each funnel step by headroom and cost of the fix so you stop arguing about which step has the most leverage."
objectives:
  - "Decompose revenue per visitor into the rates and order value that produce it"
  - "Explain why an equal relative lift at any step produces an equal lift in revenue per visitor"
  - "Rank funnel steps with a headroom-per-cost worksheet and spot when a capacity limit overrides it"
builds_on:
  - "Established direct-response practice: judging a funnel by earnings per click or revenue per visitor against the cost of a click"
tags: ["revenue-per-visitor", "funnel-math", "prioritization", "headroom", "unit-economics"]
updated: "2026-12"
---

## The Core Idea

No step in a funnel is the high-leverage step by nature. Funnel steps multiply, so a 10% relative improvement at the top, middle or bottom raises revenue per visitor by the same 10%. What actually differs between steps is how much improvement is realistically available and what it costs to get. Choose on those two things and most "which step matters most" debates end.

## The Baseline

Direct-response marketers have long judged a funnel by one number: how much money an average visitor produces, usually called **revenue per visitor** (RPV) or **earnings per click** (EPC). You divide revenue by the visitors or clicks that produced it and compare the result with what a click costs.

The logic is sound. A funnel that earns more per visitor than a visitor costs, after product and delivery costs, can buy traffic profitably. One that earns less cannot, whatever its conversion rate looks like. RPV also stops you celebrating a higher conversion rate that came from a lower price.

What the single number does not tell you is where to work.

## The Upgrade

### Step 1: open RPV into its parts

RPV is a chain of multiplications:

```
RPV = rate 1 x rate 2 x rate 3 x ... x average order value
```

Each rate is the share of people who pass from one step to the next. Average order value (AOV) is the last link.

### Step 2: the equal-lift rule

Because the links multiply, raising any one of them by a given percentage raises the whole product by that percentage. Lift a 60% step to 66%, or a 2% step to 2.2%, or a $50 AOV to $55, and RPV rises 10% each time.

This removes two popular beliefs. "Fix the bottom because those people are closest to buying" and "fix the top because it feeds everything else" are both claiming a leverage that the arithmetic does not contain. The honest version: think in **relative** lift, never percentage points, and accept that the steps are equal until proven otherwise.

### Step 3: rank on headroom and cost

Two things do differ.

**Headroom** is how far a step sits below a level it has demonstrably reached. Use a reference you can defend: the step's own best sustained period, or what it does for your best sizeable segment.

```
Headroom % = (reference rate - current rate) / current rate
```

**Cost of the fix** is the working days, cash or risk needed to attempt it.

### The worksheet

| Step | Current | Reference (and where it comes from) | Headroom % | Fix | Cost in days | Headroom per day |
| --- | --- | --- | --- | --- | --- | --- |

Work the highest **headroom per day** first. Two honesty checks before you trust a row:

- If the reference comes from a period with a different traffic mix, it overstates headroom. Confirm it using the lesson Split the Funnel by Source and Segment Before You Trust an Average.
- Headroom is what is available, not what you will capture. Treat it as an upper bound.

### The exception: capacity

The rule assumes more people at one step can flow through the next. If a later step is capped — a sales team with full calendars, stock that sells out, a service with a waiting list — lifting an earlier rate adds nothing to revenue. In that case, only lifts at or after the capped step count, plus anything that improves the *quality* of who reaches it.

## How to Apply It

1. **Pick one funnel and one period** of at least four weeks. Record visitors, the count at each step, orders and revenue.
2. **Compute each step rate and AOV.** Multiply them and confirm the product matches revenue ÷ visitors. If it does not, a step is missing or miscounted.
3. **Compare RPV with cost per visitor** and your margin, so you know whether the funnel pays for traffic today.
4. **Find a reference for every step** and write down its source.
5. **List one specific fix per step** and estimate its cost in working days.
6. **Calculate headroom per day and rank.** Check for a capacity cap that would cancel the top-ranked row.
7. **Run the top fix alone**, then recompute the whole chain before choosing the next one.

## Worked Example

*Hypothetical business; numbers are illustrative.* Stride Lab sells work-boot insoles online. Over six weeks:

| Step | Current |
| --- | --- |
| Visitors who view a product page | 60% |
| Product viewers who add to cart | 10% |
| Carts that complete checkout | 50% |
| Average order value | $80 |

RPV = 0.60 × 0.10 × 0.50 × $80 = **$2.40**. Paid clicks cost about $1.50 and product margin is 55%, so each paid visitor returns roughly $1.32 of margin against $1.50 of cost. The funnel loses money on paid traffic.

The team wants to redesign the product page because 10% "is the smallest number". The worksheet says otherwise:

| Step | Current | Reference | Headroom | Fix | Days | Per day |
| --- | --- | --- | --- | --- | --- | --- |
| Product view | 60% | 64%, own best quarter | 7% | Rework category navigation | 3 | 2.2 |
| Add to cart | 10% | 13%, returning visitors | 30% | New sizing guide and photography | 10 | 3.0 |
| Checkout | 50% | 62%, before shipping fee moved to the last screen | 24% | Show shipping cost on the cart page | 2 | 12.0 |
| AOV | $80 | $88, last spring with a two-pair bundle | 10% | Restore the bundle | 4 | 2.5 |

Checkout wins by a wide margin, and its reference is its own past, so it is the most trustworthy row. If the fix recovers the full 24%, RPV becomes about $2.98 and margin per visitor about $1.64, above the click cost. The add-to-cart reference comes from returning visitors, who differ from new ones, so its 30% is flagged as optimistic. No capacity cap applies: stock and packing can absorb the extra orders.

## Common Mistakes

- **Comparing percentage points across steps.** Two points on a 10% step is a 20% lift; two points on a 60% step is about 3%. Convert everything to relative lift.
- **Working on the smallest rate because it is small.** Steps convert at naturally different levels. Size says nothing about headroom.
- **Using an industry figure as the reference.** You cannot verify it applies to your offer or traffic. Use your own best period or segment.
- **Judging RPV against click cost without margin.** Revenue is not what pays for the click. Margin is.
- **Stacking several fixes at once.** You will not know which one moved the chain. Do one, then recompute.

## Action Step

Write your funnel as a chain of three or four rates and an AOV for the last full month. Multiply them to get RPV. Beside each link, write its best past value and compute the headroom percentage. Circle the link with the most headroom that you could attempt in under three days.

## Quiz

### Q1. Your funnel is 40% landing page to cart, 25% cart to purchase, $120 AOV. A colleague says improving the purchase step "matters more because it is closer to the money". Which reply is accurate?
- [ ] They are right; later steps always carry more leverage
- [x] A 10% relative lift at either step raises revenue per visitor by the same 10%
- [ ] The landing page matters more, because it has the larger percentage and feeds every later step
- [ ] Only AOV changes revenue per visitor

**Why:** The steps multiply, so equal relative lifts produce equal results. Position in the funnel adds no leverage of its own; headroom and cost should decide.

### Q2. Step A has 40% headroom and needs 20 days of work. Step B has 15% headroom and needs 3 days. There is no capacity limit. Which do you do first?
- [ ] Step A, because it has well over twice the headroom of Step B
- [ ] Both at once, to save time
- [ ] Neither until you find an industry benchmark
- [x] Step B, because it offers more headroom per day of effort

**Why:** Step B yields 5 points of headroom per day against 2 for Step A, and running one fix at a time keeps the result readable.

### Q3. Your sales team's calendars are fully booked three weeks out. The worksheet ranks "raise opt-in rate" first. What should you do?
- [x] Set that row aside, because extra leads cannot pass the capped step, and look at lifts at or after the calls
- [ ] Proceed, since the equal-lift rule says every step is equal
- [ ] Raise ad spend so the opt-in lift pays back sooner
- [ ] Remove the booking step from the worksheet

**Why:** The equal-lift rule only holds when the next step can absorb more volume. With a capacity cap, upstream lifts create a queue rather than revenue.
