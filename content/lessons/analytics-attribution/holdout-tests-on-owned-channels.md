---
id: "analytics-attribution/holdout-tests-on-owned-channels"
title: "Holdout Tests on Email, SMS and Retargeting: Measure Lift on Channels You Control"
track: "analytics-attribution"
module: 7
order: 2
level: "advanced"
summary: "Run a randomized holdout on your own customer list, sized for what a small list can detect, and read it as incremental revenue per recipient."
objectives:
  - "Assign customers to send and holdout groups at random and choose a holdout size from a minimum-detectable-effect estimate"
  - "Read a holdout as incremental revenue per recipient over a window fixed in advance"
  - "Check a test for contamination from overlapping automations and ad audiences"
builds_on:
  - "Established direct-marketing practice: the randomly withheld control group"
tags: ["holdout-test", "incrementality", "email-measurement", "sms", "retargeting", "experiment-design"]
updated: "2026-12"
---

## The Core Idea

Your email tool credits itself with every order from anyone who clicked. Many of those people were going to buy this month regardless. The only clean way to find out how many is to send to most of your list, deliberately skip a random slice, and compare what the two groups spend.

## The Baseline

Direct marketers have used control groups for generations; no single originator can be credited. Before a mailing, a random portion of the list is set aside and receives nothing. Afterward, sales from the mailed group are compared with sales from the withheld group. Because chance alone decided who got the piece, the two groups are alike in every other respect, so any difference in buying is the effect of the mailing.

The method carries straight over to email, SMS and any ad audience built from a customer list.

## The Upgrade

Classic practice grew up around large mailing lists, where even a small holdout contains plenty of buyers. On a list of a few thousand or a few tens of thousands, a casual holdout usually ends in a difference nobody can interpret. This protocol is sized for small lists.

### 1. Randomize by customer ID

Assign at the level of the person, using something unrelated to behavior: a random number generated beside each customer ID, sorted, with the bottom slice held out. Never split by signup date, engagement, alphabet or region. Save the assignment list before sending.

### 2. Size the holdout from what you can detect

The minimum detectable effect (MDE) is the smallest true difference your test would reliably pick up. For a purchase rate, a workable approximation is:

```text
SE  = square root of [ p x (1 - p) x (1/n_send + 1/n_holdout) ]
MDE = 2.8 x SE

p         = expected purchase rate in the window with no campaign
n_send    = people in the send group
n_holdout = people in the holdout group
```

The 2.8 multiplier corresponds to the conventional settings of 80% power and 5% significance. Try several holdout sizes and pick the smallest one whose MDE is below the lift you would need for the campaign to be worth sending. If none qualifies, keep the same holdout across a whole quarter of sends and measure the program, not one campaign.

### 3. Fix the window before sending

Write down the measurement window (for example, 14 days from the send) and do not extend it when the result looks disappointing.

### 4. Read incremental revenue per recipient

```text
Incremental revenue per recipient =
    (send-group revenue / send-group size)
  - (holdout revenue / holdout size)
```

Count every person assigned to each group, whether or not they opened, and take revenue from your order system by customer ID, not from the email tool's click tracking. Revenue is noisier than purchase rate, so report both.

### 5. Run the contamination checklist

- [ ] Holdout suppressed from **every** send of the campaign, including resends
- [ ] Holdout excluded from automations carrying the same offer (cart, browse, win-back)
- [ ] Holdout not reached by the same promotion through SMS or push
- [ ] Holdout uploaded as an exclusion to ad audiences promoting the offer, or ads left identical for both groups
- [ ] Offer code not posted publicly where holdouts can find it
- [ ] No other list-wide change launched inside the window

For retargeting, the holdout is an exclusion audience. Platforms match only part of any uploaded list, so some holdouts still see ads. That shrinks the measured lift; say so in the readout.

## How to Apply It

