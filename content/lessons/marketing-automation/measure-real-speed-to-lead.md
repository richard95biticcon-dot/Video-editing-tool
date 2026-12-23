---
id: "marketing-automation/measure-real-speed-to-lead"
title: "Measure Your Real Speed to Lead Before You Try to Improve It"
track: "marketing-automation"
module: 4
order: 1
level: "beginner"
summary: "Pull two timestamps from your CRM, report the median and the slowest tenth, and split by hour, source and owner to see exactly where response delay sits."
objectives:
  - "Define the response clock so it starts at submission and stops at the first human attempt"
  - "Calculate the median and slowest-tenth response time from a CRM export"
  - "Split response time by hour of day, source and owner to locate the real cause of delay"
builds_on:
  - "James Oldroyd, Kristina McElheran and David Elkington — The Short Life of Online Sales Leads (Harvard Business Review, 2011): the odds of qualifying an online lead fall quickly as response time grows"
tags: ["speed-to-lead", "response-time", "crm-reporting", "lead-management", "measurement"]
updated: "2026-12"
---

## The Core Idea

Most teams believe they respond to leads quickly, and most have never timed it. Before you buy a tool or rewrite a process, measure the gap between a person asking and a person answering, using timestamps instead of impressions. The measurement usually shows that the delay lives in one or two specific places, which is far cheaper to fix than "be faster everywhere".

## The Baseline

In a 2011 Harvard Business Review article, *The Short Life of Online Sales Leads*, James Oldroyd, Kristina McElheran and David Elkington reported on research into how companies handled web-generated leads: an analysis of lead records from a group of companies, and an audit that sent test inquiries to a much larger set. Two findings have been widely cited in lead management ever since. First, companies that tried to make contact within an hour were far more likely to qualify the lead than those that waited even an hour longer, and the odds kept falling as the delay grew. Second, most of the audited companies did not respond within that first hour, and a meaningful share never responded at all.

The practical message: an online inquiry is perishable. The person is at their desk or on their phone, thinking about the problem, right now. An hour later they are doing something else, or talking to whoever replied first.

## The Upgrade

The finding tells you speed matters. It does not tell you how to measure your own speed, and the obvious method gives a flattering, useless number. Four rules fix that.

### Rule 1: Define the clock precisely

- **Start:** the moment the person submitted the form, sent the message or ended the missed call. Use the submission timestamp, not the time the record synced into the CRM. If those differ, that gap is part of your delay.
- **Stop:** the first **human attempt** to reach them: a logged call, a personally written email or a manually sent text. An autoresponder (an automatic reply) does not stop the clock. It is useful, but the lead is still waiting for a person.
- **Count calendar time.** The lead experiences Saturday night as waiting, whatever your opening hours are.

### Rule 2: Report the median and the slowest tenth, never the average

Response times are lopsided: many quick replies and a few that take days. One lead that waited a long weekend drags an average far from anything typical. Report two numbers instead:

- **Median:** the middle value. Half your leads waited less, half waited more.
- **Slowest tenth (90th percentile):** the wait that one lead in ten exceeds. This is the experience that loses deals.

In a spreadsheet, with response minutes in column D:

```text
Median:         =MEDIAN(D2:D500)
Slowest tenth:  =PERCENTILE(D2:D500, 0.9)
```

### Rule 3: Count the never-attempted separately

A lead nobody contacted has no stop time, so it silently drops out of any calculation. Report it as its own line: **number and share of leads with no human attempt**. It is often the most important figure on the page.

### Rule 4: Split three ways before drawing any conclusion

| Split | What it reveals |
| --- | --- |
| Hour and day of submission | Coverage gaps: evenings, lunch, weekends |
| Lead source | Entry points that reach the CRM late or not at all |
| Owner | Workload, habits or notification problems for one person |

Ignore any group with fewer than about ten leads; a median of three values is noise.

## How to Apply It

