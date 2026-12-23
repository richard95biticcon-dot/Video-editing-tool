---
id: "paid-social/retargeting-without-paying-for-sure-things"
title: "Retargeting Without Paying for Customers You Already Had"
track: "paid-social"
module: 3
order: 4
level: "intermediate"
summary: "Set retargeting windows, exclusions, a frequency ceiling and a spend cap, then run a pause test to estimate how many retargeting sales you would have made anyway."
objectives:
  - "Match retargeting windows and exclusions to your real purchase cycle"
  - "Cap retargeting frequency and its share of total ad spend"
  - "Run a pause test and calculate the share of retargeting conversions that were incremental"
builds_on:
  - "Perry Marshall — 80/20 Sales and Marketing: racking the shotgun to see which prospects identify themselves"
tags: ["retargeting", "incrementality", "exclusions", "frequency", "new-customer-spend"]
updated: "2026-12"
---

## The Core Idea

Retargeting often reports the best numbers in an ad account, and that is the reason to distrust it. It is aimed at people who were already close to buying, so it collects credit for sales that would have happened with no ad at all. The job is to keep the part of retargeting that changes minds and stop paying for the part that merely stands near the checkout.

## The Baseline

In *80/20 Sales and Marketing*, Perry Marshall uses the image of racking a shotgun in a crowded room: a few people turn their heads at the sound, and by reacting they have told you who they are. He treats selling as sorting rather than convincing. In marketing terms, you send out a signal, see who responds, and then put your follow-up effort into those people instead of spreading it evenly over everyone. Responders are a small group and a far better use of time and money than the indifferent majority.

Retargeting is the paid-social form of that follow-up. Someone visits a product page, watches most of a video or adds to cart, and you show ads to them specifically.

## The Upgrade

The baseline is right about who is worth following up. Its blind spot is causation: the people who turned their heads were the people most likely to buy anyway. A retargeting ad shown to someone who was going to return tomorrow costs money and changes nothing, yet the platform records a conversion. Five controls and one test address that.

**1. Windows matched to the purchase cycle.** Find the typical time between first visit and purchase in your own data. Set the main window near the point by which most buyers have bought, and stop there. A 180-day window on a product people decide on within a week mostly reaches people who have already said no.

**2. Exclusions.** Remove recent purchasers for at least your normal repurchase interval. Nothing reveals wasted spend like an ad for the thing someone bought yesterday.

**3. A frequency ceiling.** Decide the most times a person should see retargeting ads in a week and watch the frequency figure against it. When it climbs past the ceiling, the audience is too small for the budget.

**4. A spend cap.** Limit retargeting to a set share of total paid-social spend. A reasonable starting cap for many accounts is 10 to 20 percent; the right figure depends on your traffic and should be revised by the test below. Without a cap, budgets drift toward retargeting because its reported return looks so good.

**5. Visible new-customer spend.** Automated campaigns often mix prospecting and retargeting. Upload your customer list, define existing customers in the account where the platform allows it, and report spend and sales split by new versus existing. Some platforms let you cap the share going to existing customers.

**The pause test.** This estimates what retargeting actually adds.

```
PAUSE TEST
1. Pick a normal 2 weeks (no sale, no launch). Record total
   backend orders and the orders retargeting claimed.
2. Pause retargeting for the next 2 weeks. Change nothing else.
3. Record total backend orders again.

Lost orders       = orders (on period) - orders (off period)
Incremental share = lost orders / retargeting-claimed orders
True CPA          = retargeting spend / lost orders
```

It is a rough instrument. Weeks differ, so adjust for any trend you can see, for example by comparing each period with the same weeks last year, and treat the answer as a range. Where your geography allows, pausing in half your regions and comparing against the rest is cleaner; that approach is covered in *Prove Your Ads Cause Sales: Lift Studies, Geo Holdouts and Switch-Off Tests*.

