---
id: "ecommerce/rfm-segments-who-gets-what"
title: "Segment Customers by Recency, Frequency and Value to Decide Who Gets What"
track: "ecommerce"
module: 6
order: 5
level: "intermediate"
summary: "Sort your customer list into five segments defined by your own repurchase interval, then give each a message, a discount rule and a point at which you stop mailing."
objectives:
  - "Define new, promising, loyal, at-risk and lapsed segments from your store's repurchase interval"
  - "Assign each segment a message, an offer rule and a share of retention budget"
  - "Set the day a win-back attempt starts and the day mailing a lapsed buyer stops"
builds_on:
  - "Established practice from catalog and direct-mail marketing: RFM segmentation by recency, frequency and monetary value"
  - "Peter Fader — Customer Centricity: customers differ widely in value, so they should not all be treated alike"
tags: ["rfm", "segmentation", "retention", "win-back", "customer-value"]
updated: "2026-12"
---

## The Core Idea

Sending the same email and the same discount to your whole list overpays the customers who would have bought anyway and under-serves the ones about to leave. Three facts you already hold for every customer (when they last bought, how many times, and how much) are enough to sort them into groups that deserve different treatment. The sorting only works if "recent" is defined by how often your product is actually bought.

## The Baseline

RFM comes from catalog and direct-mail marketing, where each mailing cost money and marketers needed to know who was worth a stamp. It ranks customers on three measures: **recency** (time since the last purchase), **frequency** (number of purchases) and **monetary value** (total spend). The classic method scores each measure from 1 to 5 and combines them, so a 5-5-5 customer bought recently, often and heavily. Recency has long been treated as the strongest predictor of the three: someone who bought last month is more likely to buy again than someone who bought two years ago.

## The Upgrade

The classic version has two problems for a small store. Five scores on three measures produce 125 possible cells, which nobody maintains. And most templates use fixed day counts, such as 90 days for "lapsed," that mean one thing for a coffee seller and something else entirely for a mattress seller.

### Five segments, measured in intervals

First find your **repurchase interval (I)**: the median number of days between consecutive orders among customers who have ordered more than once. Then define everything as a multiple of it.

| Segment | Orders | Time since last order | Job |
| --- | --- | --- | --- |
| New | 1 | Up to 1.5 x I | Earn the second order |
| Promising | 2 | Up to 1.5 x I | Build the habit |
| Loyal | 3 or more | Up to 1.5 x I | Keep and recognize |
| At risk | Any | 1.5 x I to 3 x I | Win back |
| Lapsed | Any | More than 3 x I | Last attempt, then stop |

Frequency and recency draw the boundaries. Value is used differently.

### Use value to set effort, not membership

Peter Fader's argument in *Customer Centricity* is that customers are far from equal in what they are worth, and a business should direct its best efforts at the most valuable ones instead of treating the list as an average. Apply that inside each segment: rank customers by contribution margin to date and mark the top fifth. An at-risk customer in the top fifth justifies a personal note or a stronger offer. One in the bottom fifth gets the automated sequence only.

### Three rules that decide who gets what

**Discount rule.** Discounts go to at-risk and lapsed customers only, and only after a message without a discount has gone unanswered. Loyal customers receive early access, first pick of limited stock and thanks. They were going to buy, so a discount there simply removes margin.

**Win-back start.** The sequence begins on the day a customer passes 1.5 x I, not on a calendar schedule. Message one is a useful reminder or what is new. Message two, a week or so later, carries the offer for those who did not respond.

**Stop rule.** If a lapsed customer has passed 4 x I with no order and has not opened or clicked the final "still want to hear from us?" message, remove them from regular sends. Continued mailing to people who never respond can hurt inbox placement for the customers who do. Keep them eligible for one or two major moments a year at most.

## How to Apply It

1. **Calculate I** from your order export: median gap between consecutive orders for repeat customers.
2. **Write the two cut-offs:** 1.5 x I and 3 x I, in days.
3. **Build the five segments** in your email platform using order count and days since last order, so they update automatically.
4. **Flag the top fifth by margin** within each segment.
5. **Write one line per segment:** the message, the offer allowed and the budget share.
6. **Set the win-back trigger and the stop rule** as automations.
7. **Check monthly** how many customers moved between segments, especially new to promising and at risk back to active.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fretwire sells guitar strings and picks and has 6,000 customers. It emails a 15 percent code to everyone each month.

The median gap between repeat orders is 70 days, so I = 70. The cut-offs are 105 days and 210 days.

| Segment | Customers | Plan |
| --- | --- | --- |
| New | 1,150 | A restringing guide for the set they bought, then a full-price second-order suggestion |
| Promising | 520 | Introduce a second product family; no discount |
| Loyal | 780 | Early access to limited-run sets; a thank-you note for the top fifth |
| At risk | 1,480 | Reminder at day 105, then 15 percent off at day 114 if no order |
| Lapsed | 2,070 | One final sequence; suppress at day 280 if silent |

The monthly code now reaches 1,480 at-risk customers in stages instead of 6,000 people at once. The 156 loyal customers in the top fifth account for a large share of margin and had been receiving a discount on orders they place every ten weeks regardless.

After the final sequence, 1,240 lapsed customers stay silent and are suppressed. The list shrinks to 4,760 regular recipients, and open rates rise because the people left are the ones who read.

The owner adds one number to the weekly review: the share of new customers who become promising within 105 days.

## Common Mistakes

- **Copying day counts from a template.** Calculate your own interval and express every boundary as a multiple of it.
- **Building dozens of segments.** Five that you act on beat twenty-five you never open. Add more only when one segment needs two different treatments.
- **Discounting your best customers as a thank-you.** Reward them with access and recognition, which protect margin.
- **Starting win-back with the discount.** Lead with a reason to return and hold the offer for non-responders.
- **Mailing lapsed buyers forever.** Apply the stop rule; it protects delivery to everyone else.

## Action Step

Export your orders and find the median gap between repeat purchases. Multiply it by 1.5 and by 3. Count how many customers fall into each of the five segments, and write beside each segment the one message it should receive next and whether a discount is allowed.

## Quiz

### Q1. A store selling water-filter cartridges has a median repurchase gap of 120 days. A two-order customer last bought 200 days ago. Which segment are they in?
- [ ] Promising, because they have two orders
- [ ] Lapsed, because more than 90 days have passed since the last order
- [x] At risk, because 200 days is between 180 and 360
- [ ] Loyal, because they came back once

**Why:** The cut-offs are 180 and 360 days. At 200 days the customer is past the active boundary but well short of lapsed, so the win-back sequence should be running.

### Q2. You have a limited budget for handwritten notes and a stronger win-back offer. Who should get them?
- [x] At-risk customers in the top fifth by contribution margin
- [ ] Every lapsed customer, since they are furthest gone
- [ ] All new customers, to make a first impression
- [ ] Loyal customers with the lowest spend

**Why:** Value sets the level of effort. High-value customers who are drifting represent the most margin that can still be recovered.

### Q3. A loyal customer orders on schedule and has never used a discount code. What should the next campaign send them?
- [ ] The standard monthly discount, to keep them happy
- [ ] Nothing, because they will buy anyway
- [ ] A win-back offer to prevent future churn
- [x] Early access to a new product and a thank-you, with no discount

**Why:** A discount would cut margin on orders that were already coming. Access and recognition strengthen the relationship without teaching a full-price buyer to expect money off.
