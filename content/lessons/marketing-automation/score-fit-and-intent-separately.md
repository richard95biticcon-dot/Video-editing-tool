---
id: "marketing-automation/score-fit-and-intent-separately"
title: "Score Fit and Intent on Separate Axes So a High Score Means Something"
track: "marketing-automation"
module: 5
order: 1
level: "intermediate"
summary: "Replace your single lead score with a fit grade and an intent grade built from your own won deals, then attach one action to each of the four quadrants."
objectives:
  - "Explain why adding fit points and behavior points into one number hides the leads worth calling"
  - "Build a fit list from the traits your last twenty won deals share and an intent list from actions that preceded those deals"
  - "Assign call now, nurture, research or suppress to each quadrant of a two-axis grid"
builds_on:
  - "Marketo — The Definitive Guide to Lead Scoring: explicit scoring (who the lead is) and implicit scoring (what the lead does)"
tags: ["lead-scoring", "fit-score", "intent-score", "qualification", "crm"]
updated: "2026-12"
---

## The Core Idea

A lead score answers two different questions: could this person ever buy from us, and are they looking right now? Add the answers together and you can no longer tell which question a high number is answering. Keep them as two grades and every combination tells sales exactly what to do next.

## The Baseline

Marketo's *Definitive Guide to Lead Scoring* gave many marketing teams their vocabulary for this. It separates **explicit** scoring from **implicit** scoring. Explicit data is what you know about who the lead is: job title, company size, industry, location, budget. Implicit data is what you observe them doing: pages visited, emails clicked, webinars attended, forms filled in.

The guide's lasting contribution is the insistence that both kinds matter. Demographics alone pass along perfect-looking companies that have no interest. Behavior alone passes along anyone curious. A scoring model has to look at both, and sales and marketing have to agree on what the points mean.

In practice, many teams then add both kinds of points into one field and compare the total with a threshold.

## The Upgrade

The single total is where the model breaks. Take a threshold of 60 points:

- A hospitality student reads eleven blog posts, opens every email and attends a webinar: 75 points.
- An operations director at a company exactly like your best customers views the pricing page once: 35 points.

Sales gets the student. The director waits in a nurture sequence. After a few weeks of this, reps stop trusting the score, and they are right to.

The fix has three parts.

**1. Keep two grades, never a sum.** Store fit as a letter (A, B, C, D) and intent as a number (1 to 4, with 1 the hottest). A lead is an "A3" or a "C1". Nobody can read "A3" as the same thing as "C1", which is the whole point. The grid itself is an existing convention that several automation vendors describe: a letter for fit and a number for engagement. What this lesson adds is how to fill it and what to do with each cell.

**2. Build the fit list from evidence, not from a brainstorm.** Pull your last twenty won deals and write down the traits they share. A trait earns a place on the fit list only if at least fourteen of the twenty have it *and* you can know it early from a form answer or a CRM field. Three to five traits is enough. Then check your last twenty lost or disqualified leads: a trait that is just as common there does not separate anyone and comes off the list.

**3. Give each quadrant exactly one action.** Split each axis into high and low:

| | High intent (1-2) | Low intent (3-4) |
| --- | --- | --- |
| **High fit (A-B)** | **Call now.** Route to sales under your speed-to-lead rules. | **Nurture.** Right company, wrong moment. Automated education, plus an alert the moment intent rises. |
| **Low fit (C-D)** | **Research.** A person spends five minutes finding out why an unlikely lead is so active before any sales time is spent. | **Suppress.** No sales tasks, no paid retargeting. Newsletter only if they opted in. |

The research quadrant is the one a single score cannot express. An eager poor-fit lead is sometimes a student and sometimes the first sign of a segment you have not served yet. Five minutes of looking tells you which.

## How to Apply It

