---
id: "partnerships-affiliates/affiliate-incrementality-coupon-poaching"
title: "Are Your Affiliates Incremental? Catch Coupon Poaching and Last-Click Hijacking"
track: "partnerships-affiliates"
module: 7
order: 2
level: "advanced"
summary: "Audit your affiliate program for commissions paid on sales you were already getting, then rewrite terms so payouts follow new customers."
objectives:
  - "Segment affiliates by type and spot the click-timing pattern of checkout interception"
  - "Run a pause test that judges a segment by total sales instead of affiliate-attributed sales"
  - "Restructure commission and coupon rules while keeping the coupon and loyalty partners that earn their place"
builds_on:
  - "Robert Glazer — Performance Partnerships: the affiliate channel's history of low-value tactics and the case for paying only for real outcomes"
  - "Established experimentation practice: holdout and pause tests to measure incrementality"
tags: ["affiliate-marketing", "incrementality", "coupon-affiliates", "last-click", "program-audit"]
updated: "2026-12"
---

## The Core Idea

An affiliate dashboard shows who got the last click, not who caused the sale. Some affiliates meet shoppers at the checkout, after the decision is made, and collect commission for standing in the doorway. Find those payouts, test them, and move the money toward partners who bring you customers you did not already have.

## The Baseline

In *Performance Partnerships*, Robert Glazer recounts how the affiliate channel earned a poor reputation: a history of low-value tactics that claimed credit for sales the merchant would have made anyway. His argument is that the model itself is sound when a brand pays for real outcomes, knows its partners and manages them actively, rather than paying whoever claims the sale.

The mechanics are widely recognised among program managers. Because most programs credit the last tracked click, the easiest way to earn is not to create demand but to insert a click just before a purchase that was already going to happen. Coupon pages ranking for a brand's own name, software that fires a click during checkout, and ads bought on the merchant's trademark all fit that pattern.

The principle is right. What it needs is a procedure a program owner can run on a Tuesday afternoon.

## The Upgrade

### Step one: segment by affiliate type

Program totals hide everything. Sort every affiliate into one of these groups and report each separately.

| Type | How they reach the shopper | Typical risk of non-incremental sales |
| --- | --- | --- |
| Content and review sites | Before the shopper has chosen | Low |
| Creators and newsletters | Before the shopper knows you | Low |
| Loyalty and cashback | Shopper starts at their portal or app | Medium |
| Coupon and deal sites | Shopper searches for a code mid-checkout | High |
| Browser extensions | Activate on your site or in the cart | High |

### Step two: read the click-to-order gap

For each segment, pull three numbers from your affiliate platform and order data:

1. **Share of orders placed within ten minutes of the affiliate click.** A person who discovers you through an article rarely buys in ten minutes. A person hunting for a code with a full cart does.
2. **Share of orders where the session began before the affiliate click.** If the shopper was already on your site, the affiliate did not bring them.
3. **Share of orders from existing customers.**

A segment that is high on all three is a suspect, not yet a convict.

### Step three: the pause test

Pause the suspect segment for two to four weeks and watch **total store sales and total new-customer orders**, not affiliate-attributed sales. Attributed sales will fall; that is arithmetic. The question is whether the store notices. Compare against the same weeks before the pause and against your normal week-to-week swing. If totals stay inside the usual swing, most of those commissions were buying nothing. Avoid pausing during a sale or a seasonal peak, which would muddy the comparison.

### Step four: restructure, do not purge

- **Pay by customer status:** full commission on new customers, reduced or zero on existing ones.
- **Pay by type:** higher rates where the click comes early, lower where it comes at checkout.
- **Coupon rules:** only codes you issued to a partner earn commission; a code leaked to a deal site credits no one; partners may not advertise codes that do not exist.

### Where coupon and loyalty partners earn their place

They are useful when a shopper begins at the portal and chooses you over a competitor, when you need to clear stock quickly, when they give you paid placement in front of members who have not bought from you, and when a competitor would otherwise occupy the listing. Keep them for those jobs at a rate that matches the job.

