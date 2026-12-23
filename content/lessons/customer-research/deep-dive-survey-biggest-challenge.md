---
id: "customer-research/deep-dive-survey-biggest-challenge"
title: "The Deep Dive Survey: Turn One Open Question Into Buyer-Weighted Buckets"
track: "customer-research"
module: 4
order: 1
level: "intermediate"
summary: "Run a one-question discovery survey, split answers by buyers and non-buyers, and code them with a checked codebook so your buckets follow paying demand."
objectives:
  - "Write a biggest-challenge question and an already-tried follow-up for a discovery survey"
  - "Build a codebook and check it with a second coder before counting anything"
  - "Calculate a buyer index for each bucket and decide which bucket gets the offer and which gets content"
builds_on:
  - "Ryan Levesque — Ask: the Deep Dive Survey and its single most important open-ended question"
  - "Established qualitative research practice: a written codebook checked by a second coder"
tags: ["surveys", "open-ended-questions", "segmentation", "coding", "buyer-data"]
updated: "2026-12"
---

## The Core Idea

One open question, asked of enough people, shows you the handful of distinct problems your market is made of. The danger is in who answers. Most of an email list will never pay you, so a plain count of answers tells you what your audience talks about, which is not the same as what your buyers pay to fix. Count buyers separately and the buckets start pointing at revenue.

## The Baseline

In *Ask*, Ryan Levesque describes the Deep Dive Survey: a short discovery survey built around one open-ended question about the single biggest challenge the respondent faces in your topic area. You do not offer answer choices, because the point is to hear the problem in the words people choose themselves.

You then read the answers and group them into a small number of buckets, usually three to five, each one a distinct situation you could speak to with its own message. Levesque also argues that answers are not equal. Someone who writes a long, detailed reply is showing more pain and more motivation than someone who types three words, so detailed responses deserve more weight when you decide which buckets matter.

## The Upgrade

Response length is a proxy for motivation. It is a reasonable proxy, but it has a blind spot: free subscribers with time on their hands also write long answers. Three additions replace the proxy with evidence.

### 1. Split by buyers before you bucket

Match each respondent to your purchase records, or ask one closed question at the end (have you bought from us: yes or no). Then count every bucket twice, once for buyers and once for non-buyers, and compute a **buyer index**:

```text
buyer share     = buyers in bucket / all buyers who responded
non-buyer share = non-buyers in bucket / all non-buyers who responded
buyer index     = buyer share / non-buyer share
```

| Buyer index | Reading | What to do |
| --- | --- | --- |
| 1.3 or higher | Buyer-heavy | Build offers and sales pages for this bucket first |
| 0.8 to 1.3 | Mixed | Serve with existing offers; watch it |
| Below 0.8 | Audience-only | Use for free content and list growth, not product decisions |

The cut-offs are working thresholds, not statistical law. With fewer than about 30 buyers responding, treat the index as a hint and confirm it in interviews.

### 2. Ask what they have already tried

Add a second open question: what have you already tried to solve this, and how did it go? Someone who has paid for two other solutions has demonstrated demand. Someone who has tried nothing has described a wish. Mark each response **tried-paid**, **tried-free** or **tried-nothing**.

### 3. Code with a written codebook and a second person

A codebook is a one-page list of your buckets, each with a definition, a rule for what belongs, a rule for what does not, and one example answer. Give it to a second person with a random sample of 50 responses. If you two agree on fewer than 40 of the 50, the definitions are unclear, so rewrite them and test again. Without this check, the buckets describe your hunch.

## How to Apply It