1. **Export the last 30 to 60 days of new leads** with: submission timestamp, source, owner and the timestamp of the first logged call, manual email or manual text.
2. **Check the stop field.** Open five records and confirm the first activity is a human one. If your CRM stamps the autoresponder as first activity, filter by activity type or pull the first call or manual email instead.
3. **Add a column for minutes waited:** stop minus start. Leave it blank where there was no attempt.
4. **Count the blanks** and write down the never-attempted share.
5. **Calculate the median and slowest tenth** for everything else.
6. **Repeat both numbers for each split:** business hours versus outside them, each source, each owner.
7. **Write one sentence naming the largest gap,** in the form: "Leads from [source or time] wait [X] against [Y] for everything else."

## Worked Example

*Hypothetical business; numbers are illustrative.* Lantern Lane is a personal-training studio for adults. Two membership advisors handle inquiries, and the owner is sure they reply "within the hour".

She exports 120 inquiries from the last 30 days. Seven have no human attempt at all. For the other 113:

| View | Leads | Median wait | Slowest tenth |
| --- | --- | --- | --- |
| All leads | 113 | 38 minutes | 26 hours |
| Submitted weekdays 9am to 6pm | 75 | 12 minutes | — |
| Submitted evenings and weekends | 38 | 14 hours | — |
| Website form | 74 | 14 minutes | — |
| Social lead form | 30 | 19 hours | — |
| Phone callback request | 9 | too few to read | — |
| Advisor A | 58 | 35 minutes | — |
| Advisor B | 55 | 41 minutes | — |

The average, just over seven hours, described nobody. The median says a typical lead is handled reasonably well. The slowest tenth says one in ten waits more than a day.

The splits explain why. The advisors are nearly identical, so this is not a people problem. Two things stand out. Social lead forms are slow even at midday, because those leads land in the ad platform and are downloaded into the CRM once each morning. And evening inquiries wait until the next day, which matters for a studio whose prospects are working adults browsing after dinner.

Her sentence: "Social form leads wait 19 hours against 14 minutes for the website form." The first fix is a direct connection from the lead form to the CRM, not a lecture about urgency.

## Common Mistakes

- **Letting the autoresponder stop the clock.** That produces a response time of a few seconds and hides everything. Measure to the first human attempt.
- **Reporting an average.** One forgotten lead distorts it. Use the median and the slowest tenth.
- **Dropping leads with no response.** They are the worst cases, not missing data. Give them their own line.
- **Blaming the team before splitting.** A slow overall number is usually a source or an hour, not a person. Split first.
- **Measuring once.** A single snapshot proves nothing after you change something. Save the export steps and repeat monthly.

## Action Step

Export your last 30 days of leads with submission time and first human activity time. In a spreadsheet, add the minutes-waited column and calculate three figures: the median, the slowest tenth and the count of leads never attempted. Write them at the top of the sheet with today's date. That is your starting line.

## Quiz

### Q1. Your CRM report shows an average first response time of 40 seconds. What is the most likely explanation?
- [ ] Your team is among the fastest in your industry
- [x] The automatic confirmation email is being counted as the first response
- [ ] Leads are being submitted only during business hours, when someone is always at a desk to reply
- [ ] The report is using the median instead of the average

**Why:** No human responds in 40 seconds on average. The clock is stopping at the autoresponder, so it must be redefined to stop at the first human attempt.

### Q2. Your median response time is 20 minutes, but the slowest tenth is 30 hours. What should you do next?
- [ ] Celebrate, because the typical lead is handled quickly
- [ ] Switch to reporting the average so the two numbers are blended
- [ ] Tell the whole team to respond faster
- [x] Split the data by hour, source and owner to find which leads make up the slow group

**Why:** A healthy median with a long tail means a specific subset of leads is being missed. The splits show whether it is a time window, an entry point or a person.

### Q3. Twelve of last month's 150 leads have no logged call, email or text from a person. How should they appear in your report?
- [x] As a separate line showing the number and share of leads never attempted
- [ ] Removed, because a response time cannot be calculated for them
- [ ] Counted as zero minutes so they do not distort the median
- [ ] Added to the average with an estimated response time

**Why:** Leads with no attempt are the most serious failures. Excluding or zeroing them makes the numbers look better than reality, so they get their own line.
