---
id: "marketing-ai/force-diversity-into-ai-brainstorms"
title: "Generate 50 Ideas That Are Actually Different: Force Diversity Into AI Brainstorms"
track: "marketing-ai"
module: 5
order: 1
level: "intermediate"
summary: "Run an AI idea session from five forced starting points, count distinct concepts instead of total ideas, and pick winners against criteria you wrote first."
objectives:
  - "Write selection criteria before generating so the choice is not made by whichever idea sounds freshest"
  - "Prompt a model from five different starting points so its ideas stop clustering around the same few concepts"
  - "Group raw ideas into concepts and measure a session by its distinct-concept count"
builds_on:
  - "Alex Osborn — Applied Imagination: brainstorming, with deferred judgment and a push for quantity"
  - "Lennart Meincke, Ethan Mollick and Christian Terwiesch — research on increasing the variance of AI-generated ideas"
  - "Eugene Schwartz — Breakthrough Advertising: stages of awareness"
tags: ["ai-brainstorming", "ideation", "creative-diversity", "campaign-concepts", "prompting"]
updated: "2026-12"
---

## The Core Idea

Ask a model for 50 campaign ideas and you often get something like six ideas, each written eight ways. Quantity used to be the hard part of ideation; now it costs nothing, and the scarce thing is difference. Run the session so that difference is forced in at the start and counted at the end.

## The Baseline

Alex Osborn, an advertising executive, set out the rules of brainstorming in *Applied Imagination*. Two of them carry most of the weight. First, **defer judgment**: criticism during idea generation makes people offer only safe ideas, so evaluation waits until later. Second, **go for quantity**: the more ideas on the table, the better the odds that one of them is good. He also encouraged wild ideas and building on what others suggest.

The logic is sound. A good idea is a rare draw, so you take more draws. With a human group, more draws meant more time and more people, and quantity was a fair stand-in for range, because ten people rarely think alike.

## The Upgrade

A language model breaks the link between quantity and range. It can produce 200 ideas in a minute, but it produces the likely ones, and likely ideas sit close together. Lennart Meincke, Ethan Mollick and Christian Terwiesch studied this directly: in their experiments, pools of AI-generated ideas were more similar to each other than pools from groups of people, and how the model was prompted changed how wide the pool was. More draws from the same narrow spot does not raise your odds much.

So the session changes in three ways.

**1. Write the selection criteria first.** Osborn separated generating from judging. Keep that, but fix the judging standard before you see anything, or you will pick the idea that reads most smoothly. Three or four criteria is enough: fits the budget, could only come from us, gives the buyer a reason to act this month, can be shown in one image.

**2. Force five different starting points.** Run a separate batch for each, ten ideas per batch:

| Starting point | Instruction to the model |
| --- | --- |
| Awareness stage | Two ideas for each of Eugene Schwartz's stages, from buyers who do not know they have the problem to buyers who know you and need a nudge |
| Emotion | Each idea built on a different named feeling: relief, pride, belonging, mischief, fear of wasting money |
| Enemy | Each idea opposes a different thing: a habit, a belief, an industry norm, a hassle |
| Format | Each idea native to a different format: an event, a challenge, a tool, a partnership, a mail piece |
| Analogy | Each idea borrows how an unrelated category wins customers: a library, an airline, a barber, a video game |

**3. Count concepts, not ideas.** Afterwards, have the model group all 50 into concepts, where a concept is the underlying mechanism rather than the wording. Then correct the grouping yourself. Your score for the session is the **distinct-concept count**.

```text
Distinct-concept count = number of groups after merging ideas
                         that would lead to the same campaign
Target: 15 or more from 50 ideas. Below 10, rerun the two
thinnest batches with new constraints before selecting.
```

The targets are a working rule, not a law. The point is to have a number that tells you when to go back for more range instead of choosing from a shallow pool.

## How to Apply It

