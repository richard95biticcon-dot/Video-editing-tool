---
id: "conversion-optimization/session-recordings-heatmaps-tagging-protocol"
title: "Watch Real Sessions Without Fooling Yourself: A Tagging Protocol for Recordings and Heatmaps"
track: "conversion-optimization"
module: 2
order: 4
level: "beginner"
summary: "Review recordings with a sampling rule, five fixed tags and a count threshold, so you finish with counted findings and a question to ask visitors about each."
objectives:
  - "Choose a sample of recordings that answers one question instead of watching at random"
  - "Tag sessions with five observable behaviors and count them against a threshold"
  - "Pair each behavioral finding with a question that uncovers the reason behind it"
builds_on:
  - "Established practice in conversion research: click maps, scroll maps and session replays"
tags: ["session-recordings", "heatmaps", "conversion-research", "tagging-protocol", "qualitative-data"]
updated: "2026-12"
---

## The Core Idea

Watching recordings feels like research, but an unstructured hour of it mostly produces one vivid story you will repeat in meetings. Treat recordings as data instead: decide whose sessions to watch, mark the same few behaviors in every one, and count. A behavior you saw in 12 of 25 sessions is a finding. A behavior you remember is an anecdote.

## The Baseline

Three tools make up this method, and they have been standard in conversion research for many years. The first two are kinds of heatmap: a picture of a page shaded by how much activity each part receives.

- **Click maps** aggregate where visitors click or tap on a page. They reveal attention on elements you did not expect, and clicks on things that are not links.
- **Scroll maps** show how far down the page visitors get, which tells you what share of people ever saw a given section.
- **Session replays** reconstruct one visitor's movements, scrolling, taps and typing activity as a video-like playback.

The usual instruction is to look at these and note where people struggle. That is correct as far as it goes. The tools show real behavior from real visitors in their own setting, which no survey or lab session can match.

## The Upgrade

The method fails in a predictable way. Human memory favors the dramatic: the visitor who clicked a dead image fourteen times will dominate your notes even if no one else did it. Random viewing adds a second problem, since most sessions are people who left within seconds or converted smoothly, and neither teaches you much. Three rules fix both.

### 1. Sampling rule: one segment, one step, then gone

Before opening the tool, write a filter in this form:

```text
Sessions from [one segment] that reached [one step] and left without [the next step].
```

For example: phone visitors from paid social who reached the pricing page and left without starting checkout. Take the step from your analytics, where the drop-off is largest. Watch 25 sessions in the order the tool lists them. Do not skip the boring ones; skipping is how the sample gets biased toward drama.

### 2. Five fixed tags

Mark each session for the presence of these, and nothing else:

| Tag | What you can observe |
| --- | --- |
| H — Hesitation | Activity stops for several seconds near a decision point, or the pointer circles an element |
| R — Repeated clicks on a non-link | Two or more taps on text, an image or an icon that does nothing |
| F — Form retry | A field is cleared and retyped, or submit is pressed and an error returns |
| S — Back-and-forth scrolling | The visitor scrolls down, back up and down again past the same area |
| A — Abandoned field | The last interaction before leaving was inside a form field |

Every tag is something a second person could verify by watching the same session. "Seemed confused" is not a tag. Record *where* each one occurred.

### 3. Count threshold

A tag at a given location becomes a finding only when it appears in at least 5 of the 25 sessions. That one-in-five line is a working convention, not a statistical test: it is low enough to catch real patterns and high enough to exclude one-offs. Below it, note the item and move on. Check heatmaps afterwards to see whether the aggregate picture agrees.

### Then pair each finding with a question

A recording shows what happened and nothing about why. Hesitation at a price could mean it is too high, unclear, or simply being compared with a competitor's tab. So each finding leaves the session with a question attached, to be put to visitors in a poll or a user test. The finding is not done until the question is written.

One further duty: recordings capture people. Mask form inputs and anything personal in the tool's settings, confirm your consent notice covers recording, and remember that privacy rules differ by country. This is educational, not legal advice.

