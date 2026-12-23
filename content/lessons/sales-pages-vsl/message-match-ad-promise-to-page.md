---
id: "sales-pages-vsl/message-match-ad-promise-to-page"
title: "Message Match: Carry the Ad's Promise onto the Page Without a Jolt"
track: "sales-pages-vsl"
module: 3
order: 2
level: "intermediate"
summary: "Score every traffic source against your page opening on four elements, decide which sources need their own opening, and track the fix with two on-page numbers."
objectives:
  - "Check promise, wording, visual and offer terms for each traffic source using a match table"
  - "Decide when a new ad angle needs its own page opening instead of a shared one"
  - "Use bounce rate and first-scroll rate by source to confirm whether the match is working"
builds_on:
  - "Oli Gardner (Unbounce): message match between ad and landing page"
tags: ["message-match", "landing-pages", "traffic-sources", "bounce-rate", "ad-to-page"]
updated: "2026-12"
---

## The Core Idea

A click is a small act of trust: the visitor believed a specific promise and came to collect on it. If the top of your page talks about something else, they assume they are in the wrong place and leave, however good the page is. The opening has to continue the sentence the ad started.

## The Baseline

Oli Gardner, co-founder of Unbounce, popularised the term **message match**: the headline of a landing page should echo the wording and the promise of the ad that sent the visitor. An ad reading "Free 14-day trial of payroll software for restaurants" should land on a page whose headline says much the same thing, not on a generic homepage headed "Smarter business tools".

The reasoning is practical. A visitor decides within moments whether the page is what they clicked for. Repeating the ad's words confirms it. Gardner paired this with a related point about design: the look of the page should also feel continuous with the ad.

## The Upgrade

The baseline is usually applied as "make the headline match the ad". That misses three things. A long sales page receives traffic from several sources at once, each making a different promise. The headline is only one of four places a mismatch can appear. And the usual way of judging the fix, conversion data inside the ad platform, is often incomplete now that browsers and consent rules limit tracking.

### The match table

List every source that sends meaningful traffic. For each one, compare the last thing the visitor saw with the first screen of the page. Score 1 for a match, 0 for a miss.

| Element | The question to ask |
| --- | --- |
| **Promise** | Is the outcome on the page the same outcome the ad or email offered? |
| **Wording** | Do the key nouns and phrases from the ad appear in the headline or subhead? |
| **Visual** | Does the page show the same product, person or scene, in a similar style? |
| **Offer terms** | Are the price, discount, trial length, bonus or deadline in the ad restated near the top? |

Offer terms are also a matter of honesty. If the ad says "20% off this week", the page must show that discount and its real end date. A term that disappears after the click is bait, not a formatting slip.

### The own-opening rule

Not every miss needs a new page. Use this rule:

```
Promise matches, wording or visual misses
    -> keep the shared page; swap the headline, subhead and hero image
       for that source.

Promise misses (different outcome, different problem or different reader)
    -> build a separate opening for that source: first screen plus the
       lead, down to the point where the shared argument begins.

Offer terms miss
    -> fix immediately, whatever the traffic volume.
```

A separate opening is a copy of the page with a different top, not a new page from scratch. The mechanism, proof and offer sections stay shared.

### The measure

Tag every link with a source label (UTM parameters work in most analytics tools) and read two first-party numbers for each source:

- **Bounce rate:** the share of visits that leave without interacting. Analytics tools define it slightly differently, so read it from one tool throughout.
- **First-scroll rate:** the share of visits that scroll past the first screen. Set a scroll event at roughly one screen of depth.

Both are recorded on your own page, so they hold up when the ad platform cannot see what happened after the click. Compare sources with each other, not with an outside benchmark. A source whose first-scroll rate sits far below your best source has a match problem or an audience problem, and the table tells you which.

## How to Apply It

