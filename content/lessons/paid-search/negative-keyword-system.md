---
id: "paid-search/negative-keyword-system"
title: "Build a Negative Keyword System That Stops Waste Before It Starts"
track: "paid-search"
module: 2
order: 5
level: "beginner"
summary: "Set up negatives in three tiers, load a starter list before launch, and run a conflict check so no new negative blocks a search that already converts."
objectives:
  - "Place negative keywords at the shared-list, campaign and ad-group level according to their job"
  - "Build a pre-launch starter list of universal exclusions for your category"
  - "Run a conflict check before adding any negative so converting searches stay eligible"
builds_on:
  - "Brad Geddes — Advanced Google AdWords: negative keywords define the searches you refuse to pay for"
tags: ["negative-keywords", "wasted-spend", "account-hygiene", "search-terms", "google-ads"]
updated: "2026-12"
---

## The Core Idea

Most advertisers add negative keywords the way people mop a floor under a leak: after the money is already on the ground. A negative keyword system does the opposite. It decides in advance which kinds of search you will never pay for, puts each exclusion at the level of the account where it belongs, and checks every new one so it cannot quietly switch off a search that is earning.

## The Baseline

In *Advanced Google AdWords*, Brad Geddes treats negative keywords as a structural part of an account rather than a clean-up chore. The point is that your targeting is defined from two sides: the keywords say which searches you want, and the negatives say which searches you refuse. An account with careful keywords and no negatives has only drawn half its boundary.

The mechanics are worth stating plainly. A negative keyword stops your ad from showing when the search contains it. Negatives come in broad, phrase and exact forms, and they are matched more literally than positive keywords: the platform does not generally stretch a negative to cover synonyms or related ideas. Blocking "cheap" does not block "budget" or "low cost". You have to list what you mean.

## The Upgrade

The principle tells you negatives matter. By itself it is not yet a routine: where each negative goes, what to start with, and how to avoid the opposite failure of blocking good traffic. Three parts turn it into one.

### Part 1: Three tiers, three jobs

| Tier | Where it lives | Job | Typical entries |
| --- | --- | --- | --- |
| **1. Universal** | A shared list applied to every search campaign | Block searches no campaign should ever buy | jobs, free, DIY, definitions |
| **2. Intent filter** | Campaign level | Keep each campaign to the intent it was built for | brand terms in non-brand campaigns; "used" in a new-products campaign |
| **3. Router** | Ad group level | Send a search to the ad group with the best-fitting ad | "kids" as a negative in the adults ad group |

Tier 3 does not reduce traffic. It only decides which of your own ads answers. That is why it sits at ad group level: applied higher up, the same word would block the search entirely.

### Part 2: A starter list before the first click

Review these categories and keep the ones that are true for your business. Never paste a list without reading it.

```
JOB SEEKERS    jobs, job, career, careers, salary, hiring, vacancy, internship, resume
FREE SEEKERS   free, torrent, crack, pirated
DO IT YOURSELF how to, diy, tutorial, template, homemade
LEARNERS       definition, meaning, what is, course, certification, pdf, wikipedia
WRONG BUYER    used, second hand, wholesale, rental (keep only if untrue for you)
SUPPORT        login, sign in, customer service, phone number, complaints, refund
```

Each line is a judgment call. A business that offers a free trial should not block "free". A training company should not block "course".

### Part 3: The conflict check

Before any negative goes in, run three tests:

1. **Keyword test.** Search your active keyword list for the word. If a keyword contains it, the negative will block that keyword.
2. **History test.** Open your search terms report, the platform's list of the actual searches that triggered your ads, for the longest period available, and filter it to terms containing the word. If any of them converted, stop.
3. **Narrowest-form test.** If either test finds a conflict, do not abandon the negative. Narrow it: use a phrase or exact negative for the specific bad query, or move it down a tier so it applies to one campaign only.

The decision rule: **add a negative as broad only when both tests come back clean; otherwise use the narrowest form that removes the waste.**

