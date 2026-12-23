---
id: "paid-search/value-based-bidding-customer-worth"
title: "Bid to Value: Teach the Algorithm Which Customers Are Worth More"
track: "paid-search"
module: 6
order: 4
level: "advanced"
summary: "Climb a four-step value ladder from fixed values to predicted customer worth, knowing the data each step needs, how it fails and which metrics prove it is working."
objectives:
  - "Identify the highest step of the value ladder your business data can support today"
  - "Anticipate the failure mode of each value signal before relying on it for bidding"
  - "Judge value-based bidding by profit and value per click instead of conversion count"
builds_on:
  - "Peter Fader — Customer Centricity: customers differ widely in lifetime value, so acquisition effort should favor the most valuable kinds"
tags: ["value-based-bidding", "customer-lifetime-value", "target-roas", "conversion-value", "profit"]
updated: "2026-12"
---

## The Core Idea

When every conversion counts as one, the bidding system does the rational thing: it finds the cheapest conversions available. Those are rarely the best customers. Tell the system what each conversion is worth and it starts paying more for the searches that produce valuable customers and less for the rest. The quality of that instruction depends entirely on the value signal you send.

## The Baseline

In *Customer Centricity*, Peter Fader argues that customers are not equally valuable. A minority account for a large share of future profit, and many others will buy once or cost more to serve than they return. His conclusion is that a business should stop treating the average customer as its target and direct acquisition spending toward the kinds of customers likely to be worth the most.

The difficulty in paid search is practical: a bidding system cannot act on the idea of a better customer. It acts on a number attached to a conversion. The work is deciding what that number should be.

## The Upgrade

Value signals form a ladder. Each step is closer to true customer worth, demands more data and breaks in its own way. Climb one step at a time and only when you can meet the requirement.

| Step | Value you send | Data you need | How it fails |
| --- | --- | --- | --- |
| 1. Fixed values | One static value per conversion type | Close rate and average profit for each type | Every conversion of a type looks identical; stale estimates steer spend wrongly |
| 2. Transaction values | The actual order amount | Dynamic value passed with each sale, deduplicated | Revenue is not profit: the system chases large, thin-margin orders |
| 3. Margin-adjusted values | Gross profit of the order | Product cost data kept current; ideally returns and discounts | Outdated costs; ignoring returns overvalues return-prone products |
| 4. Predicted or new-customer value | Expected future worth, or extra value for a first-time buyer | Enough purchase history to estimate repeat behavior, checked against real cohorts | A wrong prediction gets scaled with confidence; feedback takes months |

Three rules make the ladder safe to use.

**Reset the target whenever the meaning of value changes.** A ROAS target set on revenue is meaningless once you send profit. With profit as the value, break-even is a ROAS of 1, because every dollar of value is already a dollar of margin. Recalculate before you switch, and treat the switch as a major change that triggers a learning period.

**Adjust by segment only where your records show a real difference.** Platforms let you raise or lower values by conditions such as location, device or audience. Use this when you can show the gap in your own numbers — for example, customers inside your delivery area cost less to serve. A hunch is not grounds for an adjustment.

**Change what you measure.** Value-based bidding often produces fewer conversions on purpose. Judge it with:

```text
Value per click     = total conversion value / clicks
Profit after ads    = gross profit from ad-driven orders - ad spend
```

If conversion count falls while both of these rise, it is working. If value per click rises but profit after ads does not, the value signal is misleading the system; go back down a step and repair it.

For step 4, start with the simple version. Giving first-time buyers an additional value based on observed repeat profit is far easier to validate than a per-customer prediction model, and it captures much of the benefit.

Value-based bidding also needs conversion volume; the lesson "Pick a Bid Strategy for the Data You Actually Have" gives the threshold.

## How to Apply It