1. List your traffic sources and the share of visits each one sends.
2. For each, paste the ad, email or post text next to a screenshot of the page's first screen as it appears on a phone.
3. Score the four elements. Write down the exact phrase that mismatches.
4. Apply the own-opening rule to every miss. Fix any offer-terms miss first, even on a source that scores 3.
5. Add source tags to every link and a first-scroll event to the page.
6. After two weeks, or once each source has a few hundred visits, compare bounce and first-scroll rates by source and re-score the weakest.

## Worked Example

Hypothetical business: **Pawprint Kitchen**, a fresh dog food subscription with one long sales page headed "Real food, delivered. Fresh meals your dog will love." All figures are illustrative.

| Source | What the visitor saw | Promise | Wording | Visual | Terms | Score |
| --- | --- | --- | --- | --- | --- | --- |
| Search ad | "Fresh dog food delivery, 50% off first box" | 1 | 1 | 1 | 0 | 3 |
| Social video ad | "My dog refused kibble for a year. Then this." | 0 | 0 | 0 | 1 | 1 |
| Vet newsletter | "Meal plans for dogs with sensitive stomachs" | 0 | 0 | 1 | 1 | 2 |

The search ad's 50% offer was only mentioned far down the page, so the team added a line under the headline: "50% off your first box, applied at checkout." That was fixed the same day.

The social video promised a cure for a picky eater, a different problem from "fresh food, delivered". It got its own opening: the headline "For the dog who walks away from the bowl", the same dog from the video as the hero image, and three paragraphs on picky eating before rejoining the shared page. The vet newsletter got a third opening about sensitive stomachs.

Three weeks later the video traffic's first-scroll rate had moved from 31% to 54% and its bounce rate from 68% to 49%, while search traffic was unchanged at 61% first-scroll. The gap between sources had narrowed, which is what a match fix should produce.

## Common Mistakes

- **Matching only the headline.** A matching headline over a different image and a missing discount still jolts. Check all four elements.
- **One opening for every angle.** A headline vague enough to fit five ads matches none of them. Split when the promise differs.
- **Rewriting the ad to fit the page.** If the ad angle is earning cheap clicks from the right people, change the page opening, not the ad.
- **Judging by purchases alone.** Sales per source take a long time to accumulate. Bounce and first-scroll respond within days and tell you about the opening specifically.
- **Letting terms drift.** A promotion ends, the ad keeps running. Review offer terms whenever a deadline passes.

## Action Step

Take your highest-volume traffic source. Put its ad or email text beside a phone screenshot of your first screen, score the four elements, and write the replacement headline and subhead that would lift the score to 4.

## Quiz

### Q1. Your page promises "Launch your online shop in a weekend". A new ad angle, "Stop losing sales to abandoned carts", is getting cheap clicks but bounces heavily. What should you do?
- [ ] Pause the ad, since it does not fit the page
- [x] Give that ad its own opening, then rejoin the shared page
- [ ] Add the phrase "abandoned carts" to the existing headline so the wording matches
- [ ] Change the hero image to match the ad's colours

**Why:** The ad promises a different outcome to a different reader, so the promise misses; the rule calls for a separate opening rather than a wording patch.

### Q2. An ad offers "First month free". The page headline matches the ad's promise and wording, but the free month is mentioned only in the FAQ. How urgent is the fix?
- [ ] Low, because three of four elements match
- [ ] It depends on how much traffic the ad sends compared with your other sources
- [ ] Not needed, since the FAQ covers it
- [x] Immediate, because a vanishing term reads as bait

**Why:** Offer terms are an honesty issue as well as a conversion issue, so a miss is fixed at once regardless of volume.

### Q3. Your ad platform reports almost no conversions for a source, but your own analytics show that source has your highest first-scroll rate and lowest bounce rate. What is the most reasonable reading?
- [ ] The opening is failing for that source
- [ ] The source should be cut
- [x] The opening is working there; the platform's conversion count is probably incomplete
- [ ] First-scroll rate is unreliable whenever it disagrees with the ad platform

**Why:** Bounce and first-scroll are measured on your own page and speak directly to the opening; platform conversion counts can be missing for tracking reasons and need checking against your own order data.
