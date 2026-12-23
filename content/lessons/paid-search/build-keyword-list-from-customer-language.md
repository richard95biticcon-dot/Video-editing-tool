---
id: "paid-search/build-keyword-list-from-customer-language"
title: "Build a Keyword List From Customer Language, Not Tool Suggestions"
track: "paid-search"
module: 2
order: 3
level: "beginner"
summary: "Mine five sources of real customer wording for seed terms, score each candidate on intent, volume and affordability, and launch with a capped, tiered list."
objectives:
  - "Collect seed terms from five sources of real customer language"
  - "Score each candidate keyword on intent, volume and affordability"
  - "Produce a tiered launch list capped to what the budget can actually test"
builds_on:
  - "Established practice: seed-and-expand keyword research with a tool such as Google's Keyword Planner"
tags: ["keyword-research", "voice-of-customer", "keyword-prioritization", "small-budgets", "google-ads"]
updated: "2026-12"
---

## The Core Idea

A keyword tool can only expand what you feed it. Feed it your own vocabulary and it returns hundreds of variations of how *you* describe the product, which is rarely how a customer describes the trouble that sends them searching. Start from their words, then score hard and cut hard, and a small budget lands on the few searches most likely to pay.

## The Baseline

The standard method is seed and expand. You write down a handful of seed terms that describe what you sell, enter them into a research tool such as Google's Keyword Planner, and receive related terms with volume and cost estimates. You then group the results into themes that become ad groups.

This method is sound, and you should keep using the tool for what it does well: showing variations you would not have thought of and giving rough ranges for volume and click cost. Treat those figures as estimates, not forecasts.

## The Upgrade

The baseline has two weak points. The seeds come from inside the business, and nothing in the method tells you when to stop adding keywords. The upgrade fixes both.

### Change where the seeds come from

Before opening any tool, collect phrases from five places where customers speak without your prompting:

| Source | What to look for |
| --- | --- |
| Sales call notes or recordings | The first sentence they use to explain why they called |
| Support tickets and chats | Names they give to features and problems |
| Reviews of you and of competitors | What they say they were looking for before they bought |
| On-site search box logs | Words typed by people already on your site |
| Existing search term reports | Real queries that already triggered an ad and converted |

Copy phrases exactly, misspellings and awkward grammar included. You are looking for the gap between your label and theirs.

### Score every candidate on three factors

Run the customer phrases through the tool to get estimates, then score each candidate from 0 to 2:

| Factor | 0 | 1 | 2 |
| --- | --- | --- | --- |
| **Intent** | Informational | Comparing options | Ready to act |
| **Volume** | Too low for the tool to estimate | Some, but thin | Enough for at least 30 clicks a month in your area |
| **Affordability** | Estimated click cost above break-even | Within 20 percent below break-even | Comfortably below break-even |

Break-even cost per click comes from the lesson Know Your Break-Even Cost Per Click Before You Spend a Dollar. Two rules keep the score honest: **any zero on intent or affordability removes the keyword**, whatever the total, and a zero on volume only demotes it.

### Tier and cap

- **Tier 1 (score 5-6):** launch.
- **Tier 2 (score 4):** hold in reserve; add when Tier 1 is profitable.
- **Tier 3 (score 3 or less):** park.

Then apply the cap, which is the deliberate part:

```
Launch cap = monthly budget / (estimated cost per click x 30)
```

The reasoning: a keyword that cannot gather around 30 clicks in a month will not tell you anything, so each launch keyword needs funding for that many. If the cap is 8 and Tier 1 holds 14, launch the top 8 by score and move the rest to Tier 2. The 30 is a working floor, not a statistical guarantee; raise it if your conversion rate is low.

## How to Apply It

