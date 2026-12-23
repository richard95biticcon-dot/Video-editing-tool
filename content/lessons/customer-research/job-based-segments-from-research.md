---
id: "customer-research/job-based-segments-from-research"
title: "Segment by Job, Find by Demographics: Build Segments From Your Interview Data"
track: "customer-research"
module: 6
order: 3
level: "intermediate"
summary: "Cluster interviewees on trigger, outcome wanted and what they fired, name each segment by its job, then add demographics back only as a way to find those people."
objectives:
  - "Code each interviewee on three variables: trigger, outcome wanted and alternative fired"
  - "Group customers into job-named segments and apply a merge test to remove false distinctions"
  - "Attach finder variables to each segment so it can be reached through targeting"
builds_on:
  - "Clayton Christensen — Competing Against Luck: demographics correlate with buying, but circumstance and job cause it"
tags: ["segmentation", "jobs-to-be-done", "synthesis", "targeting", "interviews"]
updated: "2026-12"
---

## The Core Idea

Segments should be defined by why people buy and located by who they are. Age, job title and company size help you aim an ad, but they do not explain a purchase, so a message written for a demographic usually fits nobody in particular. Build the segment from the job, then use demographics as the address on the envelope.

## The Baseline

In *Competing Against Luck*, Clayton Christensen and his co-authors argue that most customer data records attributes: age, income, location, industry. Those attributes often correlate with purchases, which is why they are tempting, but they are not the cause. Nobody buys something because they are 38 and live in a suburb. They buy because they are in a particular situation and want to make progress in it.

The practical consequence is that two people who look identical on paper can buy for unrelated reasons, and two people who look nothing alike can buy for the same one. Group by attributes and you blend different motives into an average that describes no real buyer.

## The Upgrade

The argument is persuasive and leaves two practical gaps. It does not tell you how to get from a stack of interviews to a set of segments. And it can be over-read as "ignore demographics", which is unworkable, because ad platforms, email lists and sales territories are all organized by attributes. The procedure below closes both.

### Step A: code three variables per customer

For every interviewee, fill in one row. Use the material you gathered in the track's switch interview lessons.

| Variable | The question it answers | Where to find it |
| --- | --- | --- |
| **Trigger** | What happened that made them start looking? | First-thought stage of the timeline |
| **Outcome wanted** | What did they want to be true afterwards? | Their description of success |
| **Fired** | What were they using or doing before? | The alternative they left, including nothing |

Keep each cell short and in their words.

### Step B: cluster on the three variables only

Sort the rows so customers with the same trigger and outcome sit together. Use "fired" to split or confirm. Do not look at demographics during this step; hide those columns if you can.

### Step C: name each cluster by its job

A segment name should be a situation and a goal, such as "Recovering from an injury and need to keep working", not "Professionals 35 to 50".

### Step D: run the merge test

For each pair of segments, ask: **would these two groups receive the same lead message and the same offer?** If yes, they are one segment, whatever differences you find interesting. A distinction that changes nothing you do is not a segment. The reverse also applies: if one segment needs two different lead messages, split it.

### Step E: add finder variables back

Now unhide the demographic and firmographic columns. For each segment, look for attributes, places and search terms that occur more often inside it than outside it. These are **finder variables**. They do not define the segment; they tell you where to aim.

Record the result on a segment card:

```text
SEGMENT (job name):
Trigger:
Outcome wanted:
Fired:
Customers in study: n of N
Lead message:
Offer emphasis:
Finder variables (who / where / searches):
Confidence in finders: high | medium | low
```

Finder variables from a dozen interviews are hints. Rate your confidence honestly and confirm them with campaign results.

## How to Apply It

1. **Build the sheet.** One row per interviewee; columns for trigger, outcome wanted, fired, then any attributes you hold.
2. **Fill the three job columns** from transcripts, using the customer's wording.
3. **Hide the attribute columns** and sort rows into groups by trigger and outcome.
4. **Name each group** as a situation plus a goal.
5. **Run the merge test** on every pair and the split test on every group.
6. **Unhide attributes** and note which ones concentrate in each segment.
7. **Complete a segment card** for each, with a count of customers from the study.

## Worked Example

*Hypothetical business; numbers are illustrative.* Uplane sells a $640 electric standing desk online. Its ads target "remote workers aged 25 to 45". The owner has 15 interviews with recent buyers and codes them.

Sorting on trigger and outcome produces four groups:

| Group | Trigger | Outcome wanted | Fired | Customers |
| --- | --- | --- | --- | --- |
| 1 | Back or neck pain flared; a clinician suggested changing position | Work a full day without pain | Dining chair and laptop | 6 |
| 2 | Moved home or converted a spare room | An office that looks finished | Old fixed desk | 4 |
| 3 | Employer issued a home-office allowance with a deadline | Spend the allowance well before it expires | Nothing in particular | 3 |
| 4 | Back pain after a long drive-heavy job change | Work a full day without pain | Kitchen counter | 2 |

**Merge test.** Groups 1 and 4 have different stories but would get the same lead message (work the day without pain) and the same offer emphasis (a 60-day return window, so they can find out whether it helps). They merge into one segment of 8: "In pain and need to keep working."

Groups 2 and 3 stay separate. Group 2 needs images of finished rooms and finish options. Group 3 needs an invoice format the employer accepts and delivery before the deadline.

**Finders.** Unhiding attributes, the owner sees that the pain segment spans ages from late twenties to early sixties, so the age target was excluding real buyers. What they share is behavior: five of the eight searched for terms about back pain while working, and three were referred by a physiotherapist. The finder variables become those searches and a referral card for local clinics, rated medium confidence.

Note the limit on the message: Uplane can say what buyers were hoping for and offer a generous return window. It should not claim the desk treats or cures pain.

## Common Mistakes

- **Starting from the attribute columns.** You will rediscover your ad targeting. Hide them until the job clusters exist.
- **Keeping segments that fail the merge test.** If nothing you do differs, combine them and save the effort.
- **Naming segments after people.** "Busy mums" is an attribute. Name the situation and the goal.
- **Treating study counts as market size.** Eight of fifteen interviewees is a reason to prioritize a segment, not a measurement of its share.

## Action Step

Open a sheet and add a row for each of your last eight customers you know something about. Fill in trigger, outcome wanted and fired from memory or notes, marking guesses with a question mark. Sort into groups, name each by its job, and run the merge test on one pair.

## Quiz

### Q1. Two segments have different triggers, but you would send both the same lead message and the same offer. What should you do?
- [ ] Keep both, because the triggers differ
- [x] Merge them into one segment
- [ ] Split each by age to find the real difference
- [ ] Drop the smaller one

**Why:** The merge test says a distinction that changes neither message nor offer is not a segment; keeping it only adds work.

### Q2. Your job-based segment is "Just promoted to manage a team for the first time." How should job title and company size be used?
- [ ] As the definition of the segment in place of the job
- [ ] Not at all, since demographics do not cause purchases
- [ ] As proof that the segment is large
- [x] As finder variables to target the segment, held with stated confidence and checked against results

**Why:** Attributes do not explain the purchase, but they are how channels let you reach people, so they belong on the card as finders.

### Q3. While clustering, a colleague suggests sorting interviewees by industry first "to keep things tidy". What is the main risk?
- [x] Customers with the same job get separated and different jobs get blended inside each industry
- [ ] Industry data is usually inaccurate
- [ ] It takes longer than sorting by trigger
- [ ] Industry cannot be used for ad targeting

**Why:** Sorting on an attribute first imposes structure that hides the trigger and outcome patterns that actually explain buying.
