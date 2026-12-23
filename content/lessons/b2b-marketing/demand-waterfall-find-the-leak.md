---
id: "b2b-marketing/demand-waterfall-find-the-leak"
title: "The Demand Waterfall: Read Your Funnel Stage by Stage and Find the Leak"
track: "b2b-marketing"
module: 7
order: 1
level: "intermediate"
summary: "Lay your funnel out in defined stages, follow one cohort of leads to its real outcome, and name the single stage that is costing you the most deals."
objectives:
  - "Define funnel stages with entry criteria and calculate stage conversion by cohort instead of by calendar month"
  - "Use a symptom-to-cause table to turn a weak stage conversion into a specific thing to check"
  - "Spot when the marketing-qualified stage is inflated by activity scoring rather than buying intent"
builds_on:
  - "SiriusDecisions — the Demand Waterfall: shared funnel stages from inquiry to closed deal, measured at each handoff"
tags: ["demand-waterfall", "funnel-metrics", "cohort-analysis", "pipeline", "lead-qualification"]
updated: "2026-12"
---

## The Core Idea

A funnel is only useful when every stage means the same thing to everyone and the conversion between stages is calculated on the same group of leads. Most B2B dashboards break the second condition: they divide this month's deals by this month's leads, although those deals came from leads created months earlier. Follow one cohort from start to finish and the real leak shows itself.

## The Baseline

SiriusDecisions, the research firm later bought by Forrester, gave B2B teams a common vocabulary with its Demand Waterfall. In its original and best-known form, a contact moves through five stages:

- **Inquiry:** someone responds to marketing in any way.
- **Marketing-qualified lead (MQL):** marketing judges the contact worth passing to sales.
- **Sales-accepted lead (SAL):** sales agrees to work it.
- **Sales-qualified lead (SQL):** sales confirms a real opportunity.
- **Closed-won:** the deal is signed.

The value of the model is the handoffs. Each one has a conversion rate, and a low rate points at a specific piece of work between two teams instead of a general feeling that "the funnel is not working".

## The Upgrade

The waterfall says what to measure. Three additions make the measurement trustworthy.

### 1. Calculate by cohort, never by snapshot

A **cohort** is every lead created in one period, followed until it wins, loses or goes quiet. A snapshot instead compares counts from the same calendar month. With a four-month cycle, a snapshot compares today's leads with deals that started four months ago. Raise lead volume and snapshot conversion falls, even if nothing got worse. Cut lead volume and it looks as if you improved.

Add a **maturity rule**: only read a stage conversion for a cohort once the cohort is older than the time it takes nearly all leads that ever pass that stage to pass it. Early stages mature in days or weeks. Closed-won matures only after a full sales cycle and a margin on top.

### 2. Find the leak by comparison, then size it in deals

The lowest percentage is not automatically the leak, because stages have naturally different rates. Compare each stage with your own earlier mature cohorts and across lead sources. Then run a what-if: recalculate closed deals as if that one stage returned to its earlier rate. The stage whose repair adds the most deals is the one to fix.

### 3. Read the symptom before you prescribe

| Weak conversion | What you see | Likely cause | First thing to check |
| --- | --- | --- | --- |
| Inquiry to MQL | Many contacts, few qualify | Programs reach the wrong companies | Share of inquiries from accounts that fit your ideal customer profile |
| MQL to SAL | Sales rejects or ignores leads | MQL scores activity, not intent; or slow follow-up | Rejection reasons; acceptance rate for hand-raisers versus score-only leads |
| SAL to SQL | Conversations happen, no opportunity | One curious person, no shared problem or timing | How many roles from the account are involved |
| SQL to closed-won | Opportunities stall or lose | No decision, a preferred rival, late-stage friction | Loss reasons and time in each stage |

### The MQL caution

The MQL stage is the one marketing defines and reports, so it is the one most likely to flatter. A scoring model that awards points for opens, downloads and webinar attendance produces "qualified" people who never asked to talk to anyone. Always split MQLs into **hand-raisers** (they requested a demo, pricing or a conversation) and **score-only** leads, and report the two acceptance rates separately.

## How to Apply It

