---
id: "retention-ltv/loyalty-program-incrementality"
title: "Loyalty Programs That Change Behavior: Design for the Next Purchase, Then Test It"
track: "retention-ltv"
module: 4
order: 5
level: "intermediate"
summary: "Design a loyalty reward that pulls the next purchase forward, run a holdout test to see whether it changes behavior, and decide to keep, simplify or scrap it."
objectives:
  - "Explain why a loyalty program can look successful while changing nobody's behavior"
  - "Design a reward with a short distance to the first payoff and a prompt for the next visit"
  - "Run an incrementality check against a comparable group and act on the result"
builds_on:
  - "Ran Kivetz, Oleg Urminsky and Yuhuang Zheng — goal-gradient research on reward programs"
  - "Byron Sharp — How Brands Grow: the critique of loyalty programs"
tags: ["loyalty-programs", "incrementality", "goal-gradient", "purchase-frequency", "holdout-test"]
updated: "2026-12"
---

## The Core Idea

A loyalty program is worth running only if members buy more, or sooner, than they would have without it. Most programs are never tested against that standard, so they quietly hand discounts to customers who were coming back anyway. Design the reward to move the next purchase, then check whether it did.

## The Baseline

The goal-gradient idea dates back to the psychologist Clark Hull: effort increases as a goal gets closer. Ran Kivetz, Oleg Urminsky and Yuhuang Zheng tested it on reward programs and found that customers bought more frequently as they neared a reward. They also found that a sense of progress matters. A card that starts with some progress already on it can speed people up compared with an equivalent card that starts empty, even when the number of purchases still required is the same.

The lesson usually drawn is simple: make progress visible and keep the reward within reach.

## The Upgrade

That research shows people speed up *inside* a program. It does not show that the program creates purchases overall. Byron Sharp's critique in *How Brands Grow* supplies the missing half: loyalty programs mostly attract and reward a brand's existing, heavier buyers, the people who would have bought regardless, so their effect on real behavior tends to be small.

Both can be true at once. A member may rush toward a free item, then slow down after claiming it, with no net gain. Put the two ideas together and you get a design rule and a test.

### The design rule

- **Short distance to the first reward.** A new member should be able to earn something within two or three normal purchase cycles. A far-off reward gives no pull to the people you most need to move: light and new buyers.
- **Rewards that prompt the next visit.** A reward redeemed *on a future purchase*, within a window slightly shorter than the customer's usual gap, pulls the next visit forward. A reward handed over on the spot only lowers today's margin.
- **Honest progress.** If you give a head start, say so plainly as a welcome bonus. Do not show progress the customer has not earned and call it theirs, and do not set expiry dates designed to catch people out.

### The incrementality check

```text
1. Take customers who are similar (same tenure band, similar past frequency).
2. Randomly leave a share of them out of the program for a fixed period.
3. Compare purchases per customer and gross profit per customer
   between the two groups, after reward costs.
4. Lift = (program group - holdout group) / holdout group
```

Random assignment is the point. Comparing members with non-members proves nothing, because people who join are already your keenest customers. Small groups give noisy answers, so treat a small difference as no difference.

### The decision

| Result | Action |
| --- | --- |
| Frequency and profit per customer clearly higher | Keep, and test one change at a time |
| Frequency up, profit flat or down | Simplify: cheaper reward, same structure |
| No meaningful difference | Scrap it, or keep only a low-cost thank-you with no discount |

## How to Apply It

1. **Find the usual gap** between purchases for your regular customers.
2. **Set the first reward** within two or three purchases and make it redeemable on the following visit, inside a window a little shorter than the usual gap.
3. **Write the terms in plain words** on the card or sign-up screen, including any expiry.
4. **Choose a holdout.** If you already run a program, launch the new design to a random half of new sign-ups. If you are launching fresh, offer it to a random half of customers first.
5. **Fix the test length in advance,** long enough to cover several purchase cycles, and do not stop early because the numbers look good.
6. **Compare both groups** on purchases per customer and gross profit per customer after reward cost.
7. **Apply the decision table** and write down what you chose and why.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fade Theory is a three-chair barbershop. Regulars come in about every five weeks. Its current card gives a free cut after ten paid cuts, close to a year away for a typical customer. The owner suspects only his most regular clients ever finish one.

The redesign: every third cut earns a free beard trim or styling product, redeemable at the next visit if that visit is booked within four weeks. The terms are printed on the card in one sentence.

For the test, the booking system assigns new and existing clients at random as they check in: 150 get the new card, 150 get nothing, and the old card is retired. The test runs 30 weeks.

Results:

| | New card | Holdout |
| --- | --- | --- |
| Average visits per client | 6.4 | 5.9 |
| Gross profit per client after rewards | $131 | $127 |

Lift in visits is (6.4 − 5.9) / 5.9, about 8%. Profit per client is nearly identical once the rewards are paid for. The table says simplify. The owner keeps the three-cut structure and the four-week window, since they appear to shorten the gap, and swaps the product reward for a lower-cost add-on service done in the chair. He plans a second 30-week comparison before trusting an 8% difference from groups this size.

## Common Mistakes

- **Comparing members with non-members.** Joiners were already loyal. Use a random holdout.
- **A reward that is a year away.** Light buyers never feel the pull. Bring the first reward within a few purchases.
- **Paying the reward immediately.** That discounts a sale you had already made. Tie redemption to the next visit.
- **Judging by sign-ups or redemptions.** Popularity is not lift. Measure purchases and profit per customer against the holdout.
- **Keeping a program because ending it feels awkward.** Give notice, honor everything earned, and close it cleanly.

## Action Step

Write down your regular customers' usual gap between purchases, how many purchases your current or planned program needs before the first reward, and how long that takes a typical customer. If the answer is longer than three purchase cycles, redraft the reward so it lands sooner and is redeemed on the next visit.

## Quiz

### Q1. A cafe reports that loyalty members visit twice as often as non-members and concludes the program doubles visits. What is wrong with that conclusion?
- [ ] Nothing; the comparison is exactly the right one
- [ ] The sample must be too small to say anything
- [ ] Members should have been compared on total monthly spend instead of on visit counts
- [x] Frequent customers are the ones who join, so the gap may predate the program

**Why:** Membership is self-selected by the keenest buyers. Only a random holdout of similar customers shows what the program itself adds.

### Q2. Customers of a pet supply shop reorder about every six weeks. Which reward is most likely to bring the next purchase forward?
- [ ] A discount applied immediately to today's order
- [x] A credit earned today, usable on an order placed within five weeks
- [ ] A free gift after twenty orders
- [ ] Points that never expire and can be redeemed for anything in the shop at any time

**Why:** A reward redeemable on a future order, in a window slightly shorter than the normal gap, gives a reason to return sooner. An instant discount or a distant goal does not move the next purchase.

### Q3. After a properly randomized test, the program group buys slightly more often but gross profit per customer after reward costs equals the holdout. What should you do?
- [x] Keep the structure and reduce the cost of the reward, then test again
- [ ] Expand the program to everyone at once because frequency rose
- [ ] Make the reward more generous to increase the frequency lift
- [ ] Hide the expiry terms so fewer rewards are redeemed

**Why:** Frequency up with profit flat means the reward is eating the gain, which calls for simplifying. Hiding terms is deceptive, and a richer reward would make the economics worse.
