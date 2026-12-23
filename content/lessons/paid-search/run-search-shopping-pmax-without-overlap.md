---
id: "paid-search/run-search-shopping-pmax-without-overlap"
title: "Run Search, Shopping and Performance Max Together Without Paying Twice"
track: "paid-search"
module: 7
order: 5
level: "advanced"
summary: "Give every slice of demand one owning campaign with a role map, enforce it with exclusions, and use an uplift test to see whether automation adds profit."
objectives:
  - "Write a campaign role map that assigns brand, high-intent non-brand and each product group to one owner"
  - "Choose the exclusions and settings that make the role map hold in practice"
  - "Calculate incremental profit from an uplift experiment and decide whether an automated campaign stays"
builds_on:
  - "Google Ads guidance promoted as the Power Pair: running Search campaigns alongside Performance Max"
  - "Established experimentation practice: comparing a treatment group against a holdout to measure incremental effect"
tags: ["performance-max", "campaign-structure", "incrementality", "cannibalization", "account-strategy"]
updated: "2026-12"
---

## The Core Idea

When several campaign types can answer the same search, a sale gets credited to whichever one served the ad. Adding a campaign can therefore raise that campaign's numbers without raising the account's. The only honest test of a new campaign is whether the whole business sold more, at a profit, than it would have without it.

## The Baseline

Google promoted a pairing it called the Power Pair: Search campaigns, typically using broad match with automated bidding, run alongside Performance Max. Its branding and the recommended line-up have since been updated, but the core advice of running keyword-led Search beside automated cross-channel campaigns remains. The reasoning is that the two cover different ground. Search answers queries you can name with keywords. Performance Max reaches people across video, display, maps, email and Shopping surfaces, and picks up queries you never listed.

The guidance is reasonable as far as it goes. Stores often add a third element, a standard Shopping campaign, for products they want direct control over.

What the guidance leaves open is who owns what. The platform has rules for which campaign serves when more than one is eligible. Those rules have been revised more than once, and they do not reflect your intentions. Left alone, the campaigns compete for the easiest conversions, and each reports a pleasing return on the same pool of buyers.

## The Upgrade

Three additions: a role map, the enforcement that makes it real, and a test.

### 1. The campaign role map

Every slice of demand gets exactly one owner and a reason.

| Demand slice | Owner | Why this owner |
| --- | --- | --- |
| Brand searches | Brand Search campaign | Cheapest clicks, tightest message control, reported separately |
| High-intent non-brand searches you can name | Non-brand Search campaign | You choose the ad and landing page for each search |
| Hero products | Standard Shopping or a dedicated product campaign | Direct control over targets for products that carry profit |
| Remaining catalog | Performance Max | Automation suits many products with little data each |
| Demand you cannot name in advance | Performance Max | Reach beyond keywords and across surfaces |

If you cannot fill in the "why" for a row, that campaign has no role yet.

### 2. Enforcement

A map with no exclusions is a wish. Each boundary needs a mechanism:

- **Brand:** brand exclusions on Performance Max; brand terms as negatives in non-brand Search.
- **Named searches:** the queries exist as keywords in Search, and that campaign is not limited by budget. A Search campaign that runs out of money at noon hands its queries to something else.
- **Products:** each product is eligible in one campaign only, controlled through product groups or feed labels.

### 3. The uplift experiment

Compare the account with the automated campaign against the account without it. Use the platform's experiment tools for a split where they are offered. Otherwise run a geographic holdout: switch the campaign off in a set of regions matched on past sales and leave it on in the rest. Run for at least four weeks, longer if your purchase cycle is long.

Measure with your own order data, across all campaigns:

```text
Incremental revenue = revenue with campaign - revenue without
Incremental spend   = total ad spend with - total ad spend without
Incremental profit  = (incremental revenue x gross margin) - incremental spend

Keep the campaign if incremental profit is positive
AND incremental spend / incremental new customers <= what you can pay for one.
If it fails: tighten the role map and retest before removing it.
```

Total profit and new customers across the account are the blended measures that settle it. Campaign-level return is not evidence here; it is the thing being tested.

## How to Apply It