## How to Apply It

1. **Write the filter sentence** using the largest drop-off step from your analytics.
2. **Prepare a tally sheet**: one row per session, five tag columns, one location column.
3. **Watch 25 sessions in list order** at increased playback speed, slowing down around the step in question.
4. **Tag and locate.** Enter a letter and a place ("H — shipping options") each time. No commentary yet.
5. **Count by tag and location.** Keep anything at five or more.
6. **Cross-check with the click or scroll map** for the same page and segment.
7. **Write a finding and a question** for each survivor, and hand the question to your next poll or usability session.

## Worked Example

*Hypothetical business; numbers are illustrative.* Lantern Tutors matches secondary-school students with online maths tutors. Parents choose a tutor, then book a free trial lesson. Analytics shows that many phone visitors open a tutor profile and leave without tapping "Book trial".

Filter: phone sessions from search that reached a tutor profile and left without starting a booking. The marketer tags 25 in list order. The tally:

| Tag and location | Sessions |
| --- | --- |
| R — tapping the tutor's star rating | 9 |
| S — scrolling between availability and price | 7 |
| H — pausing at "Book trial" | 6 |
| F — any form retry | 0 |
| R — tapping the tutor's photo | 2 |

Three items clear the threshold. The session she remembered most, a visitor tapping the photo eight times, falls below the line and is dropped.

Each finding gets its question:

- Nine of 25 tapped the rating. *What were you hoping to see when you tapped the stars?*
- Seven of 25 scrolled between availability and price. *Was anything unclear about when lessons happen or what they cost?*
- Six of 25 paused at the button. *What would you want to know before booking a trial?*

The click map confirms the rating as the most-tapped non-link on the profile. She adds the first question to a profile-page poll and makes no page changes yet.

## Common Mistakes

- **Watching whatever the tool shows first.** Without a filter you sample mostly bounces. Write the filter sentence before you log in.
- **Tagging interpretations.** "Frustrated" and "lost" are guesses. Tag only the five observable behaviors.
- **Reporting the best story.** If it did not reach five of 25, it does not go in the findings.
- **Jumping from finding to redesign.** You know what, not why. Ask the paired question first.
- **Reading a scroll map as interest.** It shows how far people got, not whether they read or cared.

## Action Step

Write your filter sentence for the single largest drop-off on your site. Build the tally sheet with five tag columns and a location column, then watch and tag the first five matching sessions. Note which tag-location pair is leading, and draft the question you would ask about it.

## Quiz

### Q1. You watch 25 filtered sessions. In one, a visitor furiously taps a product image a dozen times. In six others, visitors scroll up and down between the size guide and the price. What goes in your findings?
- [ ] Both, because the image tapping was the most striking behavior
- [ ] The image tapping only, because intensity signals a serious problem
- [x] The scrolling only, because it met the threshold and the image tapping did not
- [ ] Neither, because recordings cannot produce findings

**Why:** Findings are set by how many sessions show a behavior, not by how memorable one session was. Six of 25 clears the threshold; one does not.

### Q2. Eight of 25 sessions show hesitation at the shipping-cost line. What is the correct next step?
- [ ] Remove the shipping-cost line from the page
- [ ] Lower shipping prices, since they are clearly too high
- [ ] Watch another 100 sessions until the reason becomes visible
- [x] Write a question about shipping for a poll or user test to learn the reason

**Why:** The recording shows that people pause there, not why. The cost could be too high, unexpected or just unclear, and only asking visitors separates those causes.

### Q3. Which filter best follows the sampling rule?
- [x] Phone visitors from email who reached the cart and left without starting checkout
- [ ] All sessions from the last 30 days that lasted longer than two minutes, on any device or page
- [ ] Sessions in which the tool detected the most clicks
- [ ] Every visitor who completed a purchase last week

**Why:** It names one segment, one step reached and the next step not taken, so every session watched bears on a single drop-off. The other options mix unrelated visitors or select for drama.
