---
id: "marketing-automation/pre-launch-qa-checklist"
title: "Test Before You Turn It On: A Pre-Launch QA Checklist for Automations"
track: "marketing-automation"
module: 8
order: 2
level: "advanced"
summary: "Run an eight-check pre-launch test with seeded contacts, release to a small share of traffic first, and log every change with a rollback you can perform in minutes."
objectives:
  - "Build test contacts that exercise every branch of an automation before real people enter it"
  - "Run an eight-item pre-launch checklist covering fallbacks, links, suppression, timing, exits and replies"
  - "Stage a rollout and write a change-log entry that includes a rollback plan"
builds_on:
  - "Atul Gawande — The Checklist Manifesto: short checklists catch routine errors in complex work"
tags: ["quality-assurance", "checklists", "staged-rollout", "change-log", "marketing-ops"]
updated: "2026-12"
---

## The Core Idea

Most automation failures are not exotic. They are a blank first name, a link to a staging page, a text message at 3 a.m., a customer who bought and kept getting the sales sequence. You already know all of these can happen. A checklist exists for exactly that kind of error: the one you know about and skip anyway because you were sure this build was simple.

## The Baseline

In *The Checklist Manifesto*, surgeon Atul Gawande separates two kinds of failure. One comes from not knowing enough. The other comes from failing to apply what you know, and in complex modern work, he argues, it has become the bigger problem, even among experts. Experience does not protect against it, because the missed step is usually boring and usually fine.

Drawing on aviation and surgery, he argues for checklists that are short, precise and used at defined pause points, moments where work stops until the list is done. A good checklist does not explain how to do the job. It covers only the few steps that are both easy to miss and costly when missed, and it is tested in real use and revised.

## The Upgrade

Gawande tells you what a good checklist looks like. He cannot give you the one for a marketing automation, so here it is, with two additions his setting did not need: a staged release and a rollback.

### Pause point 1: before activation

First create **test contacts, one per branch**. If the automation splits on "existing customer: yes or no" and then on "has phone number: yes or no", you need four. Use addresses you control, name them so they are obvious (for example `QA-NoPhone-Customer`), and exclude them from reporting. Include one deliberately incomplete contact with no first name and no company.

Then run eight checks. This is the kind Gawande calls a do-confirm list: build as usual, stop, confirm each line.

| # | Check | Pass means |
| --- | --- | --- |
| 1 | Branches | Each test contact took the path you expected, including the "none of the above" path |
| 2 | Merge fields | The incomplete contact received sensible fallback wording, no blanks or raw tokens |
| 3 | Links | Every link clicked on phone and desktop reaches the live page, with tracking intact |
| 4 | Suppression | Unsubscribed, opted-out, do-not-contact and current-customer test contacts were excluded where they should be |
| 5 | Timing | Delays are what you intended, and sends respect quiet hours in the recipient's time zone |
| 6 | Exits | A test contact who completed the goal partway through stopped receiving steps |
| 7 | Reply path | A reply to each message lands with a named person, and a reply stops the sequence if it should |
| 8 | Re-entry | You know whether a person can enter twice, and that is deliberate |

Any failed line stops the launch. A checklist you can override on a deadline is decoration.

### Pause point 2: staged release

Passing with test contacts proves the logic. It does not prove behavior with real, messy data. So release in stages:

1. Limit entry to a small share of traffic, roughly one in ten, using a random split or a narrow segment.
2. Hold until a set number of real people have completed the path (pick the number before launch; 20 to 50 suits most small accounts) or a set number of days has passed.
3. Inspect: error log, unsubscribes and complaints, replies, and five real contact timelines read start to finish.
4. Open to everyone only if nothing unexpected appears.

For a time-critical automation that cannot be throttled, such as an inquiry confirmation, stage by entry point instead: one form first, then the rest.

### Pause point 3: the change log

Before you close the tab, write one entry.

```
Date / who:
Automation (exact name):
What changed:
Why:
Tested with (contacts, checks passed):
Rollout stage and date to widen:
Rollback: exact steps to return to the previous state,
          and who may do it
```

The rollback line is the important one. Writing it forces you to keep the previous version, by cloning before editing, rather than overwriting it.

## How to Apply It

1. **Clone, do not edit live.** Make changes in a copy so the old version still exists.
2. **Create the test contacts** once and keep them; most branches recur across automations.
3. **Run the eight checks** with the checklist open, marking pass or fail per line.
4. **Fix and rerun the whole list**, not just the failed line. Fixes cause new faults.
5. **Launch to the small share** and put the review date in your calendar.
6. **Read five real timelines** at the review, then widen or roll back.
7. **Write the change-log entry** and update the automation's row in your register.

## Worked Example

*Hypothetical business; numbers are illustrative.* Brackenridge Windows fits replacement windows and doors. The marketer rebuilds the quote follow-up: an email at once, a text after one day if there is consent, and a call task for the consultant on day three. It branches on homeowner or renter and on SMS consent.

Four test contacts cover the branches, plus one with no first name. The checklist finds three faults. The no-name contact gets "Hi ," in the text (check 2). The day-one text is set to a fixed delay of 24 hours, so a quote requested at 11 p.m. produces an 11 p.m. text (check 5). And a test contact who books a consultation after the first email still receives the text asking them to book (check 6). She adds a fallback greeting, a send window of 9 a.m. to 7 p.m. local time, and an exit on "consultation booked", then reruns all eight.

The rollout goes to quote requests from one of three forms. After 30 completions she reads five timelines and finds renters replying, confused, to a message about booking a measuring visit. The branch logic was correct; the copy was not. She fixes the wording, widens to all forms, and logs the change with a rollback: reactivate the cloned previous version and pause the new one.

## Common Mistakes

- **Testing only with your own address.** You are a complete, tidy record. Test with incomplete and excluded contacts.
- **Letting the list grow to thirty lines.** People stop reading long lists. Keep the few checks that are easily missed and costly, and move the rest to build guidance.
- **Skipping the staged release for small edits.** A changed delay or filter can alter who enters. Any change to trigger, conditions or exits gets staged.
- **Describing rollback as "revert it".** Write the actual steps and confirm the old version still exists.
- **Having the builder test alone on important flows.** For anything touching customers or money, a second person runs the list.

## Action Step

Pick the next automation you plan to launch or edit. Create its test contacts, one per branch plus one incomplete record, and write the rollback line of the change-log entry before you touch the build.

## Quiz

### Q1. You change only the wait time between two emails in a live nurture sequence. What does this lesson say to do?
- [ ] Nothing further; timing edits are too small to matter
- [x] Run the checklist on a clone, then log the change with a rollback
- [ ] Rebuild the automation from scratch so no leftover settings interfere with the new timing
- [ ] Pause the whole account while the change settles

**Why:** Timing affects quiet hours and exits, so even a small edit goes through the checks and the change log, done on a clone so the old version survives.

### Q2. All eight checks pass with test contacts. Why still release to a small share first?
- [ ] Platforms penalize automations that launch to everyone
- [ ] Test contacts cannot receive SMS
- [ ] It makes the open rate look better
- [x] Test contacts prove the logic, but real records contain messy data and situations you did not anticipate

**Why:** Staging limits the damage from faults that only real data reveals, and reading real timelines finds problems such as wrong copy for a segment.

### Q3. Which test contact is most likely to expose a merge-field problem?
- [ ] A complete record for a long-standing customer with years of purchase history
- [ ] A contact in a different time zone
- [x] A record with the first name and company left empty
- [ ] A contact who has unsubscribed

**Why:** Fallback wording is only exercised when the field is missing, so an incomplete record is the one that shows blanks or raw tokens.
