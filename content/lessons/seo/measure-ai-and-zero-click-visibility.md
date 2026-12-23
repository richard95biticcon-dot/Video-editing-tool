---
id: "seo/measure-ai-and-zero-click-visibility"
title: "Measure Visibility When the Click Never Comes: A Scoreboard for AI and Zero-Click Search"
track: "seo"
module: 8
order: 5
level: "advanced"
summary: "Build a three-layer scoreboard for AI-answer and zero-click visibility, and use a three-question test to decide which informational queries still deserve your effort."
objectives:
  - "Run a fixed prompt panel and report mention rate and citation rate against named competitors"
  - "Set up an AI-referral segment and read branded search as the lagging signal"
  - "Apply a decision rule to keep, maintain or drop informational queries answered on the results page"
builds_on:
  - "Rand Fishkin — SparkToro's zero-click search research: a large share of searches end without a visit to any website"
tags: ["ai-search", "zero-click", "measurement", "mention-rate", "branded-search"]
updated: "2026-12"
---

## The Core Idea

When the answer appears on the results page or inside an assistant, your work can succeed without producing a visit. A report built only on clicks will then tell you to stop doing things that are working and keep doing things that are not. You need a scoreboard that counts being seen and being named, alongside the clicks that remain.

## The Baseline

Rand Fishkin and SparkToro have published several analyses of clickstream data showing that a large share of Google searches, more than half in the datasets they examined, end without a click to another website. The searcher gets the answer on the page, refines the search, or stays inside the search engine's own properties.

Fishkin's argument follows from that: if you judge search by visits alone, you understate its influence and you aim at the wrong targets. Visibility and brand recall have value even when no session is recorded. The figures come from panels of users and differ by study, device and region, so treat them as a pattern, not a constant.

## The Upgrade

The research says clicks are an incomplete measure. It does not supply the replacement. Here is a three-layer scoreboard, my own construction on top of that insight, plus a rule for deciding what to target.

### Layer 1: the prompt panel (leading signal)

Choose 20 prompts a buyer would type, fixed for at least two quarters. Each month, run every prompt three times in each of two assistants, because the same prompt produces different answers on different runs. That gives 120 answers. Record two things per answer:

```text
Mention rate  = answers that name your brand / total answers
Citation rate = answers that cite or link your domain / total answers
```

Compute both for two or three named competitors as well. A mention means you were recommended or discussed; a citation means your page was used as a source. They move independently, and they call for different work: citations respond to your own content, mentions to what others say about you.

### Layer 2: AI referrals (direct signal)

In your analytics tool, create a segment of sessions whose referrer is an AI assistant's domain. Track sessions and conversions. Expect it to undercount: many visits from assistants arrive with no referrer and are filed as direct traffic.

### Layer 3: brand demand (lagging signal)

Track branded search impressions in Search Console and direct traffic. If people meet your name in answers and remember it, some will search for you later. This layer is slow and has many other causes, including advertising and seasonality, so read it as corroboration only.

### Reading the scoreboard honestly

The panel is a sample of prompts you chose, not what real users asked, and answers can be personalized. With 120 answers, one answer is under one percentage point, so small wobbles are noise. Act only on a change that holds for two consecutive months.

### The targeting rule

For any informational query where the results page already answers the question, ask three things:

1. **Depth:** does a searcher need more than the summary gives, such as a tool, a comparison or a detailed plan?
2. **Credit:** do the answers name or cite sources, so that being the source puts your name in front of the buyer?
3. **Proximity:** is the person asking plausibly within a step or two of buying what you sell?

**Three or two yes answers: target it. One: maintain the existing page but invest nothing new. None: drop it.**

## How to Apply It

