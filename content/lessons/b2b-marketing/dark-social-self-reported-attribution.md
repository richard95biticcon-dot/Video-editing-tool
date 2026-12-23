---
id: "b2b-marketing/dark-social-self-reported-attribution"
title: "Dark Social: Find the Channels Your Attribution Software Cannot See"
track: "b2b-marketing"
module: 2
order: 4
level: "intermediate"
summary: "Add one open-text question to your hand-raiser forms, code the answers, and read them beside your software attribution to see what each misses."
objectives:
  - "Set up a required open-text attribution field and a coding scheme for the answers"
  - "Build a two-column monthly report comparing software attribution with buyer-stated source for the same opportunities"
  - "Interpret disagreements between the two views while accounting for the limits of self-report"
builds_on:
  - "Chris Walker (Refine Labs) — dark social and self-reported attribution"
tags: ["dark-social", "self-reported-attribution", "attribution", "measurement", "demand-creation"]
updated: "2026-12"
---

## The Core Idea

Your attribution software records only the clicks it can track, often just the final step before the form. Your buyer remembers the thing that made them care. These are usually different events, and budgets set on the first alone drift toward the channels that collect clicks and away from the ones that create the interest. Asking buyers directly gives you a second view, and the useful information is in where the two views disagree.

## The Baseline

**Dark social** is the label for sharing and influence that happens where click tracking cannot follow: a link pasted into a private message, a recommendation in a closed community, a podcast heard on a commute, a comment from a former colleague. The term predates its B2B use, but Chris Walker of Refine Labs made it central to B2B demand generation. His argument: much of what shapes a business purchase happens in these places, and then the buyer types your name into a search engine or the address bar. The software credits "organic search" or "direct", and the team concludes search is doing the work.

His remedy is **self-reported attribution**: put a question such as "How did you hear about us?" on the forms where buyers ask to talk, and compare the answers with what the software says.

## The Upgrade

Walker's advice is easy to agree with and easy to do badly. A dropdown that defaults to "Search engine" produces garbage, and a pile of free-text answers that nobody reads produces nothing. There is also an over-correction to avoid: treating what buyers say as the new single truth. Human memory has its own distortions. Here is the working method.

### Part 1: The field

- Put it only on **hand-raiser forms**: demo, pricing, contact sales.
- Make it **required** and **open text**. Dropdowns teach you only the options you already thought of.
- Word it to invite detail: `How did you hear about us? (The more specific, the better.)`
- Have sales ask the same question on the first call. People say more than they type.

### Part 2: The coding scheme

Once a month, read every answer and assign one primary code. Keep the list short.

| Code | Use when the answer mentions |
| --- | --- |
| Word of mouth | A colleague, peer, customer, former employer, consultant |
| Community | A named forum, chat group, association, private group |
| Podcast or video | A show, episode, channel, by you or someone else |
| Social feed | A post or person on a social platform |
| Event | Conference, meetup, webinar, trade show |
| Search | "Googled it", a search engine, an AI assistant |
| Review site or directory | A named comparison or review source |
| Prior use | Used the product at a previous company |
| Outbound | An email or call from your team |
| Unclear | "Online", "internet", blank-equivalent answers |

Rules: code what they wrote, not what you hope. If two sources are named, code the first mentioned and keep the full text. If "Unclear" exceeds about a fifth of answers, improve the prompt wording.

### Part 3: The two-column report

For the same set of opportunities, set the two views side by side.

```text
Opportunities created this month: ___

Source               Software says    Buyer says
Organic search            __              __
Direct                    __              __
Paid search               __              __
Paid social               __              __
Word of mouth             n/a             __
Community                 n/a             __
Podcast or video          n/a             __
Event                     __              __
...
```

### Part 4: Reading disagreements

| Pattern | Likely meaning | Action |
| --- | --- | --- |
| Software: organic or direct. Buyer: podcast, community, word of mouth | Demand was created somewhere untracked and captured by search | Protect or grow the stated source; do not credit search with creating the demand |
| Software: paid social. Buyer: "a colleague told me" | The ad was a late reminder, not the origin | Keep the ad's role modest when judging it |
| Software and buyer agree | A reasonably solid signal | Fund with more confidence |
| Buyer names a channel you do not invest in | Something is working without you | Investigate before spending; talk to three of those buyers |

