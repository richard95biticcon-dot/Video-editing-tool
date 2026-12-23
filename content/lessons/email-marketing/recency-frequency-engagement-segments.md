---
id: "email-marketing/recency-frequency-engagement-segments"
title: "Five Segments From Data You Already Have: Recency and Frequency for Email"
track: "email-marketing"
module: 5
order: 1
level: "intermediate"
summary: "Split your list into five segments using click and purchase dates you already hold, give each one a sending rule, and check monthly which way people are moving."
objectives:
  - "Score subscribers on recency and frequency of clicks as well as purchases"
  - "Sort a list into five named segments and write a sending rule for each"
  - "Run a monthly movement check that shows whether the list is warming or cooling"
builds_on:
  - "Arthur Hughes — Strategic Database Marketing: RFM segmentation by recency, frequency and monetary value"
  - "Established direct-marketing practice: recent responders are the most likely to respond again"
tags: ["segmentation", "rfm", "engagement", "list-management", "email-strategy"]
updated: "2026-12"
---

## The Core Idea

The most useful thing you know about a subscriber is when they last did something and how often they do it. Those two facts already sit in your email platform and your store. Sorted properly, they give you five groups that deserve five different treatments, which beats sending one email to everyone and hoping.

## The Baseline

RFM is one of the oldest tools in direct marketing, and Arthur Hughes did much to popularize it in *Strategic Database Marketing*. You rank every customer on three things:

- **Recency:** how long since their last purchase.
- **Frequency:** how many purchases they have made in a period.
- **Monetary value:** how much they have spent.

Mailers learned from tracked response that recency tends to be the strongest predictor of the three: someone who bought last month is far more likely to respond to the next mailing than someone who bought two years ago. Frequency comes next, and monetary value mostly tells you how much attention a customer is worth. Catalog companies used the ranking to decide who got the expensive printed mailing and who did not.

## The Upgrade

RFM has a blind spot for email: it only sees buyers. On many lists the majority have never purchased, so classic RFM gives them all the same score of nothing, and you end up treating a reader who clicked yesterday the same as one who has ignored you for a year.

The fix is to run recency and frequency on **clicks** for non-buyers, and keep purchases for buyers. Clicks are the right signal because recorded opens are unreliable (some mail apps load messages automatically), while a click is a deliberate act. Count replies as clicks if your platform records them.

That gives five segments. The day counts below are starting points for a list mailed about weekly; stretch them if you send less often or sell something bought once a year.

| Segment | Definition | Sending rule |
| --- | --- | --- |
| **New** | Joined in the last 30 days | Welcome sequence only; no broadcasts until it ends |
| **Active** | Clicked in the last 30 days, or 3+ clicks in 90 days | Everything: full frequency and all promotions |
| **Cooling** | Last click 31-90 days ago | Your strongest regular email each month; first and last email of a promotion |
| **Dormant** | No click for 91+ days | No broadcasts; re-engagement emails only |
| **Buyers** | Purchased in the last 12 months | Own lane: usage and repeat offers; excluded from pitches for what they own |

Two rules keep it clean. **Buyers override everything**: a buyer who has stopped clicking is still a buyer, and you track their purchase recency separately. **Every subscriber sits in exactly one segment**, checked in this order: buyers, new, active, cooling, dormant. For someone who has never clicked, count the days from their signup date instead, so a non-buyer who joined 45 days ago and has clicked nothing is cooling, not missing from every filter.

### The movement check

Segment sizes on one day tell you little. Movement tells you whether the program is working. Once a month, record five counts and three flows:

- **Cooling rate:** the share of last month's active segment that is now cooling.
- **Recovery rate:** the share of last month's cooling segment that is active again.
- **Conversion:** how many people moved into buyers.

If the cooling rate rises for two months running, your regular emails are losing people; fix the content or frequency before writing another promotion. If recovery stays near zero, the one regular email the cooling segment still gets is not good enough to win anyone back; pick a different one.

## How to Apply It

