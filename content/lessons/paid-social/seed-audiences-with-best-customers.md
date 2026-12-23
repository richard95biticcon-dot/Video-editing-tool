---
id: "paid-social/seed-audiences-with-best-customers"
title: "Seed the Algorithm With Your Best Customers, Not All Your Customers"
track: "paid-social"
module: 3
order: 3
level: "intermediate"
summary: "Rank customers by gross profit, upload the top slice as a seed and the full list as an exclusion, and pass purchase value so delivery leans toward buyers worth having."
objectives:
  - "Rank a customer list by gross profit and cut it into a top-slice seed and a full exclusion list"
  - "Decide where each list is used: as a seed, as a suggestion or as an exclusion"
  - "Set a refresh schedule and check list size, consent and value data before uploading"
builds_on:
  - "Perry Marshall — 80/20 Sales and Marketing: the 80/20 pattern repeats inside the top 20 percent"
tags: ["customer-lists", "first-party-data", "lookalike-audiences", "value-optimization", "eighty-twenty"]
updated: "2026-12"
---

## The Core Idea

A customer list tells the platform "find more people like these". If the list contains every buyer you have ever had, including one-time discount hunters and refund requests, that is who you are asking for more of. Upload the customers you would happily clone, and the same instruction starts working in your favour.

## The Baseline

Perry Marshall's *80/20 Sales and Marketing* builds on the Pareto principle: a minority of causes produces a majority of results. The point he presses hardest is that the pattern is fractal. Take the top fifth of customers who produce most of the profit, and inside that group another fifth produces most of *its* share, and so on upward. The practical consequence is that customers are nowhere near equal, the gap between an average customer and a top one is far larger than intuition suggests, and effort should be weighted toward finding and serving the top of the curve.

Marshall applies this to prospecting, pricing and how you spend your own time. The exact ratios vary by business; the unevenness is what holds.

## The Upgrade

Apply the same cut to the data you hand to ad platforms. There are three places first-party data goes, and each wants a different slice.

| Use | Which customers | Why |
| --- | --- | --- |
| **Seed** (lookalike source or audience suggestion) | Top slice by gross profit | Tells the system what a good buyer looks like |
| **Exclusion** | Everyone who has bought, plus current subscribers | Keeps prospecting money for new customers |
| **Value signal** (sent with each conversion event) | Every purchase, with its true value | Lets value-based optimization favor bigger buyers |

**Rank by gross profit, not revenue or order count.** Revenue flatters customers who buy heavily discounted or high-return items. Use profit over a fixed period, such as each customer's first twelve months, and subtract refunds.

**How thick should the top slice be?** Start with the top 20 percent. Then apply a size check: the platform must be able to match enough people for the list to be usable, and match rates are well below 100 percent. Look up the current minimum for your platform, and if your top slice falls short after matching, widen it to the top 30 or 40 percent before you give up on ranking. A ranked half is still better than everything.

**Pass value, and make it honest.** If the purchase event carries the order value, the platform can optimize toward higher-value orders once you have enough volume. Where margins differ a lot between products, send a value that reflects margin, not list price.

**Refresh on a schedule.** A list is a photograph. Automate the sync through your store or CRM integration if you can; otherwise re-upload the seed every quarter and the exclusion list every month, and immediately remove anyone who asks to be deleted.

**Stay inside consent.** Only upload people whose data you collected lawfully and whose terms cover this use. Platforms hash identifiers such as emails before matching, which protects the raw data in transit, but hashing is not consent. Rules differ by country, and this lesson is educational, not legal advice.

**Know what the list now does.** On many platforms, lookalikes and uploaded lists in automated campaigns act as suggestions: the system starts there and expands beyond when it predicts better results. That is fine. The seed's job is to shorten the search, not to fence it. Exclusions are usually honoured more strictly, but confirm how your campaign type treats them.

## How to Apply It

