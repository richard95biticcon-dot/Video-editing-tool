---
id: "b2b-marketing/buying-groups-not-mqls"
title: "From MQLs to Buying Groups: Qualify the Opportunity, Not the Individual"
track: "b2b-marketing"
module: 8
order: 1
level: "advanced"
summary: "Group engaged contacts by account and solution in the CRM you already have, pass them to sales as one record, and test the method for a quarter before switching."
objectives:
  - "Explain why scoring individuals hides buying activity that is spread across several people in one account"
  - "Set a buying-group threshold based on distinct roles engaged within a time window"
  - "Run a one-quarter side-by-side test of group qualification against the individual-lead process"
builds_on:
  - "SiriusDecisions — the Demand Unit Waterfall: demand is a buying group with a need, not a lead"
  - "Forrester — the B2B Revenue Waterfall: opportunities tracked as buying groups inside accounts"
tags: ["buying-groups", "lead-qualification", "mql", "crm", "pipeline"]
updated: "2026-12"
---

## The Core Idea

A marketing-qualified lead (MQL) is one person who crossed a score. A purchase is made by several people. When you score people one at a time, three colleagues who each did a little look like three weak leads, while one intern who downloaded everything looks like your best prospect. Qualify the group and both errors disappear.

## The Baseline

SiriusDecisions rebuilt its well-known waterfall around what it called the demand unit: a buying group inside an organization that has a need your offering can meet. One account can hold several demand units, one for each solution it might buy. After Forrester acquired SiriusDecisions, the B2B Revenue Waterfall carried the idea further, tracking opportunities rather than leads and treating new business, renewal and cross-sell as the same kind of object.

The shared argument is simple. Lead-based funnels count individuals, so they double-count one purchase as many leads, discard lone contacts who are in fact part of an active group, and hand sales a name without the context around it. Measuring the group fixes the unit of measurement to match the unit that buys.

## The Upgrade

Buying-group measurement is often discussed alongside specialist software, so teams conclude they cannot start. You can. The version below runs in an ordinary CRM with three fields and one report, and it includes the step most rollouts skip: proving the method beats the old one before you tear the old one out.

**1. Two fields on every contact.** A **buying role** picklist (for example: user, technical evaluator, budget holder, executive sponsor, procurement) and a **solution interest** picklist with one value per thing you sell. Fill them from form answers, job title rules and research by sales development reps (SDRs). A blank role counts as no role.

**2. One grouping key.** Account plus solution interest. Leads that are not attached to an account are matched by email domain first; anything unmatched stays in the individual process.

**3. A threshold in roles, not points.**

```text
A buying group is ready for sales when, within 60 days:
- 3 or more contacts from one account share a solution interest, AND
- they cover at least 2 distinct buying roles, AND
- at least 1 engagement is high-intent (pricing page, comparison page,
  live event attendance, reply to an email)
OR
- anyone at the account asks to talk (a hand-raiser always passes at once).
```

Treat the numbers as a starting point. For companies with under 50 staff, where one or two people hold every role, drop to 2 contacts and 1 role.

**4. One record with a role map.** Sales receives a single early-stage opportunity, not three leads. Its description carries the map: who is engaged, in which role, what each did, and which roles are still missing.

**5. A side-by-side test.** Split target accounts into two comparable halves (alternate accounts down a list sorted by size, or split by matched territories). One half runs the group process, the other keeps individual MQLs. After one quarter compare:

| Measure | What it tells you |
| --- | --- |
| Sales acceptance rate | Do reps trust what they are handed? |
| Conversion to qualified opportunity | Is the handoff better, or only different? |
| Days from handoff to qualified stage | Does the role map shorten discovery? |
| Handoffs per account | Has duplication fallen? |

A quarter rarely covers a full sales cycle, so judge time-to-stage rather than time-to-close, and read small samples as directional.

## How to Apply It