1. **State the job in one line.** Who, what action, by when, with what budget.
2. **Write three or four selection criteria** and save them where you cannot quietly edit them later.
3. **Give the model your context**: customer, offer, what you have already tried, what competitors always do.
4. **Run the five batches in separate prompts**, ten ideas each, one sentence per idea. Add the line: no idea may share a mechanism with an earlier one in this conversation.
5. **Ask for a grouping.** Prompt: group these 50 into concepts by underlying mechanism, name each concept in five words, list the idea numbers under it.
6. **Merge and split by hand**, then count. If the count is low, rerun weak batches with a tighter constraint.
7. **Score one representative per concept** against your criteria, 1 to 5 each. Take the top three forward and write down why the runners-up lost.

## Worked Example

*Hypothetical business; numbers are illustrative.* Gritstone Climbing is an indoor bouldering gym that wants 120 first-time visitors in January with a 1,500 dollar budget. Its manager first asks a model for 50 ideas in one prompt. After grouping, there are seven concepts: free first visit, bring a friend, new year challenge, student discount, social giveaway, beginner class, corporate day. Every gym in town runs those.

She writes criteria: under budget, could only be Gritstone, shows a beginner they will not look foolish, works without paid ads.

Then the five batches. The enemy batch produces an idea against the belief that you need upper-body strength, built around a wall set so that legs do all the work. The analogy batch borrows from libraries: a loan card that lets a member lend their shoes and a guest pass to a neighbour for a week. The format batch suggests a route-naming night where first-timers name the easiest problems on the wall.

Grouped and corrected, the 50 ideas hold 19 concepts. She scores one idea per concept. The legs-only wall scores 18 of 20, route-naming 17, the loan card 15. Free first visit scores 9, because it fails the second and third criteria. She takes the top three to the owner with the scores attached.

## Common Mistakes

- **Asking for more instead of asking differently.** A second batch of 50 from the same prompt returns the same concepts. Change the starting point.
- **Counting the list.** Fifty lines feels like abundance. Group first, then count.
- **Writing criteria after reading the ideas.** You will write criteria that flatter your favourite. Commit to them beforehand.
- **Trusting the model's grouping.** It splits on wording and merges on topic. Check that each group is one mechanism.
- **Skipping your own ideas.** Add five of your own before grouping. You hold knowledge the model lacks, and your ideas compete on the same criteria.

## Action Step

Pick one live brief. Write three selection criteria, then run only two batches, enemy and analogy, ten ideas each. Group the 20 ideas into concepts, count them, and score the top five concepts against your criteria. Keep the sheet: it is your benchmark for the next full session.

## Quiz

### Q1. You ran one prompt for 60 ideas and grouping shows 8 concepts. What is the best next move?
- [ ] Ask the same prompt for 60 more ideas to widen the pool
- [ ] Pick the best of the 8, since 60 ideas is plenty of quantity
- [x] Rerun in separate batches with forced starting points such as enemy, format and analogy
- [ ] Ask the model to rewrite the 60 ideas in a more creative tone

**Why:** The pool is narrow, not small. More draws from the same prompt land in the same clusters, and a new tone changes wording rather than mechanism.

### Q2. Why should selection criteria be written before any ideas are generated?
- [x] Otherwise you tend to shape the criteria around whichever idea you already like
- [ ] The model cannot generate ideas without them
- [ ] Criteria written afterwards are always too strict
- [ ] It makes the model produce more ideas per batch

**Why:** Fixing the standard first keeps judgment honest; criteria written after the fact usually rationalize a favourite.

### Q3. A model groups three ideas separately: a referral card, a bring-a-friend pass and a member guest voucher. How should you treat them?
- [ ] As three concepts, because the wording and names differ
- [ ] As zero concepts, because referral ideas are too common to count
- [ ] As three concepts, because each would need its own design
- [x] As one concept, because all three rest on the same mechanism of members bringing someone in

**Why:** A concept is the underlying mechanism. Ideas that would lead to the same campaign count once, whatever they are called.
