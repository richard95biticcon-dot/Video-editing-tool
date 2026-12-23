---
id: "conversion-optimization/meclabs-conversion-heuristic-order-of-work"
title: "The MECLABS Conversion Heuristic: Work on Motivation, Value, Friction and Anxiety in the Right Order"
track: "conversion-optimization"
module: 1
order: 2
level: "beginner"
summary: "Score a page on the five MECLABS elements per traffic source and use a simple rule to decide whether to fix the traffic, the message or the page first."
objectives:
  - "Explain what each element of the MECLABS heuristic means and what its weighting is telling you"
  - "Score a page on motivation, value clarity, incentive, friction and anxiety for each main traffic source"
  - "Apply a decision rule that sends low-motivation problems upstream instead of into a redesign"
builds_on:
  - "Flint McGlaughlin (MECLABS) — the conversion sequence heuristic C = 4m + 3v + 2(i - f) - 2a"
tags: ["meclabs", "conversion-heuristics", "motivation", "friction", "anxiety", "page-review"]
updated: "2026-12"
---

## The Core Idea

The strongest influence on whether a visitor converts is something your page did not create: how much that person already wanted what you offer when they arrived. The MECLABS heuristic ranks the forces on a decision, and the ranking tells you where to work first. Most people start at the bottom of that ranking, with button colors and trust badges, because those are easiest to change.

## The Baseline

Flint McGlaughlin and the MECLABS research group express the forces behind a conversion as a compact expression:

```text
C = 4m + 3v + 2(i - f) - 2a
```

- **C** is the probability of conversion.
- **m** is the visitor's **motivation**: how strongly they want the outcome and how well the offer matches it.
- **v** is the **clarity of the value proposition**: how quickly the visitor grasps why they should act with you rather than elsewhere.
- **i** is **incentive**: something extra offered to tip the decision.
- **f** is **friction**: the effort, length and difficulty in the process.
- **a** is **anxiety**: worry triggered by something on the page or in the process.

The numbers in front are weights. They say motivation counts most, value clarity next, and that incentive exists mainly to offset friction, which is why those two sit together in the brackets. MECLABS presents this as a heuristic, a thinking aid, and not as an equation to be solved.

## The Upgrade

Two things go wrong when people use it.

**The first is treating it as arithmetic.** There is no unit for motivation. Plugging in numbers and announcing that C equals 14 produces false precision. The scores below exist only to compare elements with each other and pick where to work.

**The second is scoring the page as if it had one audience.** Motivation belongs to the visitor, and visitors arrive in groups with very different levels of it. Someone who typed a specific request into a search engine and someone who was interrupted mid-scroll by an advert are not the same reader, even on the same page. So motivation is set by the **traffic source and the promise that produced the click**, not by the page. You cannot design motivation in. You can only match it, or change who arrives.

### The scoring sheet

Score each element 1 to 5, **once per major traffic source**. For friction and anxiety, 5 is good (little of it).

| Element | 1 | 3 | 5 |
| --- | --- | --- | --- |
| Motivation | Interrupted by a vague or curiosity hook; did not ask for this | Clicked a relevant promise but is early in deciding | Actively looked for this exact thing |
| Value clarity | Cannot tell what is offered or why here | Offer clear, reason to choose you is generic | Offer, audience and reason to choose you clear on the first screen |
| Friction | Long, confusing, or asks for much more than the step needs | Some unnecessary fields or steps | Only what the next step needs |
| Anxiety | Obvious unanswered worries at the point of action | Some reassurance, not where the worry occurs | Main worries answered beside the action |
| Incentive | None, or one unrelated to the offer | Present but generic | Relevant and honest, offsetting friction that remains |

### The decision rule

Apply it to each major source separately, largest first.

1. **If the source's motivation is 2 or lower, stop.** Do not redesign for it. Change the targeting (who the advert is shown to), change the promise that brings people in, or build a page that matches what that source's visitors actually want.
2. If motivation is 3 or higher, work down the list and stop at the **first element scoring 3 or lower**: value clarity, then friction, then anxiety.
3. Use incentive last, and only to offset friction you cannot remove. An incentive must be real: no invented deadlines or bonuses that never expire.