1. **Export twenty won deals** with every field you hold on the company and the contact.
2. **Tally shared traits** and keep those present in fourteen or more that are knowable at the lead stage. Check each against twenty lost leads.
3. **Set the fit grade** by count: all traits present is A, one missing is B, two missing is C, anything else is D.
4. **List intent actions** by reading the activity history of the same twenty wins. Which actions appeared in the two weeks before the first sales conversation? Rank them into strong (pricing page, comparison page, a reply to an email) and weak (blog visits, email opens).
5. **Set the intent grade**: 1 for two or more strong actions in the last 14 days, 2 for one strong action, 3 for weak actions only, 4 for none.
6. **Create two CRM fields**, fit grade and intent grade, plus a third calculated field for the quadrant. Build one automation per quadrant.
7. **Review the research queue weekly.** If the same kind of low-fit lead keeps turning up and buying, the fit list is out of date.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kestrel Payroll sells payroll software to independent restaurants. Its single score sends sales about ninety leads a month, and the two reps say most are a waste of a call.

The marketing lead exports twenty won deals. Seventeen have two or more locations. Sixteen pay tipped staff. Fifteen came from an owner or operations manager. Eighteen are in states the product already supports. Those four traits become the fit list. "Uses a modern point-of-sale system" appears in twelve wins and eleven losses, so it is dropped.

Reading the activity histories, three actions keep appearing before the first call: a pricing page view, a visit to the tip-pooling feature page and a click on the payroll-cost calculator. Those become strong intent actions.

Regraded, last month's ninety "qualified" leads fall out like this: 14 call now, 22 nurture, 19 research, 35 suppress. The research queue takes the marketing lead about ninety minutes. It turns up nine culinary students, six job seekers and four single-location cafes about to open a second site, which she upgrades to fit grade B by hand.

Reps now receive 18 leads instead of 90, the 14 call-now leads plus the four upgraded cafes, and can reach each one the same day.

## Common Mistakes

- **Converting the two grades back into one number** for a report. Report by quadrant instead.
- **Building the fit list from your ideal customer on a slide.** Use the deals that actually closed, even if they are less glamorous.
- **Using traits you cannot see at the lead stage.** A trait learned on the third call cannot route the first one.
- **Sending the research quadrant to sales "just in case."** That rebuilds the problem you removed.
- **Never revisiting the fit list.** Rerun the twenty-deal tally twice a year or whenever you change what you sell.

## Action Step

Open your CRM and list your last ten won deals in a spreadsheet with four columns: industry, size, role of the first contact, and how they first got in touch. Circle every value that appears seven or more times. Those circled values are the first draft of your fit list.

## Quiz

### Q1. A lead from a company that matches every fit trait has done nothing but open one newsletter in the past month. What should happen?
- [ ] Route to sales now, because a perfect-fit company is worth a call whatever its recent activity
- [ ] Suppress them until they request a demo
- [x] Keep them in nurture and alert sales the moment a strong intent action occurs
- [ ] Put them in the research queue

**Why:** High fit with low intent is the nurture quadrant: the right buyer at the wrong moment. The alert on rising intent is what stops them being forgotten.

### Q2. A trait appears in eighteen of your last twenty won deals and in seventeen of your last twenty lost leads. What do you do with it?
- [x] Leave it off the fit list, because it does not separate buyers from non-buyers
- [ ] Give it the highest weight on the fit list, because eighteen of twenty winners share it
- [ ] Use it as an intent signal instead
- [ ] Keep it but halve its points

**Why:** A fit trait is only useful if it is more common among wins than losses. One that describes nearly everyone tells you nothing about who will buy.

### Q3. Your research queue keeps showing single-site bakeries that are very active, and three of them have become customers this quarter. What is the right response?
- [ ] Suppress bakeries so the queue stays short
- [ ] Raise the intent threshold for all low-fit leads
- [ ] Send every low-fit lead to sales from now on
- [x] Rerun the won-deal tally, because the fit list may be missing a segment that now buys

**Why:** The research quadrant exists to catch signs that fit has shifted. Repeated wins from a "low-fit" group mean the list is out of date, not that the leads are wrong.