## How to Apply It

1. **Create one shared negative list** named "Universal" and apply it to every search campaign.
2. **Read the starter categories line by line,** delete what does not apply, and add the rest to the list.
3. **Write one sentence per campaign** stating the intent it serves, then add campaign-level negatives for anything outside that sentence.
4. **Where two ad groups could match the same search,** add ad-group negatives so each search has one home.
5. **Each week, sort the search terms report by cost.** For every unwanted term, find the single word or phrase that makes it unwanted, run the conflict check, and add it at the right tier.
6. **Keep a log** with date, negative, tier and reason, so a later drop in volume can be traced.

## Worked Example

*Hypothetical business; numbers are illustrative.* Lingua Table sells live online Spanish lessons for adults at $180 a month, with two campaigns: Beginner Spanish and Business Spanish. Spend is $2,400 a month. A review of last month's search terms shows about $610 going to searches such as "spanish teacher jobs", "free spanish worksheets pdf", "spanish for kids" and "language app login".

**Tier 1.** The owner builds the Universal list. Job and support terms go in unchanged. So do "kids" and "children": Lingua Table teaches adults only, so no campaign should buy those searches. On the free line she pauses: Lingua Table offers a free trial lesson. The history test shows "free spanish trial lesson" converted four times. So "free" is not added as a broad negative. Instead she adds the phrase negatives "free worksheets", "free pdf" and "free app".

**Tier 2.** The Beginner campaign gets "business" and "corporate" as negatives, so those searches reach the Business campaign's ad.

**Tier 3.** Inside Beginner, the ad groups "Spanish lessons online" and "Spanish tutor" overlap. "Tutor" becomes a negative in the lessons group so tutor searches see the one-to-one ad.

A final conflict check catches a problem: she had planned to add "course" from the learners line, but "online spanish course" is an active keyword. It comes off the list.

## Common Mistakes

- **Adding whole search terms as exact negatives.** You block one query and miss its fifty siblings. Extract the offending word and block that, after the conflict check.
- **Copying a giant list from the internet.** Somebody else's exclusions may be your customers. Read every entry.
- **Putting router negatives at campaign level.** That removes the search instead of redirecting it.
- **Expecting negatives to cover synonyms.** List the variations you mean.
- **Never auditing the list.** Offers change. A negative added two years ago may be blocking what you sell today. Review the log twice a year.

## Action Step

Create a shared list called "Universal". Go through the six starter categories, strike every word that describes something you do sell or offer, run the keyword test on the rest, and add the survivors. Apply the list to all search campaigns and note today's date in a log.

## Quiz

### Q1. A software company with a 14-day free trial sees wasted spend on "free invoice template download". What is the best negative to add?
- [ ] "free" as a broad negative in the shared list
- [ ] The full query as an exact negative only
- [ ] No negative, because free searchers sometimes convert
- [x] "template" and "download" after a conflict check, leaving "free" unblocked

**Why:** Blocking "free" would cut off trial searches that convert. The words that actually mark the unwanted intent are "template" and "download".

### Q2. A shoe retailer has ad groups for men's and women's running shoes, and men's searches keep triggering the women's ad. Where does the negative "mens" belong?
- [x] At ad group level in the women's ad group
- [ ] In the shared universal list
- [ ] At campaign level for the whole running campaign
- [ ] Nowhere; negatives cannot fix this

**Why:** This is a routing job. An ad-group negative redirects the search to the better ad, while a higher tier would block a search the store wants.

### Q3. You are about to add "rental" to your universal list. The history test shows two conversions from "equipment rental with purchase option". What should you do?
- [ ] Add it anyway, because two conversions is too few to matter
- [x] Hold the broad negative and use a narrower form instead
- [ ] Remove all negatives from the account to be safe
- [ ] Add it and raise bids on other keywords to compensate

**Why:** The conflict check found converting searches, so the rule calls for the narrowest negative that removes the waste without touching them.