1. **Write the two questions.** "When it comes to [topic], what is the single biggest challenge you are dealing with right now? Please be as specific as you can." Then: "What have you already tried to solve it?"
2. **Add the buyer marker.** Use a hidden field tied to the email, or a yes or no purchase question.
3. **Send to your whole list** and leave the survey open for about a week.
4. **Read 100 answers without coding.** Draft three to five buckets plus "other", and write the codebook.
5. **Run the second-coder check** on 50 responses. Revise until you agree on at least 40.
6. **Code everything**, one bucket per response, plus the tried marker.
7. **Build the table**: bucket, buyers, non-buyers, buyer index, and share of the bucket that is tried-paid.
8. **Decide.** The bucket with the highest buyer count and an index of 1.3 or more gets your next offer or page.

## Worked Example

*Hypothetical business; numbers are illustrative.* Steady Leash runs in-person dog-training classes in three towns and has an email list of 6,400. Its survey gets 412 responses, 96 of them from past or current paying clients.

The first agreement check fails: the two coders match on 37 of 50. Most disagreements are answers about dogs lunging at other dogs while on the lead, which one coder called pulling and the other reactivity. The codebook gains a rule (if another dog or person is the cause, code reactivity) and the second check reaches 44 of 50.

| Bucket | All | Buyers | Non-buyers | Buyer index |
| --- | --- | --- | --- | --- |
| Puppy basics | 150 | 14 | 136 | 0.3 |
| Leash pulling | 110 | 22 | 88 | 0.8 |
| Reactivity to dogs | 92 | 46 | 46 | 3.3 |
| Recall | 40 | 10 | 30 | 1.1 |
| Other | 20 | 4 | 16 | 0.8 |

A plain count says puppy basics is the market. The split says almost half of responding buyers (46 of 96) are in reactivity, a bucket that ranks third by volume. The tried marker agrees: most reactivity answers mention a paid trainer or a class that did not help, while most puppy answers mention videos.

Steady Leash builds its next class and its booking page around reactive dogs, and keeps puppy topics for free videos that grow the list.

## Common Mistakes

- **Offering answer choices.** Choices return your assumptions to you. Keep the main question open.
- **Coding alone and trusting it.** Run the second-coder check even if the second coder is a friend with an hour to spare.
- **Letting one response sit in three buckets.** Pick the main problem; multiple codes inflate every count.
- **Reading the index with a handful of buyers.** An index built on eight buyers is noise. Say so and go interview.
- **Ignoring the audience-only bucket.** It is still useful, just for attention and list growth, not for pricing or product.

## Action Step

Draft your two survey questions and the buyer marker, then write the first version of a codebook from memory: three to five buckets, each with a one-line definition and one rule for what does not belong. Sending the survey will show you how wrong the draft is, and the gap itself is worth learning.

## Quiz

### Q1. A bucket holds 40 percent of all responses but has a buyer index of 0.4. How should you use it?
- [ ] Build your flagship offer around it, because the biggest bucket has the most potential buyers
- [ ] Delete it from the analysis as irrelevant
- [x] Use it for free content and list growth, and base offers on buyer-heavy buckets
- [ ] Merge it with the next bucket to raise the index

**Why:** A low index means the bucket is common among people who do not buy. It earns attention, but offers should follow where buyers concentrate.

### Q2. Two coders agree on 33 of 50 sampled responses. What is the right next move?
- [x] Rewrite the unclear bucket definitions and test a fresh sample
- [ ] Average the two sets of codes and continue
- [ ] Keep the codes of whoever knows the business better
- [ ] Add more buckets until every answer fits somewhere

**Why:** Low agreement means the codebook is ambiguous. Fixing the definitions is the only way the final counts will mean the same thing to everyone.

### Q3. Two buckets have similar buyer indexes. In one, most answers are marked tried-paid; in the other, most are tried-nothing. Which should get your next offer?
- [ ] The tried-nothing bucket, because those people have no solution yet and so the need is greatest
- [ ] Either one, since the buyer index is the only number that matters
- [ ] Neither, until a second survey confirms the split
- [x] The tried-paid bucket, because past spending on the problem shows real demand

**Why:** Describing a problem is cheap. Having paid to solve it is behavior, and behavior is stronger evidence than a claim.