1. **Export customers** with identifier, order history, refunds and product costs for a fixed window.
2. **Calculate gross profit per customer** and sort from highest to lowest.
3. **Check the concentration.** Add up what share of total profit the top 20 percent hold. This shows how much ranking matters for you.
4. **Cut two files**: the top slice (seed) and all buyers (exclusion). Confirm both rest on valid consent.
5. **Upload and check matched size** against the platform's stated minimum. Widen the seed if needed.
6. **Attach the seed** as a lookalike source or audience suggestion in prospecting, and the exclusion list to the same campaigns.
7. **Verify that purchase events carry value**, then set calendar reminders for the refresh.
8. **Measure the right outcome**: compare 60-day gross profit per new customer, and cost per new customer, before and after the change.

## Worked Example

*Hypothetical business; numbers are illustrative.* Lingo Harbour sells online Spanish tutoring: a 29-euro trial lesson, then packages of 10 or 40 lessons. It has 6,200 past customers and has been using all of them as a lookalike source.

The founder ranks them by twelve-month gross profit. The top 20 percent, 1,240 people, account for 71 percent of profit; nearly all bought a 40-lesson package. The bottom half took the trial and left, many during a half-price promotion.

So the old seed was mostly describing trial-only buyers. The new setup:

- **Seed:** the top 1,240. After matching, about 800 are found, above the platform's current minimum.
- **Exclusion:** all 6,200 plus active students, synced weekly from the booking system.
- **Value:** the trial purchase event already sends 29 euros for everyone, which carries no information. The founder adds a "package purchased" event with the real package value.

After eight weeks, cost per trial has risen from 21 to 24 euros. Judged on that alone, the change failed. But the share of trials converting to a package went from 18 to 26 percent, so cost per package buyer fell from about 117 to about 92 euros. The founder keeps the setup and notes one honest caveat: creative changed during the period too, so the seed cannot take all the credit.

## Common Mistakes

- **Ranking by revenue.** Rank by gross profit after refunds, or you will seed with your most expensive customers to serve.
- **Using the top slice as the exclusion list.** Exclude every buyer; seed with the best.
- **Judging the change on front-end CPA.** Better buyers often cost more to acquire. Measure profit per new customer.
- **Uploading once and forgetting.** Stale exclusions waste spend on existing customers. Schedule the refresh.
- **Shrinking the seed below what the platform can match.** A too-small list gives the system nothing to work with. Widen the slice.

## Action Step

Export your customer list for the last twelve months into a spreadsheet, add a gross profit column (even a rough one: revenue minus refunds minus product cost), and sort it. Write down two numbers: the share of profit held by the top 20 percent, and how many customers that slice contains. That tells you whether your seed is ready or needs widening.

## Quiz

### Q1. A store has 900 customers. Its top 20 percent is 180 people, and after matching the platform finds too few to accept the list. What is the best next move?
- [ ] Upload all 900 as the seed, since ranking has failed
- [ ] Buy a third-party email list to pad the seed
- [ ] Abandon customer lists and rely on interests instead
- [x] Widen the seed to the top 30 to 40 percent and recheck

**Why:** The size check comes before the ideal cut. A wider ranked slice keeps most of the quality signal while giving the platform enough matched people.

### Q2. After switching to a top-customer seed, cost per first purchase rises from 25 to 28 dollars while 60-day gross profit per new customer rises from 40 to 54 dollars. How should you read this?
- [ ] The change failed, because the cost of a first purchase went up
- [x] The change is working: each customer adds more than the extra cost
- [ ] The result is meaningless until CPA returns to its old level
- [ ] The seed should be replaced with the full customer list

**Why:** The goal was more profitable buyers, not cheaper ones. Each new customer costs 3 dollars more and returns 14 dollars more, which is the outcome the seed was meant to produce.

### Q3. Which list should be attached as an exclusion to a prospecting campaign?
- [x] Every past buyer and current subscriber
- [ ] Only the top 20 percent of customers by profit
- [ ] Only customers who requested refunds
- [ ] Nobody, because exclusions limit the algorithm

**Why:** Prospecting budget is for new customers, so all existing buyers come out. The top slice is used for the opposite purpose, as the seed.