1. **Export three fields per subscriber:** signup date, date of last click, and date of last purchase. Add click count over the last 90 days if your platform offers it.
2. **Set your windows.** Use 30 and 90 days if you mail weekly. As a rule of thumb, the active window should cover at least four sends.
3. **Build the five segments** as saved, self-updating filters in your platform, applied in the order buyers, new, active, cooling, dormant.
4. **Check the totals add up** to your full list. If they do not, a filter overlaps or leaves a gap.
5. **Write the sending rule** for each segment in one line and pin it where you schedule emails.
6. **Start a movement log:** a spreadsheet with one row per month holding the five counts and the three flows. On the same day each month, tag every subscriber with their current segment before you count. Next month, the cooling rate is the number carrying last month's active tag who now sit in cooling, divided by everyone who carried that tag.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kettle and Leaf sells loose-leaf tea online and mails 9,000 subscribers every Thursday, plus a promotion most months. Sales per email have been drifting down.

The owner builds the five filters:

| Segment | Subscribers |
| --- | --- |
| Buyers (last 12 months) | 1,400 |
| New | 500 |
| Active | 1,900 |
| Cooling | 1,700 |
| Dormant | 3,500 |

More than a third of the list has not clicked in three months, yet has been receiving every promotion. The new rules: the dormant group stops getting broadcasts and is queued for re-engagement; cooling readers get only the monthly brewing guide (the most-clicked regular email) plus the opening and closing emails of each promotion; buyers move to a lane built around reorder reminders and new harvests.

A typical Thursday send drops from 9,000 emails to 3,300 (1,900 active readers plus 1,400 in the buyer lane), rising to 5,000 in the week the brewing guide goes out. A month later the log shows 310 of the 1,900 active readers slipped to cooling (a cooling rate of about 16 percent), and 190 of the 1,700 cooling readers clicked their way back (about 11 percent). Those two numbers become the baseline. The owner's goal for next quarter is simple: cooling rate down, recovery rate up.

## Common Mistakes

- **Segmenting on opens.** Automatic opens make dead addresses look alive. Use clicks, replies and purchases instead.
- **Creating segments with no rule attached.** A segment that receives the same emails as everyone else is a label. Write the sending rule or delete the segment.
- **Leaving new subscribers in the main broadcast.** They have no history yet, so they look dormant or get hit with a promotion on day two. Hold them in the welcome sequence.
- **Mailing the dormant group harder to wake them up.** More volume to people who ignore you draws complaints. Send less, then run a deliberate re-engagement effort.
- **Reading sizes instead of flows.** A stable active count can hide heavy churn replaced by new signups. Log the movement.

## Action Step

Open your email platform and build one filter: subscribers who joined more than 90 days ago and have not clicked in the last 90 days. Write down the count and what share of your list it is. Then write one sentence stating what that group will and will not receive from next week.

## Quiz

### Q1. A subscriber bought once seven months ago and has not clicked an email in four months. Under the five-segment system, where do they belong?
- [ ] Dormant, because four months without a click is the more recent signal and recency outranks everything
- [x] Buyers, because a purchase in the last 12 months overrides click behavior
- [ ] Cooling, as a compromise between the two signals
- [ ] Active, because buyers always count as engaged

**Why:** Buyers are checked first and get their own lane. Their purchase recency is tracked separately, and their emails focus on usage and repeat offers.

### Q2. Your active segment has held at about 2,000 people for three months, but the cooling rate has risen each month. What does that tell you?
- [ ] The program is healthy, because a stable active count over three months shows readers are staying
- [ ] Your promotions need stronger deadlines
- [ ] The dormant segment should be mailed more often
- [x] Regular emails are losing existing readers, and new signups are hiding the loss

**Why:** A steady count with a rising cooling rate means people are leaving the active group as fast as newcomers enter it, so the regular content or frequency needs fixing first.

### Q3. You send one email a month and sell a product most customers buy once a year. How should you adapt the windows?
- [x] Lengthen them so the active window still covers several sends
- [ ] Keep 30 and 90 days so your numbers match other senders
- [ ] Switch to opens, since clicks will be too rare
- [ ] Drop the cooling segment entirely

**Why:** The windows must fit your sending rhythm and buying cycle. With monthly sends, a 30-day window gives each person only one chance to click, which is too few to judge.
