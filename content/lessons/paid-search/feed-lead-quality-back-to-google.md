---
id: "paid-search/feed-lead-quality-back-to-google"
title: "Feed Lead Quality Back to Google So It Stops Finding Junk Leads"
track: "paid-search"
module: 5
order: 4
level: "intermediate"
summary: "Value each pipeline stage, pick the deepest stage that is both frequent and fast enough to bid on, and send it back to the ad platform so bidding chases buyers rather than form fills."
objectives:
  - "Build a stage value ladder that prices a lead, qualified lead, opportunity and sale"
  - "Choose which pipeline stage to optimize toward using its monthly volume and its delay"
  - "Judge the feedback loop by lead-to-qualified rate and cost per qualified lead by campaign"
builds_on:
  - "Established lead generation practice, supported by Google Ads offline conversion imports: upload what happened to each lead after the form or call"
tags: ["lead-generation", "offline-conversions", "lead-quality", "automated-bidding", "crm"]
updated: "2026-12"
---

## The Core Idea

For a lead generation business, the ad platform sees the form fill and nothing after it. A student researching a school project and a buyer with budget look identical at that moment, and the student is cheaper to find. Unless you report back which leads turned into something, bidding will steadily drift toward whoever fills in forms most readily. Closing that loop is how you stop it.

## The Baseline

The established practice is the **offline conversion import**. When someone clicks an ad, the platform attaches a click identifier to the visit. You capture it in a hidden field on your form and store it against the lead in your customer relationship management system (CRM). Later, when sales marks that lead as qualified or won, you send the identifier, the outcome and its date back to the platform, by scheduled upload or a direct CRM connection. Google Ads also supports matching on hashed contact details the lead gave you, which helps when the click identifier is lost.

## The Upgrade

The practice says to send outcomes back. It does not say which outcome, what each is worth, or how you will know it helped.

### 1. The stage value ladder

Value each stage at its chance of becoming a sale, multiplied by what a sale is worth to you in gross profit:

```
Stage value = probability this stage closes x gross profit per sale
```

Use your own pipeline history for the probabilities.

### 2. The stage selection rule

Deeper stages are truer and rarer and slower. Bidding needs enough events, soon enough, to connect them to the clicks that caused them. Pick the **deepest stage that passes both tests**:

| Test | Threshold | Why |
| --- | --- | --- |
| **Volume** | Roughly 30 or more per month in the campaign or shared bidding group | Fewer and the system is learning from noise |
| **Delay** | Usually known within about two to three weeks of the click | Slower and feedback arrives too late to steer bids, and may fall outside the import window |

Both thresholds are rules of thumb, not platform law. If the sale fails either test, step up one rung. Keep importing the deeper stages as observe-only actions so you can still report on them.

If a rung just misses on volume, combine campaigns under one shared bidding strategy before giving up on it.

### 3. Defenses against spam and duplicates

Feeding back junk as if it were real teaches the wrong lesson faster.

- **Deduplicate before upload** on email or phone. One person, one lead.
- **Never upload a spam lead as a conversion.** Where the platform allows adjustments, retract the original.
- **Filter at the form:** a honeypot field (a hidden field humans cannot see and bots fill in), validation of email and phone format, and a required field a real buyer can answer easily.
- **Define "qualified" in writing** with two or three objective criteria, so the label means the same thing whichever salesperson applies it.

Handle lead data lawfully: collect consent where required and send hashed details only as your privacy notice permits. Rules differ by country, and this is not legal advice.

### 4. The metrics that show it is working

Track two numbers by campaign, monthly:

```
Lead-to-qualified rate = qualified leads / total leads
Cost per qualified lead = spend / qualified leads
```

Expect raw lead volume to fall and cost per raw lead to rise. That is the system declining cheap junk. The loop is working if the lead-to-qualified rate climbs and cost per qualified lead holds or drops. If neither has moved after two full sales cycles, check that outcomes are matching to clicks, then whether your definition of qualified is too loose.

## How to Apply It