1. **Name your current step.** Look at what value your primary conversion sends today: nothing, a fixed number, revenue or profit.
2. **Test the requirement for the next step.** Can you supply that data reliably for every conversion? If not, fixing that is the project.
3. **Write down the failure mode** for the step you are moving to and the report you will use to catch it.
4. **Send the new value alongside the old one first,** as a secondary conversion that bidding ignores, for two to four weeks. Check it against your books.
5. **Recalculate the target** for the new meaning of value, then switch bidding to the new signal as a single logged change.
6. **Review value per click and profit after ads** over a window that covers your conversion delay.

## Worked Example

*Hypothetical business; numbers are illustrative.* Oak & Ember Home sells furniture and lighting online. Its search campaigns use a 400 percent target ROAS on revenue: step 2. Reported ROAS is on target, yet profit is flat.

A breakdown by category shows why. Sofas average $1,400 an order at a 25 percent margin and a meaningful return rate. Lighting averages $180 at a 55 percent margin with few returns. The system, rewarded for revenue, has shifted two-thirds of spend to sofa searches.

Per $100 of ad spend at a 400 percent ROAS, sofas generate $400 of revenue and $100 of gross profit — break-even before returns. Lighting generates $400 of revenue and $220 of gross profit.

The team moves to step 3. Product costs are loaded so each order reports gross profit, with sofa values reduced by the category's historical return rate. For three weeks the profit value runs as a secondary conversion and is reconciled against the finance sheet; a cost error on one supplier is found and fixed.

Then the switch: bidding optimizes toward profit value with a target ROAS of 160 percent on profit, meaning $1.60 of gross profit per ad dollar. Over the following two months, orders fall by about a tenth, revenue dips slightly, and profit after ads rises as spend moves toward lighting and the better-margin sofa lines.

## Common Mistakes

- **Sending revenue and calling it value.** Where margins vary, revenue bidding funds your thinnest products. Move to profit as soon as cost data allows.
- **Keeping the old target after changing the signal.** A revenue-based target applied to profit values will choke the campaign. Recalculate first.
- **Jumping to predicted lifetime value.** A model nobody has checked against real cohorts is a guess with a decimal point. Earn step 4 through steps 2 and 3.

## Action Step

Write one line for each of your tracked conversions: what value it sends today and which ladder step that is. Then pull last quarter's ad-driven orders or closed deals, split them into your two or three largest product or customer groups, and calculate gross profit per $100 of ad spend for each. If the groups differ by more than a third, write the data you would need to move up one step.

## Quiz

### Q1. After moving from revenue values to profit values, a store's conversions drop 12 percent while profit after ad spend rises. How should you read this?
- [ ] The change failed, because conversions are the goal of the campaign
- [x] The change is working, since the system is trading low-profit orders for high-profit ones
- [ ] The tracking must be broken
- [ ] The target ROAS should be raised immediately to recover the lost conversions

**Why:** Value-based bidding is meant to shift spend toward more valuable conversions, so a lower count with higher profit is the intended outcome.

### Q2. A lead-generation firm has two enquiry types. Records show consultation requests become clients five times as often as brochure downloads. It has no per-deal revenue data in the ad platform. Which step fits?
- [ ] Step 4, predicted lifetime value
- [ ] Step 3, margin-adjusted values
- [ ] No value bidding is possible without transaction data
- [x] Step 1, fixed values per conversion type based on close rate and average profit

**Why:** Fixed values need only close rates and average profit per type, which the firm has. Higher steps require data it cannot yet supply.

### Q3. You switch a campaign from revenue values to gross-profit values and leave the target ROAS at 500 percent. What is the likely result?
- [x] Spend collapses, because few auctions can return five dollars of profit per ad dollar
- [ ] Nothing changes, since ROAS is a ratio
- [ ] Spend doubles as the system finds more value
- [ ] The campaign automatically converts the target for you

**Why:** The same target now demands five times profit rather than five times revenue, a far stricter bar. The target must be recalculated for the new meaning of value.