## How to Apply It

1. Export 90 days of affiliate orders with click timestamp, order timestamp, affiliate ID and new-versus-existing flag.
2. Label every affiliate with a type from the table.
3. Compute the three gap metrics per segment.
4. Pick the single highest-risk segment and write down, before you pause, what result would count as "no change" (for example, totals within your normal weekly swing).
5. Tell the affected partners in advance that you are running a test and for how long.
6. Pause, wait the full period, then compare total sales and new-customer orders.
7. Rewrite terms by type and customer status, give 30 days' notice, and invite useful coupon and loyalty partners to propose placements aimed at new customers.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernhollow sells houseplants and potting supplies online: $600,000 a month in sales, $120,000 of it attributed to affiliates at a flat 10 percent, so $12,000 in monthly commission.

Segmenting shows coupon sites and two browser extensions account for $69,600 of the affiliate total. In that segment, 81 percent of orders come within ten minutes of the click, 77 percent of sessions began before the click, and 74 percent of buyers are existing customers. Plant-care bloggers, by contrast, show 9 percent, 6 percent and 22 percent.

Fernhollow's weekly sales normally swing about 4 percent either way. It pauses the coupon and extension segment for three weeks in a quiet period. Total sales come in 1.5 percent below the prior three weeks, and new-customer orders are flat. Roughly $6,960 a month in commission had been buying very little.

New terms: bloggers and creators rise to 12 percent on new customers and 4 percent on existing ones. Coupon and extension partners move to 3 percent on new customers and nothing on existing ones. One cashback portal, whose members mostly start at the portal, keeps 6 percent and gets a quarterly featured slot. Two coupon sites leave; the bloggers, now better paid, publish more.

## Common Mistakes

- **Judging the pause by affiliate-attributed revenue.** It always drops. Judge by total sales and new-customer orders.
- **Removing every coupon partner on principle.** Test by segment and keep the ones whose shoppers start with them.
- **Changing terms without notice.** Announce the test and give a notice period; honest partners deserve to plan.
- **Testing during a promotion.** Choose ordinary weeks so the comparison means something.
- **Leaving an empty promo-code box as the only prompt at checkout.** It sends buyers off to search for codes; show any automatic offer there so they have no reason to leave.

## Action Step

Export last month's affiliate orders, label your ten highest-earning affiliates by type, and calculate for each the share of orders placed within ten minutes of the click. Write the name of the one segment you would pause first and the total-sales result that would convince you it is not incremental.

## Quiz

### Q1. You pause a deal-site segment for three weeks. Affiliate-attributed sales fall 40 percent, total store sales fall 1 percent, and your normal weekly swing is 5 percent. What does this indicate?
- [ ] The segment drove 40 percent of your growth and should be restored at once
- [x] Most sales credited to that segment would have happened without it
- [ ] The test failed because attributed sales changed
- [ ] Coupon and deal partners add no value for any merchant

**Why:** Attributed sales fall by definition when a segment is paused. Totals staying inside the normal swing show the store did not depend on those clicks.

### Q2. A cashback portal shows that most of its orders begin with a click from the portal's own app, before the shopper visits your site, and half are new customers. How should you treat it?
- [ ] Remove it, because all loyalty partners intercept checkouts
- [ ] Pay it zero on every order
- [ ] Pay it the same top rate as your best content partner without checking further
- [x] Keep it at a rate that fits its role, weighted toward new customers

**Why:** Shoppers who start at the portal are choosing where to buy, which is real influence. The fair response is a rate matched to the value, not a blanket rule.

### Q3. Which pattern is the strongest sign of checkout interception?
- [x] Most orders arrive minutes after the affiliate click, in sessions that started before it
- [ ] The affiliate has a high conversion rate
- [ ] The affiliate's average order value is above the program average
- [ ] Most of the affiliate's orders come from first-time customers

**Why:** A click that lands after the session began and just before purchase means the shopper was already buying. High conversion alone can also describe an excellent content partner.
