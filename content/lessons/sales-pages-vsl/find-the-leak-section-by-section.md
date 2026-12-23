---
id: "sales-pages-vsl/find-the-leak-section-by-section"
title: "Find the Leak: Read a Long-Form Page Section by Section"
track: "sales-pages-vsl"
module: 8
order: 2
level: "advanced"
summary: "Set up five on-page measures, read them as a chain, and use a leak table to name the section that is losing buyers and the first fix to try."
objectives:
  - "Instrument a sales page or VSL with five first-party events that mark the boundaries between sections"
  - "Calculate step-to-step pass rates and identify the weakest link in the chain"
  - "Use a leak table to connect a weak measure to a likely section and a first fix"
builds_on:
  - "Claude Hopkins — Scientific Advertising: keyed coupons that let the response to each advertisement be traced and compared"
tags: ["page-diagnosis", "scroll-depth", "video-retention", "first-party-data", "conversion-analysis"]
updated: "2026-12"
---

## The Core Idea

A conversion rate tells you a page is underperforming. It cannot tell you where. A long-form page is a sequence of handoffs, and each handoff can be counted. Count them, find the one where the most people who should have continued did not, and you know which section to rewrite instead of rewriting all of them.

## The Baseline

In *Scientific Advertising*, Claude Hopkins argued that advertising should be judged by traced results rather than opinion. His tool was the keyed coupon: each advertisement carried a coupon with a distinct code, so when replies came in, the advertiser could count exactly which ad, publication or headline had produced them. Two appeals could then be compared on returns instead of on which one the client liked.

Keying answers one question: which whole ad worked better. That was the right unit when an ad was a single printed panel.

## The Upgrade

A sales page with twelve sections and an order form is not one unit. Two pages can convert at the same rate for opposite reasons: one loses everybody at the top, the other holds them to the offer and loses them at the price. Keying the whole page hides that. The upgrade is to key the *inside* of the page.

### The five measures

Each is an event your own page fires, recorded by your own analytics or video host. Because they do not depend on following a person across other sites, they keep working when ad-platform attribution is patchy.

| # | Measure | How to define it |
| --- | --- | --- |
| 1 | Engagement start | Share of visitors who scroll past the first screen, or press play |
| 2 | Reached the offer | Share of starters who scroll to the offer section, or are still watching when the offer begins |
| 3 | Button click | Share of offer-reachers who click any order button |
| 4 | Form start | Share of clickers who begin filling in the order form |
| 5 | Purchase | Share of form-starters who complete payment |

Read each as a pass rate from the step before, not as a share of all visitors. That is what makes sections comparable.

### The leak table

| Weak pass rate | Section most likely at fault | First fix to try |
| --- | --- | --- |
| 1. Engagement start | First screen; mismatch with the ad or email | Align headline with the source's promise; make the next step obvious |
| 2. Reached the offer | Lead, problem, mechanism or proof; a belief the page skipped | Find the exact drop point; cut or add proof there |
| 3. Button click | Offer section, price reveal, guarantee | Clarify what is included; move the guarantee beside the price |
| 4. Form start | Mismatch between button and form; surprise at totals | Restate offer and total on the form; match button wording |
| 5. Purchase | Form length, payment options, errors | Remove unused fields; test the form on a phone |

### Which link is the leak?

You rarely have a trustworthy outside benchmark, so use two internal comparisons:

- **Against your own history or another source.** A step that is much worse for one traffic source than another is a fit problem at that step.
- **Shape, not just level.** Within step 2, a gradual slope is normal attrition. A cliff, where a large share leaves within one section or within a few seconds of video, marks a specific fault.

**Decision rule:** fix the earliest cliff first. A repair upstream changes who arrives downstream, so later numbers are not stable until earlier ones are.

## How to Apply It

1. **Mark the boundaries.** Add scroll events at the end of the first screen and the top of the offer section, and click events on every order button. For a VSL, note the timestamp where the offer begins.
2. **Collect at least two weeks** of data, split by traffic source and by device.
3. **Build the chain.** Write the count at each step and divide each by the one before.
4. **Locate cliffs.** Within step 2, check scroll depth in smaller bands or the video retention graph for any sudden fall.
5. **Look up the leak table** and write a one-sentence diagnosis: which section, which evidence, which first fix.
6. **Watch five session recordings** or run two cold reads of the suspect section to confirm the reason before you rewrite.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northstitch sells a $249 pattern-drafting programme for home sewers through a 22-minute VSL with the full letter underneath. The offer starts at minute 14. Over three weeks, 5,000 visitors arrive from paid social, and 55 buy: 1.1%. The owner, Callum, plans to rewrite the opening.

The chain says otherwise:

| Step | Count | Pass rate |
| --- | --- | --- |
| Visitors | 5,000 | - |
| Pressed play or scrolled | 3,100 | 62% |
| Reached the offer | 620 | 20% |
| Clicked a button | 248 | 40% |
| Started the form | 211 | 85% |
| Purchased | 55 | 26% |

Step 2 looks worst at first glance, so he opens the retention graph. It slopes steadily with no cliff; viewers thin out the way they do in any long video. Step 5 is different. People who watched 14 minutes, clicked and began typing are abandoning three times out of four.

He completes a test order on his phone. The form asks for a full postal address for a digital product, and the total shows a tax line that the page never mentioned. The leak table points to form length and surprise at totals. He removes the address fields, shows the tax-inclusive total on the page and the form, and leaves the VSL untouched. He will re-read the chain after two more weeks before deciding whether the opening needs work at all.

## Common Mistakes

- **Reading every step as a share of all visitors.** Late steps always look tiny that way. Use step-to-step pass rates.
- **Rewriting the top because it is the top.** Check the chain first; the fault is often near the money.
- **Blending sources and devices.** A leak on phones from one ad set disappears in the average. Split before you read.
- **Treating a slope as a cliff.** Gradual loss over a long page is expected. Act on sudden drops.
- **Changing three sections at once.** You will not know which change moved the number. Fix the earliest cliff, then re-measure.

## Action Step

Draw the five-step chain for your page on one sheet. Fill in whatever counts you already have from your analytics, video host and checkout, and write "not tracked" beside any step you cannot fill. For each gap, note the one event you need to add. That list is your instrumentation task for this week.

## Quiz

### Q1. Your page shows 70% engagement start, 45% reaching the offer, 6% button clicks from those who reach it, and 60% of form-starters purchasing. Where do you look first?
- [ ] The first screen and headline
- [ ] The order form fields
- [ ] The lead and problem section
- [x] The offer section, price reveal and guarantee

**Why:** People are reaching the offer in good numbers and then not clicking. The leak table links a weak button-click rate to how the deal is presented.

### Q2. Two cliffs appear: one at the handoff from the lead to the mechanism section, and one on the order form. Which do you fix first, and why?
- [x] The earlier one, because changing it alters who reaches the later steps
- [ ] The order form, because it is closest to revenue
- [ ] Both together, to save a testing cycle
- [ ] Neither, until an industry benchmark confirms they are abnormal

**Why:** Downstream pass rates depend on who arrives. Fixing upstream first gives you stable numbers to judge the later step.

### Q3. Why does this method hold up when ad-platform tracking is incomplete?
- [ ] It estimates the missing conversions with a statistical model of past buyers
- [x] Every measure is an event on your own page, video player or checkout
- [ ] It relies on visitors self-reporting where they came from
- [ ] It uses only total sales, which are always known

**Why:** Scrolls, plays, clicks and form events are recorded first-hand on your own property, so they do not depend on cross-site identifiers.