1. **Spend 30 minutes harvesting.** Open each of the five sources and paste at least 25 verbatim phrases into a sheet.
2. **Highlight phrases that describe a problem, a desired result or a product type.** Ignore compliments and complaints about delivery.
3. **Enter the highlighted phrases as seeds** in your keyword tool and add its closest variations to the sheet.
4. **Score each candidate** on intent, volume and affordability. Delete anything with a zero on intent or affordability.
5. **Sort into tiers, calculate the launch cap and cut** Tier 1 down to it.
6. **Save Tiers 2 and 3 in the same sheet** with the date, so expansion later is a decision rather than a new project.

## Worked Example

*Hypothetical business; numbers are illustrative.* Pawbook sells appointment software to independent dog groomers at $49 a month. The founder's seeds were "pet grooming software", "grooming salon management system" and "grooming CRM". The tool returned 300 related terms, most with estimated clicks above the $4.20 break-even.

The harvest tells a different story. On twelve demo calls, nobody said "management system". They said:

- "I need something to stop no-shows"
- "an app for booking dog grooming appointments"
- "text reminders for my grooming clients"
- "I'm still using a paper diary"

Reviews of a competitor repeat one phrase: "online booking for groomers".

Scored: "dog grooming booking app" gets intent 2, volume 2, affordability 2. "Appointment reminder texts for groomers" gets 2, 1, 2. "Grooming salon management system" gets 2, 1, 0, because the estimated click cost is above break-even, so it is removed despite sounding like the perfect fit. "How to reduce no-shows grooming" scores 0 on intent and goes to the blog list.

Budget is $900 a month and Tier 1 clicks are estimated around $3. Launch cap: 900 / (3 x 30) = 10. Tier 1 has 13 keywords, so 10 launch and 3 wait.

The harvest also changes the ad. The headline moves from "All-In-One Grooming Software" to language from the calls: "Stop No-Shows With Automatic Text Reminders."

## Common Mistakes

- **Tidying up customer phrases.** The clumsy wording is the data. Keep it verbatim.
- **Launching everything that scores well.** Fifty keywords on a small budget means each gets a handful of clicks and none gives an answer. Respect the cap.
- **Believing tool estimates to the dollar.** They are ranges. Re-score after two weeks using your own click costs.
- **Throwing away low-volume customer phrases.** Demote them, do not delete them. A phrase the tool cannot estimate may still match real searches.
- **Harvesting once.** New calls and tickets arrive every week. Add ten phrases a month to the sheet.

## Action Step

Open your three most recent sales conversations or support threads and copy out every phrase the customer used to describe what they wanted, exactly as written. Put your current keyword list beside it and mark each customer phrase that has no matching keyword. Those marks are your new seeds.

## Quiz

### Q1. A candidate keyword scores 2 on intent, 2 on volume and 0 on affordability. What should you do with it?
- [ ] Launch it, because a total of 4 is a decent score
- [x] Remove it from the launch list, because a zero on affordability disqualifies it
- [ ] Launch it at a high bid to win the volume
- [ ] Put it in Tier 1 and lower the bid to one cent

**Why:** A keyword you cannot afford loses money on every click regardless of intent or volume, so a zero there overrides the total.

### Q2. Your budget is $600 a month and estimated click cost is $2. Tier 1 contains 22 keywords. How many should you launch?
- [ ] All 22, to gather data across the widest range
- [ ] 5, because fewer is always better
- [ ] 20, leaving a small reserve
- [x] 10, the top-scoring ones, with the rest held in Tier 2

**Why:** The cap is 600 / (2 x 30) = 10. Beyond that, each keyword receives too few clicks to show whether it works.

### Q3. Your tool suggests "enterprise resource scheduling platform" while customers on calls keep saying "staff rota app". Both have search volume. Which is the better seed, and why?
- [x] The customer phrase, because it reflects the words buyers actually type when they feel the problem
- [ ] The tool phrase, because it sounds more professional
- [ ] The tool phrase, because tools have more data than a few calls
- [ ] Neither, because seeds should come only from competitor ads

**Why:** The tool expands whatever it is given. Seeds taken from customer speech steer that expansion toward the vocabulary of real buyers.
