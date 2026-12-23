---
id: "paid-search/choose-campaign-type-search-shopping-pmax"
title: "Choose the Right Campaign Type: Search, Shopping or Performance Max"
track: "paid-search"
module: 1
order: 4
level: "beginner"
summary: "Pick your first campaign type from three facts you already know about your business, and set the triggers that tell you when to add the next one."
objectives:
  - "Describe what you control and what you hand over in Search, Shopping and Performance Max campaigns"
  - "Use a decision matrix to select the campaign type to launch first"
  - "Name the graduation trigger that justifies adding a more automated campaign type"
builds_on:
  - "Established practice, following Google Ads documentation: campaign types trade advertiser control for automated reach"
tags: ["paid-search", "campaign-types", "performance-max", "shopping-ads", "account-setup"]
updated: "2026-12"
---

## The Core Idea

Every campaign type is a trade between control and automated reach. The more a campaign decides for you, the more it depends on your conversion data to decide well. So the right first campaign is the one whose appetite for data matches the data you have, and you add automation when you can steer it, not on day one because the setup screen suggests it.

## The Baseline

Google Ads offers several campaign types. Three matter most for people who sell through search results, and the documentation describes them along a line from most control to most automation. Platform features change, so hold on to the trade-off more than the details.

| Campaign type | What you choose | What the system chooses | Where ads appear |
| --- | --- | --- | --- |
| **Search** | Keywords, ad text, landing pages, exclusions | Which eligible searches to enter and what to bid, if you use automated bidding | Text ads on search results |
| **Shopping** (standard) | Product feed, product groupings, exclusions | Which searches match each product, from the feed data | Product listings with image and price |
| **Performance Max** | Goals, assets, feed, signals, a limited set of exclusions | Searches, placements, formats and bids across Google's inventory | Search, Shopping, video, display and more from one campaign |

Two terms first. A **product feed** is the data file a store sends the platform, listing each product with its title, price, image and stock. A **conversion** is the action you count as a result, such as an order or an enquiry.

Search needs no product feed and suits any business. Shopping exists only for stores with a product feed. Performance Max can serve both, but for a store it leans heavily on the feed, and for a lead business it leans on whatever you count as a conversion.

## The Upgrade

A list of options is not a launch decision, and the platform's own setup flow tends to steer newcomers toward the most automated choice. The fix is a matrix built on three facts you already know.

**Fact 1: lead generation or e-commerce?** A store has order values and a feed. A lead business has form fills and calls whose true value is only known later.

**Fact 2: monthly conversions from ads.** Automated systems learn from conversions. As a working threshold, not a platform rule, treat fewer than about 30 a month as low volume.

**Fact 3: can you trust your tracking?** Trustworthy means platform conversions roughly reconcile with real orders or real leads, with no double counting and no junk actions counted as goals.

### The decision matrix

| Business | Tracking | Monthly conversions | Start with | Graduation trigger |
| --- | --- | --- | --- | --- |
| Either | Not trusted | Any | Search on a short list of high-intent keywords, with click-based bidding and a bid cap | Tracking reconciles with real results for a full month |
| Lead generation | Trusted | Under about 30 | Search only | Volume passes the threshold for two months running |
| Lead generation | Trusted | About 30 or more | Search with conversion-based bidding | Add Performance Max as a test only once lead quality is sent back to the platform |
| E-commerce | Trusted | Under about 30 | Standard Shopping plus Search on your best non-brand terms | Volume passes the threshold with order values recorded |
| E-commerce | Trusted | About 30 or more | Shopping and Search, then a Performance Max test on part of the catalog | Keep the test only if total orders rise, not just the test campaign's |

Click-based bidding means you pay for clicks up to a cap you set. Conversion-based bidding lets the system set each bid to win the conversions you count.

Two reasons sit behind the rows. First, automation amplifies whatever you measure: with broken tracking, a goal-driven campaign efficiently buys the wrong thing. Second, a lead form is easy to fill and hard to value, so an automated campaign told to find leads will find the cheapest ones unless it also learns which leads became customers.