1. **Write the panel.** Twenty prompts: a mix of category recommendations, comparisons and the problem questions buyers ask before they know your category.
2. **Fix the protocol.** Same assistants, same wording, new session each run, same week each month.
3. **Log every answer** in a sheet: prompt, assistant, run, brands named, domains cited.
4. **Calculate** mention rate and citation rate for you and each competitor.
5. **Build the referral segment** and note monthly sessions and conversions.
6. **Chart branded impressions** as a monthly line.
7. **Run the targeting rule** over your informational queries with falling clicks and stable rankings, and reallocate effort.

## Worked Example

*Hypothetical business; numbers are illustrative.* Cairnway runs self-guided walking holidays. Clicks to its route guides fell over the year while rankings held, and the owner is considering cutting the content budget.

**Layer 1.** The first panel of 120 answers names Cairnway in 18, a mention rate of 15 percent, and cites its domain in 9, a citation rate of 7.5 percent. Its main competitor is named in 42 answers, or 35 percent. Cairnway is being used as a source half as often as it is being named, and named less than half as often as its rival.

**Layer 2.** The AI-referral segment shows 140 sessions in the month and 6 enquiries, an enquiry rate of 4.3 percent.

**Layer 3.** Branded search impressions rose from 2,100 to 2,450 over the quarter, an increase of about 17 percent, with no change in advertising.

**Targeting rule.** "How long is the coastal path?" scores no on depth, no on credit, no on proximity: drop, zero new work. "Best time of year to walk the coastal path" scores no on depth, yes on credit, since answers cite sources, and no on proximity: one yes, so maintain. "Coastal path itinerary for seven days" scores yes on all three: target, with a day-by-day planner the summary cannot replace.

The decision changes from cutting the budget to moving it: away from single-fact pages and toward itineraries and comparisons. Three months on, the mention rate is 22 percent for two consecutive months, which clears the rule for treating a change as real.

## Common Mistakes

- **Running each prompt once.** A single run is an anecdote. Repeat runs and report rates.
- **Changing the prompts every month.** Then you are measuring your prompt list, not your visibility. Keep the panel fixed and add new prompts as a separate set.
- **Reporting a mention rate with no competitor beside it.** Fifteen percent means little alone. Always show the comparison.
- **Treating the referral segment as the total.** It undercounts. Present it as a floor.
- **Crediting brand search growth to AI visibility by default.** Check advertising, press and seasonality before you draw the line.

## Action Step

Write ten buyer prompts for your category. Run each once in one assistant and record whether your brand is named and whether your domain is cited. Count both, and write the names of the two competitors that appear most. You now have the first rows of a panel and the competitors to track.

## Quiz

### Q1. In your panel, competitors and you are both mentioned often, but your domain is almost never cited as a source. Where should effort go?
- [ ] Into more review-site profiles, because mentions are the problem
- [ ] Into advertising, because citations cannot be influenced
- [ ] Into changing the prompt panel until citations appear
- [x] Into your own pages, making them more retrievable and citable for the questions in the panel

**Why:** Mentions reflect what others say about you and are already healthy; a low citation rate points to your own content not being used as a source.

### Q2. Your mention rate moves from 15 percent to 17 percent in one month on a panel of 120 answers. What do you report?
- [ ] A confirmed improvement that justifies more budget
- [x] A change of about two answers, within normal variation, to be watched for a second month
- [ ] A failure, because the competitor is still ahead
- [ ] Nothing, because prompt panels cannot measure anything

**Why:** Two points on 120 answers is roughly two answers, and answers vary between runs, so the rule is to act only on a change that holds for two consecutive months.

### Q3. A query asks for a single fact, the answers name no sources, and the people asking are far from buying. Your page ranks second and gets few clicks. What does the targeting rule say?
- [ ] Target it, because a high ranking is always worth defending
- [ ] Maintain it, because one condition is met
- [x] Drop it and invest nothing new, because depth, credit and proximity all score no
- [ ] Rewrite it to be longer so the summary cannot cover it

**Why:** With zero yes answers there is no visit to earn, no name recognition to gain and no buyer to reach, so effort belongs on queries that pass at least two tests.