1. **Add the two picklists** and back-fill the role for contacts at your top 200 accounts using title rules. Leave unclear ones blank.
2. **Build one report**: contacts with engagement in the last 60 days, grouped by account and solution interest, showing a count of contacts and of distinct roles.
3. **Write the threshold** with sales in the room and agree what "high-intent engagement" includes.
4. **Create the handoff template** for the opportunity description: engaged people, roles, actions, missing roles, suggested first conversation.
5. **Split the accounts** and run both processes for one quarter. Do not change scoring on the control half mid-test.
6. **Review weekly** the groups that sit just under the threshold. They are your nurture priority, and a missing role tells you what content to send.
7. **Decide at quarter end** using the four measures. Switch, adjust the threshold, or keep both for another quarter.

## Worked Example

*Hypothetical business; numbers are illustrative.* Oatfield Records sells crop-records software to agricultural cooperatives. Its lead score passes about 90 MQLs a month. Sales accepts 31 percent and complains that most are junior agronomy staff with no say.

The marketing lead splits 600 target accounts into two halves of 300. In the test half, the grouping report shows an account where no individual reached the MQL score, yet a grain operations manager attended a webinar, an IT architect read the integration guide, and a general manager visited the pricing page, all within five weeks. Under the old process nothing would have been sent. Under the new one, sales gets one opportunity with three roles mapped and a note that finance is absent.

After a quarter the test half has produced 38 group handoffs against 126 individual MQLs from the control half. Sales accepted 27 of the 38 (71 percent) and 39 of the 126 (31 percent). Qualified opportunities: 14 from the test half, 11 from control. Fewer handoffs, slightly more opportunities, and far less rep time spent rejecting. Median days from handoff to qualified stage fell from 34 to 21. The team switches, and keeps the hand-raiser rule unchanged.

## Common Mistakes

- **Summing individual scores into an account score.** One heavy downloader still dominates. Count distinct roles instead.
- **Ignoring solution interest.** Two people researching different products are not one group. Keep the solution in the grouping key.
- **Holding back hand-raisers until a group forms.** A request to talk outranks every threshold. Pass it immediately.
- **Switching without a control.** Acceptance tends to rise when volume falls. Only the comparison shows whether opportunities held up.
- **Guessing roles to hit the threshold.** A wrong role map costs trust faster than a blank one. Leave unknowns blank and let SDRs confirm.

## Action Step

Export contacts with any engagement in the last 60 days. Sort by account and find five accounts with three or more engaged people. For each, write the roles you can confirm and check whether any of those people became an MQL. Count how many of the five your current process would have missed.

## Quiz

### Q1. Four people at a target account each attended one webinar on the same product in the past month. None reached your MQL score. What should happen under a buying-group process?
- [ ] Nothing, until one of them reaches the score
- [ ] Add their four scores together and send the highest scorer to sales as the account's lead contact
- [x] Check the roles they cover and, if the threshold is met, pass one opportunity with a role map
- [ ] Send all four to sales as separate leads

**Why:** The signal is several roles from one account engaging with one solution. That is assessed against the role threshold and handed over as a single record, not as individuals.

### Q2. After the test quarter, sales acceptance rose sharply in the group half, but qualified opportunities fell by a third compared with control. What is the sound reading?
- [ ] The test succeeded, because acceptance is the main goal
- [x] The threshold is probably too strict and is filtering out real demand; loosen it and retest
- [ ] Buying groups do not work for this market
- [ ] The control half should be discarded as unreliable

**Why:** Acceptance tends to rise when fewer records are sent. A drop in opportunities shows the filter is removing good demand, so the threshold needs adjusting before any switch.

### Q3. A single operations director at a fit account fills in the request-a-demo form. No one else from the account has engaged. What do you do?
- [x] Pass it to sales at once; a hand-raiser overrides the group threshold
- [ ] Wait 60 days to see whether two more roles engage
- [ ] Put the director in nurture until a second role appears and the account score rises
- [ ] Reject it because one role cannot be a buying group

**Why:** Declared intent is the strongest signal available. The threshold exists to surface hidden group activity, not to delay someone who has asked to talk.