The module on Shopping, Feeds and Performance Max covers setup and guardrails, including the lesson Set Up Performance Max With Guardrails Instead of Blind Trust.

## How to Apply It

1. **Write down the three facts.** Business model, conversions from ads in the last 30 days, and tracking trusted or not.
2. **Test the tracking claim.** Compare last month's platform conversions with orders or leads in your own records. A large gap means not trusted.
3. **Find your row** and launch only the campaign type in the Start with column.
4. **Copy the graduation trigger** into a note with today's date.
5. **Review monthly.** When the trigger is met, add the next campaign type as a test with its own budget, leaving the existing campaign running.
6. **Judge the addition on the whole account:** total orders or qualified leads and total cost, before and after.

## Worked Example

*Hypothetical business; numbers are illustrative.* Saltmarsh Cycle Parts is an online store selling components for gravel bikes, about 400 products. The owner opens an ads account and the setup flow proposes a single Performance Max campaign.

Her three facts: e-commerce; no ad conversions yet, with about 45 orders a month from all sources; tracking unknown. She checks. The store's test purchase fires the purchase tag twice, once on the confirmation page and once from an app plugin. Tracking is not trusted.

Row one applies. She fixes the duplicate tag, then launches a Search campaign on twelve high-intent phrases such as specific drivetrain part names, with click-based bidding and a cap.

After a month, platform purchases match store orders within a couple. She moves to the low-volume e-commerce row and adds standard Shopping, since her feed is already approved.

Four months in, ads produce 38 orders a month with order values recorded. That meets the trigger. She tests Performance Max on one category, wheels and tyres, with its own budget, and keeps Search and Shopping running for everything else. Her test is whether total store orders for that category rise, not how good the new campaign's own numbers look.

## Common Mistakes

- **Starting with the most automated campaign because it was the default.** Start where your data supports the decisions being made for you.
- **Counting page views or button clicks as conversions to reach the threshold.** That teaches the system to buy clicks on buttons. Only count results you would pay for.
- **Replacing a working campaign with the new type.** Add it as a test alongside, so you can compare.
- **Judging the new campaign on its own reported return.** Automated campaigns can claim sales the old ones would have won. Check the account total.
- **Running lead generation through Performance Max without quality feedback.** Expect volume without value. Wait until sales outcomes flow back.

## Action Step

Write your three facts on one line, then pull last month's conversions from the ad platform and the matching count from your order system or lead inbox. Put the two numbers side by side, circle your row in the matrix, and write its graduation trigger at the top of your account notes.

## Quiz

### Q1. A consultancy gets about 12 enquiry forms a month from ads and has confirmed its tracking matches its inbox. Which campaign should it run?
- [ ] Performance Max, to find more enquiries across every channel
- [x] Search only, on high-intent keywords
- [ ] Standard Shopping, with a feed of its services
- [ ] Search and Performance Max together from the start

**Why:** It is lead generation with trusted tracking and low volume, so the matrix says Search only. There is too little data to steer a goal-driven campaign, and Shopping needs a product feed.

### Q2. A store discovers that every purchase is being recorded twice. It has plenty of orders. What should it do before anything else?
- [ ] Launch Performance Max, since the volume is high enough
- [ ] Halve its reported conversions in a spreadsheet and carry on
- [ ] Switch every campaign to target a return on ad spend
- [x] Fix the tracking before trusting any automated campaign

**Why:** Untrusted tracking overrides volume. Automated campaigns optimize toward whatever is recorded, so the data must be right first.

### Q3. You add Performance Max as a test. After six weeks its own reported return is excellent, but total orders across the account are flat and Search orders have fallen. What does that suggest?
- [x] The new campaign is mostly claiming sales the account already won
- [ ] The test succeeded, so Search should be paused and its budget moved across
- [ ] The tracking has broken again
- [ ] The budget for the new campaign should be doubled

**Why:** The graduation test is the account total. A strong campaign figure with flat total orders means sales were reassigned, not added.