## How to Apply It

1. **List your top three traffic sources** for the page and the promise each one makes: the query, the advert text, the email subject line.
2. **Score motivation for each source** from the table. Use the promise as evidence, not your hopes.
3. **Score the other four elements** while viewing the page as a visitor from the largest source whose motivation is 3 or higher.
4. **Apply the decision rule** and write one sentence: "We work on ___ first because ___."
5. **Check the result by source.** After the change, compare conversion rate per source, not the blended rate for all sources combined, so a shift in traffic mix is not mistaken for a page improvement.

## Worked Example

*Hypothetical business; numbers are illustrative.* Hartwell Driveways lays block and resin driveways and sends all paid traffic to one quote-request page. The page converts at 1.2% overall, and the owner wants a redesign.

The marketer splits it by source. Search traffic from queries about driveway installation quotes in the area: 800 visitors a month, converting at 4.5%. Social traffic from an advert built around a "win a garden makeover" draw: 3,200 visitors, converting at 0.4%.

Scores for search visitors: motivation 5, value clarity 3, friction 2 (an eleven-field form asking for a photo of the current drive), anxiety 3, incentive 1. Scores for social visitors: motivation 1. They entered a draw; they did not ask for a quote.

The rule gives two different jobs. For social, the largest source, motivation is 1, so no page change will rescue it. The fix is upstream: replace the draw advert with one promising homeowners a free on-site measure and written price, and judge it by quote requests, not clicks. For search, motivation is high, so work down: value clarity scores 3 and comes first. The headline is rewritten to say what the homeowner gets from the quote and why from this installer. The form comes next.

A redesign aimed at the blended 1.2% would have been tuned for an audience that never wanted a quote.

## Common Mistakes

- **Computing C.** Use scores to rank elements, never to produce a total.
- **Scoring motivation from the page.** Score it from the source and the promise. The page can only match or waste it.
- **Starting with anxiety because badges are easy.** Follow the order; reassurance cannot fix an unclear offer.
- **Buying conversions with incentive.** A discount layered on an unclear, high-friction page attracts people who wanted the discount. Reduce friction first.
- **One score for all visitors.** At minimum, score your two largest sources separately.

## Action Step

Take your highest-traffic landing page. Write down its two largest traffic sources and the exact promise each makes. Score motivation for both, then score the other four elements for the larger source that scored 3 or higher. Apply the decision rule and write the one-sentence conclusion naming what you will work on first.

## Quiz

### Q1. A page gets most of its traffic from a giveaway advert, and those visitors score 1 on motivation. The page also has a long form. What do you do first?
- [ ] Shorten the form, since friction is clearly present and is the quickest thing on the page to fix
- [x] Change the advert's promise or targeting so the people arriving want the offer
- [ ] Add testimonials near the button
- [ ] Add a discount for completing the form

**Why:** Motivation is set by the source and carries the most weight. When it is very low, page changes act on people who never wanted the offer, so the fix is upstream.

### Q2. Search visitors score motivation 5, value clarity 2, friction 3 and anxiety 2. Where does the decision rule send you?
- [ ] Anxiety, because it ties for the lowest score
- [ ] Friction, because forms are where people abandon
- [ ] Incentive, because it has not been tried yet
- [x] Value clarity, because it is the first element in the order scoring 3 or lower

**Why:** With motivation high, you work down the weighted order and stop at the first weak element. Value clarity outranks anxiety even when the scores are equal.

### Q3. A colleague reports that a page's score is C = 17 and a competitor's is 21. What is the right response?
- [x] The heuristic ranks what to work on; totals are not a real measurement and should not be compared
- [ ] Ask how to raise the total by four points
- [ ] Double the incentive, since it is the cheapest term to change
- [ ] Recalculate using a 1 to 10 scale for more accuracy

**Why:** The elements have no units, so a total is false precision. The heuristic's value is the order of priority it gives you.