1. **Pick the question.** One campaign, or the whole promotional program over a quarter.
2. **Estimate p** from the purchase rate of the same list over a comparable recent window.
3. **Compute the MDE** for holdouts of 10%, 20% and 50%, and choose.
4. **Randomize, save the assignment, and suppress the holdout** everywhere the checklist names.
5. **Write the window and the decision rule** before sending.
6. **At the end of the window, pull orders by customer ID** and calculate purchase rate and revenue per person for both groups.
7. **Multiply incremental revenue per recipient by the send-group size**, subtract campaign costs and discounts given, and compare with what the email tool claimed.

## Worked Example

*Hypothetical business; numbers are illustrative.* Thimble Lane sells fabric and sewing patterns online and has 24,000 past customers on its list. Its monthly promotional email is credited by the email platform with about $44,000 in revenue. In a typical 14-day stretch, about 4% of the list buys.

**Sizing.** With p = 0.04:

| Holdout | n_send | n_holdout | MDE (percentage points) |
| --- | --- | --- | --- |
| 10% | 21,600 | 2,400 | 1.18 |
| 20% | 19,200 | 4,800 | 0.89 |
| 50% | 12,000 | 12,000 | 0.71 |

The owner judges that the email needs to add about one point of purchase rate to justify its discount. A 10% holdout could miss that; 20% can detect it without giving up half the send.

**Setup.** 4,800 random customers are suppressed from the email, its resend, and the cart-abandonment flow that repeats the offer. The window is 14 days.

**Readout.**

| Group | People | Buyers | Rate | Revenue | Per person |
| --- | --- | --- | --- | --- | --- |
| Send | 19,200 | 960 | 5.0% | $62,400 | $3.25 |
| Holdout | 4,800 | 192 | 4.0% | $11,520 | $2.40 |

The one-point gap exceeds the 0.89-point MDE. Incremental revenue per recipient is $3.25 − $2.40 = $0.85, or about $16,320 across the send group. The platform claimed $44,000. The email works, at a little over a third of its reported size, and the discount should now be weighed against $16,320, not $44,000.

## Common Mistakes

- **Holding out the unengaged.** Skipping people who never open is not a control group; they differ from everyone else. Randomize across the whole eligible list.
- **Comparing openers with the holdout.** Openers are self-selected keen buyers. Compare everyone assigned, opened or not.
- **Choosing 5% because it feels cheap.** A holdout too small to detect anything costs the whole test. Let the MDE set the size.
- **Stopping when the gap looks good.** Peeking and ending early inflates false wins. Honor the window you wrote down.
- **Forgetting the flows.** One automated message carrying the same offer to the holdout quietly erases the difference.

## Action Step

Export your customer list count and find the share who bought in the most recent ordinary 14 days. Plug that rate into the MDE formula for 10%, 20% and 50% holdouts. Write down the three results and circle the holdout size you would use for your next promotional send.

## Quiz

### Q1. A 6,000-person list has a 3% baseline purchase rate. A 10% holdout gives an MDE of about two percentage points, and the team expects the campaign to add half a point. What is the best plan?
- [ ] Run it anyway and trust the direction of the result
- [ ] Shrink the holdout to 5% so fewer sales are sacrificed
- [x] Keep one random holdout across a full quarter of sends and measure the program
- [ ] Compare openers with non-openers instead

**Why:** A single send cannot detect half a point on this list. Pooling many sends against a persistent holdout gathers enough purchases to measure the program as a whole.

### Q2. After a test, the send group shows $2.10 revenue per person and the holdout $1.90. The email tool reports $9,000 attributed revenue on 15,000 recipients. What is the incremental revenue?
- [ ] $9,000
- [x] $3,000
- [ ] $31,500
- [ ] $6,000

**Why:** Incremental revenue per recipient is $0.20, and $0.20 × 15,000 = $3,000. The attributed figure includes orders that the holdout shows would have arrived anyway.

### Q3. Halfway through the window you discover the holdout received a cart-abandonment message with the same discount. What should the readout say?
- [ ] Nothing; the automation reached both groups equally
- [ ] The test is valid because assignment was random
- [ ] The lift should be doubled to compensate
- [x] The measured lift understates the campaign's effect, and the test should be rerun with the flow suppressed

**Why:** The holdout was partly treated, which narrows the gap between groups. No correction factor can be justified, so flag the bias and repeat the test cleanly.
