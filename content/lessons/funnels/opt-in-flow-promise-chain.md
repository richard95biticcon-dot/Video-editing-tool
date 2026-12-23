---
id: "funnels/opt-in-flow-promise-chain"
title: "Design the Opt-In Flow as One Promise Kept Across Four Handoffs"
track: "funnels"
module: 4
order: 1
level: "intermediate"
summary: "Audit your opt-in flow at four handoffs, repair any point where the promise changes or vanishes, and judge the flow by how many new leads actually use what they asked for."
objectives:
  - "Break an opt-in flow into four handoffs and locate the one where leads are lost"
  - "Run a promise-chain check that compares the wording a lead sees at each handoff"
  - "Measure consumption rate and use it alongside opt-in rate to judge the flow"
builds_on:
  - "Russell Brunson — DotCom Secrets: the lead squeeze funnel, an opt-in page followed by a thank-you page"
tags: ["opt-in-flow", "lead-capture", "message-match", "consumption-rate", "funnel-audit"]
updated: "2026-12"
---

## The Core Idea

An opt-in is a promise, and a lead only becomes useful when that promise is kept all the way to the moment they use what they asked for. Most flows lose people in the gaps between assets, where the wording shifts or nobody says what happens next. Check the gaps, not just the pages, and count the people who consumed the thing rather than the people who typed an email.

## The Baseline

In *DotCom Secrets*, Russell Brunson describes the lead squeeze funnel, one of the simplest funnels there is: a focused page whose only job is to collect a contact in exchange for something specific, followed by a thank-you page. The opt-in page has no menu and no side offers. The visitor either takes the trade or leaves.

The model is sound, and its discipline is worth keeping: one page, one ask. Its usual measure is the opt-in rate, the share of visitors who submit the form.

## The Upgrade

A two-page picture makes you look at two pages. The losses happen in the four places where the lead is passed along.

| Handoff | From and to | What breaks |
| --- | --- | --- |
| 1 | Source (ad, post, link) to opt-in page | The page headline describes something different from what was clicked |
| 2 | Opt-in page to thank-you page | A generic "Thanks, you are subscribed" with no mention of the thing requested |
| 3 | Thank-you page to delivery | The email arrives late, from an unfamiliar sender, under a subject line the lead does not recognise |
| 4 | Delivery to first follow-up | The next email changes the subject entirely, or pitches before the lead has opened anything |

**The promise-chain check.** Write the promise once as a short phrase containing three anchors: the *thing* (what they get), the *result* (what it does for them) and the *size* (how long it is or how long it takes). Then read the exact words a lead sees at each of the five points: source, page headline, thank-you headline, delivery subject line, first follow-up. Score each point:

- **2** — all three anchors appear in recognisably the same words
- **1** — the idea is there but the words changed (a "warm-up" became a "guide", "5 minutes" disappeared)
- **0** — the promise is absent or a different one has taken its place

Any 0 is a broken link; fix it before anything else. Any 1 is a leak; restore the original words. Leads do not study your funnel. They scan for the phrase they clicked on, and when it is missing they assume they are in the wrong place.

**The metric changes too.** Opt-in rate tells you handoff 1 worked. It says nothing about the other three. Add:

```text
Consumption rate = new leads who opened or used the promised item within 7 days
                   / new leads in the same period
```

Count it with something you record first-hand: clicks on the delivery link, a reply, a login, video plays on a page you host. Email open figures are inflated by privacy features in some mail apps, so treat opens as a rough signal and prefer clicks. A flow with a high opt-in rate and a low consumption rate is producing a list of people who have not yet received any value from you, which is a poor base for every later step.

## How to Apply It

1. **Write the promise phrase** with its three anchors. Keep it under fifteen words.
2. **Go through the flow yourself on a phone** using a fresh email address. Screenshot the source, the page, the thank-you page, the delivery email in your inbox list, and the first follow-up.
3. **Score each of the five points** 0, 1 or 2 against the phrase. Note the time between submitting the form and the delivery email arriving.
4. **Repair the lowest score first.** Usually that means rewriting one headline or one subject line so it repeats the anchors.
5. **Make the thank-you page point at delivery.** Say where the item is, what the sender name and subject line will be, and what to do in the first two minutes. Better still, put the item on the page as well.
6. **Hold the first follow-up to the same subject.** Its job is to help the lead use the item: one tip, one question, one next step.
7. **Record consumption rate weekly** per traffic source for four weeks and compare it with the week before the repairs.