1. **List your demand slices**: brand terms, your named non-brand searches, hero products, the rest of the catalog.
2. **Fill in the role map**, one owner per row, with the reason.
3. **Add the enforcing exclusions** and confirm each product sits in one campaign.
4. **Check impression share lost to budget** on the Search campaigns that own named queries, and fund them first.
5. **Record a baseline**: total ad spend, total orders, gross profit and new customers from your store data.
6. **Design the uplift test**: experiment tool or matched regions, primary metric incremental profit, duration fixed in advance.
7. **Run it without other major changes**, apply the formula, and act on the result.

## Worked Example

*Hypothetical business; numbers are illustrative.* Lumen & Oak sells lighting fixtures online at a 45 percent gross margin. It runs Search and standard Shopping, and added Performance Max three months ago. The new campaign reports a return of 6.0, the best in the account. Yet total store revenue has barely moved.

The owner runs a four-week split.

| | Without Performance Max | With Performance Max |
| --- | --- | --- |
| Total ad spend | $7,000 | $9,500 |
| Total revenue | $35,000 | $39,000 |

Inside the "with" arm, Performance Max spent $4,000 and claimed $24,000 of revenue, while Search and Shopping spending fell to $5,500. Most of what it claimed had simply moved over from the other campaigns.

Incremental revenue is $4,000 on $2,500 of incremental spend. At a 45 percent margin that is $1,800 of gross profit, so the campaign lost $700 over the period while reporting a return of 6.0.

Following the rule, the owner tightens the map before removing anything. Brand is excluded from Performance Max. The twelve hero pendant lights become eligible in standard Shopping only. The Search campaign, which had been capped by budget, is funded fully.

The retest: the "with" arm spends $8,600 and earns $42,000 against the same $7,000 and $35,000. Incremental revenue of $7,000 yields $3,150 of gross profit on $1,600 of extra spend: a gain of $1,550. Performance Max now reports a return near 3.4, a lower figure that describes a better campaign, and it stays.

## Common Mistakes

- **Reading campaign return as proof of value.** Credit moves between campaigns. Judge the account total from store data.
- **Relying on the platform's priority rules.** They change and serve its auction, not your plan. Enforce ownership with exclusions.
- **Underfunding the campaigns you control.** A capped Search campaign leaks its best queries. Fund owners of named demand first.
- **Running the test during a sale or a site redesign.** The result becomes unreadable. Pick a quiet period and freeze other changes.
- **Removing the campaign after one failed test.** Overlap is often the cause. Tighten roles, retest, then decide.

## Action Step

Draw the five-row role map for your account. For each row write the owning campaign, the reason and the exclusion that enforces it. Put a mark beside every row where the exclusion does not yet exist; that list is this week's work.

## Quiz

### Q1. After adding Performance Max, its reported return is 7.0, Search conversions fell by a third, and total store orders are flat. What is the most reasonable reading?
- [ ] Search has stopped working and should be paused
- [x] Sales were probably reassigned between campaigns, so an uplift test is needed before judging
- [ ] Performance Max is clearly the best campaign and should get the whole budget
- [ ] Tracking must be broken in the Search campaign

**Why:** Flat totals with shifting credit is the signature of cannibalization, and only an account-level test can show whether anything was added.

### Q2. An uplift test shows incremental revenue of $10,000 on incremental spend of $4,500. Gross margin is 40 percent. What does the decision rule say?
- [ ] Keep it, because revenue rose by more than spend
- [ ] Keep it, because the incremental return is above 2.0
- [ ] The test is inconclusive at this size
- [x] It fails: incremental gross profit is $4,000, less than the $4,500 spent, so tighten roles and retest

**Why:** $10,000 at a 40 percent margin is $4,000 of gross profit, which does not cover $4,500 of added spend.

### Q3. Your non-brand Search campaign owns "smart thermostat installation" but loses much of its impression share to budget each afternoon. What should you fix first?
- [x] Fund that Search campaign so it can serve the queries it owns all day
- [ ] Add the query as a search theme in Performance Max
- [ ] Remove the keyword from Search to avoid overlap
- [ ] Lower the Performance Max target so it wins the query more often

**Why:** An owner that runs out of budget cannot hold its queries, so they fall to other campaigns regardless of the role map.