### Part 5: The limits

Self-report over-weights what is **recent** and what is **memorable**. A conference last week beats a year of newsletters. The person filling in the form may be one member of a buying group and not the one who first heard of you. And small counts swing wildly: with twenty opportunities, two answers are ten percent. Use rolling three-month totals, and treat self-report as a second lens for locating blind spots, not as a replacement ledger.

## How to Apply It

1. Add the required open-text field to every hand-raiser form, and map it to a field on the contact and opportunity records.
2. Add the same question to the first-call script with a place to record the answer.
3. Write your code list (start with the ten above) and one line defining each.
4. At month end, export opportunities with both the software source and the raw answer. Code each answer.
5. Fill in the two-column report and mark every row where the views differ by more than a few opportunities.
6. Apply the disagreement table to each marked row and write one sentence on what you will do.
7. Wait for three-month rolling totals before moving significant budget.

## Worked Example

Pantryboard is a hypothetical maker of stock-ordering software for restaurant and hotel groups. Numbers are illustrative. Over one quarter it created 60 opportunities from demo requests.

| Source | Software says | Buyer says |
| --- | --- | --- |
| Organic search | 26 | 7 |
| Direct | 17 | 0 |
| Paid search | 11 | 4 |
| Paid social | 6 | 2 |
| Word of mouth | n/a | 19 |
| Hospitality operators' community | n/a | 12 |
| Podcast (industry show the founder guests on) | n/a | 9 |
| Prior use | n/a | 4 |
| Unclear | n/a | 3 |

The software credits 43 of 60 to organic and direct. Buyers credit 40 of 60 to word of mouth, one community and a podcast. The team had been about to cut the founder's podcast appearances as "unmeasurable" and add search budget.

Reading it with the rules: search is capturing demand created elsewhere, so the search budget stays level instead of growing. Podcast guesting continues and is logged by episode date so later spikes in mentions can be checked. The community is one Pantryboard does not participate in, so the marketer interviews three of the twelve buyers before doing anything there.

## Common Mistakes

- **Using a dropdown.** You only learn about the channels you listed. Use open text and code afterward.
- **Making the field optional.** The buyers who skip it are not a random sample. Require it, and keep the rest of the form short.
- **Swapping one single truth for another.** Self-report has recency and memory bias. Keep both columns in the report.
- **Acting on one month.** Small numbers mislead. Use rolling three-month totals.

## Action Step

Add the field `How did you hear about us? (The more specific, the better.)` to your demo request form as a required open-text question, and create the ten-code list in a shared sheet with a one-line definition for each. If the form is not yours to edit, write the request to its owner now, including the exact wording.

## Quiz

### Q1. Software attributes 70 percent of opportunities to organic search and direct traffic. Self-report for the same opportunities is dominated by "a peer recommended you" and one industry newsletter. What is the soundest conclusion?
- [ ] The self-report answers contradict the software, so they are unreliable and should be dropped
- [ ] Search engine optimization is creating most of the demand
- [x] Search and direct are capturing demand that referrals and the newsletter created
- [ ] The tracking software is broken and should be replaced

**Why:** Buyers who hear of you elsewhere arrive by typing your name. The software sees the arrival; the buyer reports the origin. Both are accurate about different moments.

### Q2. In a month with 14 opportunities, three buyers mention a trade show you attended the week before. Your manager wants to triple the events budget. What is the best response?
- [ ] Agree, since buyers have stated the source directly
- [x] Wait for rolling three-month data, since the count is small and recent events are over-remembered
- [ ] Refuse, because events cannot be tracked by software
- [ ] Recode the three answers as "Unclear"

**Why:** Self-report is biased toward recent, memorable touches, and three answers out of fourteen is too few to carry a budget decision.

### Q3. Which form design gives the most useful self-reported attribution data?
- [ ] An optional dropdown with eight channel choices
- [ ] A required dropdown that defaults to "Search engine"
- [ ] An optional open-text field at the end of a twelve-field form
- [x] A required open-text field on a short hand-raiser form

**Why:** Open text reveals sources you did not anticipate, and requiring it avoids a skewed sample of only the buyers who choose to answer.
