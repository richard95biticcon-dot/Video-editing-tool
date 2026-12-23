---
id: "cold-outreach/outbound-scorecard"
title: "The Outbound Scorecard: Measure Conversations and Meetings, Not Opens"
track: "cold-outreach"
module: 7
order: 4
level: "advanced"
summary: "Build a five-stage scorecard per segment and sequence, find the stage that leaks most, and trace it to the list, deliverability, message, offer or booking."
objectives:
  - "Replace open and activity counts with five stage counts that can be verified"
  - "Compare segments and sequences side by side to locate the weakest stage"
  - "Map a weak stage to its usual cause and choose the first repair to try"
builds_on:
  - "Aaron Ross and Marylou Tyler — Predictable Revenue: judge outbound by results such as qualified opportunities, not by activity counts"
tags: ["outbound-metrics", "scorecard", "reply-rate", "pipeline", "diagnostics"]
updated: "2026-12"
---

## The Core Idea

Outbound is a chain of stages, and the output of the whole chain is capped by its weakest link. A scorecard that counts each stage separately, for each segment and sequence, shows you which link that is. Without it you fix whatever is most visible, which is usually the email copy, whether or not the copy is the problem.

## The Baseline

In *Predictable Revenue*, Aaron Ross and Marylou Tyler argue that an outbound function should be judged on what it produces, above all qualified opportunities handed to the people who close, and not on how busy it looks. Calls made and emails sent are inputs. A team can hit every activity target and create nothing a salesperson can work.

That shift from activity to results is still correct. The gap is in the middle: between "emails sent" and "qualified opportunity" sit several steps, and for years the step most people watched was the open rate.

## The Upgrade

Open tracking works by loading a hidden image. Privacy features in major mail apps now fetch that image automatically whether or not a human reads the message, and some security filters do the same. An open rate can therefore read high on mail that nobody saw. It cannot be the measure of whether a message is working.

The replacement is a scorecard built only from events you can verify, with a diagnostic attached.

### The five stage counts

| Stage | Definition | Rate to calculate |
| --- | --- | --- |
| Delivered | Prospects contacted minus hard bounces | Delivered / contacted |
| Positive reply | A reply showing interest or asking a real question | Positive replies / delivered |
| Booked | A meeting is on the calendar | Booked / positive replies |
| Held | The prospect attended | Held / booked |
| Qualified | Met your written criteria for a real opportunity | Qualified / held |

Count **prospects**, not messages. One person who receives four emails is one delivered prospect, otherwise follow-ups inflate the denominator. Define "positive" and "qualified" in a sentence each before counting, so the numbers mean the same thing every week.

### Cut it by segment and by sequence

One blended row hides everything. Give each segment-and-sequence pair its own row. Your benchmark is not an industry average, which you cannot verify and which may describe businesses nothing like yours. It is your own best row.

### The weakest-stage diagnostic

For each row, find the rate that is furthest below your best row's rate for the same stage. Then read across.

| Weak stage | Usual cause | First check |
| --- | --- | --- |
| Delivered | List: stale or unverified data | Re-verify; review the data source |
| Positive reply low in every segment | Deliverability: mail is reaching spam | Inbox placement test; total reply rate trend |
| Positive reply low in one segment only | Message or list fit: the problem named is not theirs | Reread ten prospects; rewrite the problem line |
| Replies arrive but are "not now" or "no need" | Offer: the ask is too big or the value too thin | Shrink the ask; change what you offer |
| Booked | Booking: slow response or too many steps | Time from reply to your answer; number of steps to a slot |
| Held | Booking: weak confirmation, long gap to meeting | Reminder routine; days between booking and meeting |
| Qualified | List: wrong people are saying yes | Tighten disqualifiers in the profile |

Two rules keep the diagnosis honest. First, read stages in order: a problem upstream distorts everything after it, so fix the earliest weak stage before judging later ones. Second, do not diagnose a row with fewer than about 100 delivered prospects; mark it "too early".

## How to Apply It

1. **Write one-sentence definitions** of positive reply and qualified.
2. **Build the sheet:** one row per segment-and-sequence pair, columns for the five counts and five rates.
3. **Fill it for the last four to eight weeks** from your sending tool, calendar and notes.
4. **Mark rows under 100 delivered** as too early.
5. **Highlight each row's weakest stage** against your best row and note the usual cause.
6. **Pick one repair** for the row with the most volume, and review the sheet again in two weeks.

## Worked Example

*Hypothetical business; numbers are illustrative.* Calder Grounds Care sells grounds-maintenance contracts. Its marketer runs the same sequence to two segments over six weeks.

| Stage | Private schools | Business parks |
| --- | --- | --- |
| Contacted | 310 | 290 |
| Delivered | 301 (97%) | 281 (97%) |
| Positive reply | 21 (7.0%) | 6 (2.1%) |
| Booked | 9 (43%) | 4 (67%) |
| Held | 8 (89%) | 4 (100%) |
| Qualified | 6 (75%) | 3 (75%) |

Her dashboard had shown opens above 60 percent for both, so she had assumed the emails were fine and was about to add more business parks to raise meeting numbers.

The scorecard says otherwise. Delivery is healthy in both rows and school replies are strong, so deliverability is not the issue. Business park positive replies are the weak stage in one segment only, which points to message or fit. Rereading ten business park prospects, she sees the email talks about pitches being ready for match days, a school problem. She rewrites the problem line around entrances and car parks that look neglected to visiting clients.

The school row has its own leak: only 43 percent of positive replies become bookings. She checks timestamps and finds an average of two days before anyone answers an interested prospect. That is a booking fix, not a copy fix, and it applies to her best segment, so she handles it first.

## Common Mistakes

- **Reporting open rate as proof of interest.** Remove it from the scorecard; use positive replies.
- **Counting messages in place of prospects.** Rates shrink as follow-ups grow. Count people.
- **Blending all segments into one row.** A strong segment hides a failing one. One row per pair.
- **Rewriting copy when the leak is after the reply.** Check booked and held rates before touching the email.
- **Changing the definition of qualified to improve the number.** Fix the definition in writing and leave it alone.

## Action Step

Create the sheet with the five stages as columns and one row for your largest segment. Fill in the counts for the last four weeks, calculate the four conversion rates, and circle the lowest. Write the usual cause from the diagnostic table beside it.

## Quiz

### Q1. Positive reply rate is low across every segment at once, while delivery looks normal. What does the diagnostic suggest first?
- [ ] The offer is too expensive
- [x] Mail may be landing in spam, so test inbox placement
- [ ] The booking process has too many steps
- [ ] The qualification criteria are too strict for these segments

**Why:** A drop shared by all segments is unlikely to be a message-fit issue in each; the common factor is deliverability.

### Q2. A segment shows 30 positive replies, 8 booked, 7 held and 5 qualified. Where should you work?
- [ ] On the subject line, to raise replies further
- [ ] On the reminder routine, because one meeting was missed
- [ ] On the qualification criteria
- [x] On the step between an interested reply and a calendar slot

**Why:** Only 27 percent of interested prospects reach the calendar, by far the weakest conversion in the row, and it points to response speed or booking friction.

### Q3. A new segment has 40 delivered prospects and no positive replies yet. What is the right call?
- [x] Mark it too early and keep sending until there is enough volume to judge
- [ ] Rewrite the whole sequence immediately
- [ ] Conclude the segment does not respond to outbound and stop contacting it
- [ ] Switch the segment to a different sending domain

**Why:** With so few prospects a zero is well within normal variation; diagnosing it would mean acting on noise.