1. **Write one entry criterion per stage.** One sentence each, agreed with sales, describing what must be true for a record to enter the stage.
2. **Pick two mature cohorts.** Choose two creation months that are both older than your full sales cycle.
3. **Build the cohort table.** For each cohort, count how many of its leads ever reached each stage, whenever that happened, and calculate the rate from the stage before.
4. **Split the MQL row** into hand-raisers and score-only leads.
5. **Compare and run the what-if.** Find the stage that dropped most against the earlier cohort and recalculate closed deals with the earlier rate restored.
6. **Use the table above** to choose the first check, and assign one owner and one date.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tallyrow sells stock-ordering software to restaurant groups. Its sales cycle runs about four months.

In May the dashboard shows 800 inquiries and 4 new customers, "0.5 percent conversion", after a content syndication push doubled lead volume. Leadership concludes the funnel has collapsed. The cohort view tells a different story.

| Stage | October cohort | January cohort |
| --- | --- | --- |
| Inquiries | 400 | 400 |
| MQL | 80 (20%) | 120 (30%) |
| SAL | 44 (55%) | 42 (35%) |
| SQL | 22 (50%) | 17 (40%) |
| Closed-won | 6 (27%) | 4 (24%) |

May's four customers came from January's 400 inquiries, so true inquiry-to-customer conversion was 1 percent, down from October's 1.5 percent. The May inquiries cannot be judged yet.

The January cohort produced 40 more MQLs and fewer customers. Splitting the MQL row explains it. A scoring change in December had added points for webinar attendance:

- 50 hand-raisers produced 30 SALs, a 60 percent acceptance rate.
- 70 score-only leads produced 12 SALs, a 17 percent acceptance rate.

Rejection notes say "never heard of us" and "student". Reps also took longer to reach real demo requests because the queue was full. The what-if: October's 55 percent acceptance on 120 MQLs would mean 66 accepted leads and, at January's later rates, about 6 customers instead of 4. Yet only 50 people asked to talk to anyone, so that rate was never reachable. Sales did not become pickier; the MQL count was inflated. Tallyrow removes attendance points, routes hand-raisers to sales directly, and re-reads the March cohort once it matures.

## Common Mistakes

- **Dividing same-month numbers.** Use cohorts, and wait for them to mature before judging late stages.
- **Calling the lowest percentage the leak.** Compare against your own earlier cohorts and size the gap in deals.
- **Celebrating MQL growth.** Report hand-raiser and score-only MQLs separately; growth in the second alone is not progress.
- **Stages without written criteria.** If two people would classify the same record differently, the rates mean nothing. Write the sentence.
- **Blaming the team downstream.** A weak handoff has causes on both sides. Read rejection reasons before assigning fault.

## Action Step

Export every lead created in one month that is older than your sales cycle. In a spreadsheet, count how many ever reached each stage and calculate the four conversion rates. Split the MQL count into hand-raisers and score-only leads, and write one sentence naming the stage you would investigate first and why.

## Quiz

### Q1. Your cycle is five months. Lead volume tripled in September and the September dashboard shows deals divided by leads falling by two thirds. What is the soundest reading?
- [ ] Lead quality has collapsed, so the new program should be paused until conversion recovers
- [ ] Sales is failing to follow up on the new leads
- [x] Nothing yet: September's deals came from leads created around April
- [ ] The win rate has fallen by two thirds

**Why:** A snapshot compares new leads with deals from an older, smaller cohort. The September cohort has to mature before its conversion can be read.

### Q2. MQL volume rose 50 percent after a scoring change, while sales acceptance fell from 55 to 35 percent. What should you check first?
- [x] Acceptance rate for hand-raisers versus score-only leads
- [ ] Whether the sales team needs more headcount to work the larger MQL volume
- [ ] Whether closed-won deals are being discounted too heavily
- [ ] The total number of inquiries by channel

**Why:** A jump in MQLs with a fall in acceptance is the classic sign that the score is rewarding activity rather than intent, and splitting the two MQL types tests that directly.

### Q3. In your mature cohorts, inquiry to MQL is 12 percent and SQL to closed-won is 28 percent. Which statement is correct?
- [ ] Inquiry to MQL is the leak because it has the lowest rate
- [ ] SQL to closed-won is the leak because it is closest to revenue
- [ ] Both stages are healthy because neither is below 10 percent
- [x] You cannot name the leak until each rate is compared with earlier cohorts and the gap is sized in deals

**Why:** Stages have different natural rates, so the leak is found by comparing a stage with its own history and estimating how many deals its repair would add.