## Worked Example

*Hypothetical business; numbers are illustrative.* Lectern Studio is a two-coach practice that trains people to speak in public. Its lead flow starts with a short video for people who dread presenting at work.

Promise phrase: **"The 5-minute warm-up for a steady voice."** Thing: warm-up. Result: steady voice. Size: 5 minutes.

| Point | What the lead saw | Score |
| --- | --- | --- |
| Source video caption | "Get my 5-minute warm-up for a steady voice" | 2 |
| Page headline | "Free Speaking Guide From Lectern Studio" | 1 |
| Thank-you headline | "Thanks for subscribing!" | 0 |
| Delivery subject | "Welcome to the Lectern newsletter" (arrived 40 minutes later) | 0 |
| First follow-up | "Book your first coaching session" | 0 |

In a month, 1,000 visitors produced 310 opt-ins, a figure the owner was pleased with. Only 62 clicked through to the warm-up: a consumption rate of 20 percent.

The repairs took an afternoon. The page headline repeated the caption. The thank-you page read "Your 5-minute warm-up is below, and a copy is on its way from Marit at Lectern", with the warm-up video embedded. The delivery email was set to send immediately with the subject "Your 5-minute warm-up for a steady voice". The first follow-up, two days later, asked "Which of the four exercises felt strangest?" and invited a reply; the coaching offer moved to the email after that.

The following month the studio tracked 300 opt-ins and 171 leads who played the warm-up, a consumption rate of 57 percent, and started receiving replies it could answer personally.

## Common Mistakes

- **Auditing from the desktop builder.** You see pages, not gaps. Go through the live flow on a phone with a new address.
- **Improving the words as you go.** A "better" headline at step two that differs from the ad reads as a different offer. Repeat first, polish later, and polish every point together.
- **Treating the thank-you page as a receipt.** It is the handoff to delivery. Tell the lead exactly what to look for and where.
- **Celebrating opt-in rate alone.** Report it next to consumption rate, or you will optimise for unread downloads.
- **Pitching in the first follow-up.** If the lead has not used the item, the pitch rests on nothing. Help them consume it, then make the offer.

## Action Step

Opt in to your own main lead flow on your phone with an email address you have never used there. Take the screenshots (add the first follow-up when it arrives), write your promise phrase at the top of a note, and score each screenshot 0, 1 or 2. Rewrite the lowest-scoring line so it carries all three anchors, and publish that one change today.

## Quiz

### Q1. Your opt-in page converts well, but few new leads ever click the download link. The delivery email goes out within a minute. Where should you look first?
- [ ] The ad creative, because a high opt-in rate suggests the wrong people are clicking
- [ ] The opt-in form, because it has too many fields
- [x] The thank-you page and delivery subject line, to check they repeat the promise
- [ ] The sales page, because the offer is unclear

**Why:** A strong opt-in rate shows handoff 1 works. Low consumption with prompt delivery points to handoffs 2 and 3, where the promise often disappears from the wording.

### Q2. A colleague wants to rename the lead magnet from "checklist" to "blueprint" on the opt-in page only, because it sounds more valuable. What does the promise-chain check say?
- [x] Change it at every point or not at all; a mismatch reads as a new offer
- [ ] Do it, because the opt-in page is the one place where the decision is made
- [ ] Do it, as long as the file itself stays the same
- [ ] Never change the name of a lead magnet once it is live

**Why:** The check scores consistency across all five points. A new word at one point drops that link to a 1 and makes leads doubt they are in the right place.

### Q3. Flow A turns 40 percent of visitors into leads, and 15 percent of those leads click through to the promised item within a week. Flow B turns 25 percent into leads, and 60 percent of them click through. From 1,000 visitors each, which flow is keeping its promise to more people?
- [ ] Flow A, because it adds 400 leads against 250
- [ ] Flow A, because a larger list catches up on consumption over time
- [ ] Neither; the two are equal once the opt-in rate is taken into account
- [x] Flow B, with 150 leads who used the item against 60

**Why:** Consumption rate times leads gives the people who received what they asked for: 400 x 0.15 = 60 for A and 250 x 0.60 = 150 for B. Every later funnel step depends on that group, not on the size of the list.