1. Confirm the click identifier is captured on every form and stored on the lead record. Submit a test lead from an ad click and find it in the CRM.
2. Write down the stages and the definition of each. Pull twelve months of history for stage-to-sale probabilities and typical days from click to each stage.
3. Build the ladder: stage, probability, value, monthly volume, typical delay.
4. Apply the selection rule and name the stage to optimize toward.
5. Create a conversion action per stage. Mark the chosen stage as the one bidding optimizes for; mark the others observe-only.
6. Set up the scheduled upload or CRM connection, with deduplication and spam exclusion ahead of it.
7. Record the baseline lead-to-qualified rate and cost per qualified lead for each campaign, then switch bidding to the new action.

## Worked Example

*Hypothetical business; numbers are illustrative.* Halden Solar installs rooftop systems for warehouses and factories. Gross profit per installation averages $18,000. The account optimizes for form fills and produces 150 leads a month, most of them homeowners and students.

| Stage | Closes at | Value | Monthly volume | Typical delay |
| --- | --- | --- | --- | --- |
| Lead (form fill) | 2% | $360 | 150 | Same day |
| Qualified (commercial roof, owner or long lease, call held) | 10% | $1,800 | 34 | 4 days |
| Opportunity (site survey done, proposal sent) | 30% | $5,400 | 11 | 5 weeks |
| Sale | 100% | $18,000 | 3 | 4 months |

Sale and opportunity fail both tests. Qualified passes: 34 a month, known within a week. Halden optimizes toward qualified leads at $1,800 each and imports opportunities and sales as observe-only.

Before switching, the team adds a required "building type" field, a honeypot, and a rule that a lead is qualified only when all three written criteria are ticked.

Baseline on the main non-brand campaign: $9,000 spend, 110 leads, 20 qualified. That is an 18 percent lead-to-qualified rate and $450 per qualified lead. Three months later the same spend brings 70 leads, of which 26 are qualified: 37 percent and about $346. Cost per raw lead rose from $82 to $129, which would look like failure on the old dashboard.

## Common Mistakes

- **Optimizing for closed sales with three a month.** The signal is true and far too thin. Step up the ladder to a stage with volume.
- **Judging by cost per lead after the switch.** It is supposed to rise. Watch cost per qualified lead.
- **Letting "qualified" mean whatever a rep feels.** Write objective criteria, or the label carries no information.
- **Sending every stage as a bidding goal at full value.** One lead then counts several times. One stage steers; the rest are observed.

## Action Step

Draw the five-column ladder for your own pipeline: stage, close probability, value, monthly volume, typical delay. Fill it from your CRM or, failing that, your best honest estimate marked as such. Circle the deepest stage with about 30 a month known within three weeks. That is your optimization target; write the two or three criteria that define it.

## Quiz

### Q1. Your sales average 6 a month and take 90 days to close. Opportunities average 40 a month and are known in 10 days. Which stage should bidding optimize toward?
- [ ] Sales, because a closed deal is the only outcome that truly counts
- [ ] Form fills, because they have the most volume
- [x] Opportunities, the deepest stage that passes both tests
- [ ] All stages equally, so nothing is lost

**Why:** Sales fail on both volume and delay. Opportunities are the deepest stage with enough events arriving fast enough to guide bids.

### Q2. Two months after you start importing qualified leads, lead volume is down 30 percent and cost per lead is up. Lead-to-qualified rate rose from 20 to 35 percent. How do you read this?
- [ ] The import has broken the campaign and should be reversed
- [ ] Competitors have entered the auction
- [ ] The landing page needs a redesign
- [x] The loop is working; check that cost per qualified lead held or fell

**Why:** Fewer, costlier raw leads with a sharply higher qualified share is the expected pattern when bidding stops buying junk.

### Q3. A deal closes at 25 percent once a proposal is sent, and gross profit per sale is $8,000. What value belongs on the "proposal sent" stage?
- [x] $2,000
- [ ] $8,000
- [ ] $200
- [ ] $32,000

**Why:** Stage value is probability of closing times gross profit per sale: 0.25 x $8,000.