Decision rule: if true CPA is at or below your target, keep the budget. If it is above, cut the cap and shorten the window, then retest.

## How to Apply It

1. **Measure your purchase cycle**: days from first visit to order for the last few hundred customers.
2. **Set the window** to cover most of those buyers and no longer.
3. **Add buyer exclusions** and confirm the list refreshes automatically.
4. **Write down your frequency ceiling and spend cap**, then check current figures against both.
5. **Split reporting** into new and existing customers, including inside automated campaigns.
6. **Schedule a pause test** in a quiet period and compute the incremental share.
7. **Reset the cap** from the result and move freed budget to prospecting.

## Worked Example

*Hypothetical business; numbers are illustrative.* Wren and Ember sells handmade silver jewellery online, average order 95 dollars, target CPA 30 dollars. It spends 9,000 dollars a month on paid social, of which 3,600 (40 percent) goes to a retargeting campaign with a 90-day window and a reported CPA of 11 dollars.

The owner checks the purchase cycle: 80 percent of buyers order within nine days of their first visit. Weekly frequency in retargeting is 11. Buyers are not excluded.

She runs the pause test. In the two weeks on, the store took 412 orders, and retargeting claimed 160 for 1,800 dollars. In the two weeks off, with prospecting unchanged, orders were 371. Lost orders: 41. Incremental share: 41 divided by 160, about 26 percent. True CPA: 1,800 divided by 41, about 44 dollars, well above the 30-dollar target and four times what the dashboard said.

The 41 real orders are still worth having at a lower price. She restarts retargeting with a 14-day window, a 60-day buyer exclusion, a weekly frequency ceiling of 4 and a cap of 12 percent of spend, and moves the rest to prospecting. She books a second pause test for three months later to see whether the smaller program now clears the target.

## Common Mistakes

- **Trusting reported return on retargeting.** Judge it on the incremental share from a pause test.
- **One long window for everything.** Match the window to how long buyers actually take.
- **Forgetting to exclude buyers.** Exclude them for at least one repurchase interval, then treat them as a separate repeat-purchase audience if you want to.
- **Letting an automated campaign hide the mix.** Split every report by new and existing customers.
- **Running the pause test during a promotion.** Pick ordinary weeks, or the comparison measures the sale.

## Action Step

Pull last month's figures and write four numbers on one line: retargeting's share of total paid-social spend, its weekly frequency, its window length in days, and your median days from first visit to purchase. Circle any that breaks the controls above, and put a two-week pause test in your calendar.

## Quiz

### Q1. A retargeting campaign claimed 200 orders in two weeks. When it was paused for two comparable weeks, total orders fell by 30. What is the estimated incremental share?
- [ ] 85 percent
- [ ] 30 percent
- [x] 15 percent
- [ ] It cannot be estimated from these figures

**Why:** Lost orders divided by claimed orders is 30 over 200, or 15 percent. The other 170 claimed orders appear to have happened without the ads.

### Q2. Most customers of a meal-prep service order within four days of first visiting. Retargeting runs on a 120-day window at a weekly frequency of 9. What is the best change?
- [x] Shorten the window to around a week or two and bring frequency under a set ceiling
- [ ] Extend the window to 180 days to enlarge the audience
- [ ] Raise the budget, since frequency shows strong engagement
- [ ] Leave the settings and add more ads

**Why:** The window should reflect the purchase cycle. Past the first days, the ads mostly reach people who decided against buying, and high frequency signals too much budget on too few people.

### Q3. An automated campaign reports an excellent return, and a breakdown shows 55 percent of its sales come from existing customers. What should you do first?
- [ ] Scale it, because the return is the best in the account
- [ ] Pause it permanently as it cannot be trusted
- [ ] Switch its objective to traffic
- [x] Define existing customers in the account, limit or exclude them where possible, and report new-customer cost separately

**Why:** The headline return is inflated by people who already buy from you. Making new-customer spend visible shows what the campaign costs to acquire someone new.
