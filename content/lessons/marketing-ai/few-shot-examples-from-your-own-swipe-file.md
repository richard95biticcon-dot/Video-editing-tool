---
id: "marketing-ai/few-shot-examples-from-your-own-swipe-file"
title: "Show, Don't Describe: Turn Your Best Work Into Examples AI Can Follow"
track: "marketing-ai"
module: 2
order: 3
level: "intermediate"
summary: "Build a small, annotated example set from your own top performers so a model copies the pattern behind your best work and not the sentences."
objectives:
  - "Select three to five varied examples from your own proven work and annotate why each worked"
  - "Add an anti-example and write a prompt that steers structure, length and tone with the set"
  - "Detect when a model is copying sentences instead of the pattern and correct the example set"
builds_on:
  - "Established direct-response practice: the swipe file of proven ads and letters kept as models"
  - "Established prompting practice: few-shot prompting, giving a model a few examples of the desired output"
tags: ["few-shot-prompting", "swipe-file", "examples", "ai-writing", "brand-voice"]
updated: "2026-12"
---

## The Core Idea

You can spend a paragraph describing the tone you want, or you can paste three pieces that already have it. The examples win, because a model picks up length, rhythm and structure from samples far more reliably than from adjectives. The catch is that it copies whatever the samples share, so the set has to be chosen and labelled with care.

## The Baseline

Two established practices meet here.

Direct-response copywriters have long kept a **swipe file**: a collection of ads, sales letters and headlines that are known to have performed, kept for study. The value is in the proof. A swipe file is not a folder of things you like; it is a folder of things that worked, used to understand structure and appeal before writing something new.

**Few-shot prompting** is the standard practice of including a handful of examples of the desired output in a prompt. Instead of only describing the task, you show completed instances and the model continues the pattern. It is one of the most dependable ways to control format and style.

Put together, the obvious move is to paste swipe-file ads into a prompt and ask for more like them.

## The Upgrade

That obvious move has two problems. A swipe file is mostly other people's work, so feeding it to a model pulls your copy toward competitors' voices and can reproduce their protected phrasing, which is an originality problem and potentially a legal one. And unlabelled examples leave the model to guess which features matter. It may decide the lesson is "mention autumn" when the lesson was "open with the customer's problem".

The fix is an example set built to four rules.

**1. Your own top performers only.** Select by a result you can point to: reply rate, click rate, sales, saves. If you have no data yet, use pieces a client or customer praised unprompted, and replace them when data arrives.

**2. Three to five, deliberately varied.** Vary topic, opening move and length across the set. Whatever is constant across the examples is what the model treats as the rule; whatever varies it treats as free. Too similar and you get near-copies.

**3. An annotation on each.** One or two lines saying why it worked, written as a transferable principle.

**4. One anti-example.** A piece that underperformed or sounds wrong, labelled with the reason. It marks the boundary the good examples cannot show.

```text
EXAMPLE 1 (result: [metric and figure])
[paste]
WHY IT WORKED: [principle, not topic]

...repeat for 3-5 examples...

AVOID (result: [metric])
[paste]
WHY IT FAILED: [reason]

TASK: Write [new piece] about [new topic]. Follow the principles in
the WHY lines. Do not reuse any sentence, phrase or subject from the
examples. Match the range of lengths shown.
```

### The copy check

After each run, search the output for any run of four or more consecutive words that also appears in an example. If you find one, the set is too uniform or too close to the new topic. Swap an example for a more different one before blaming the model.

### The refresh trigger

The set is a snapshot of what worked. Review it when a new piece beats your weakest example on the same metric, when the offer or audience changes, or when outputs start to feel repetitive. The new winner goes in and the weakest comes out.

## How to Apply It

1. **Choose one asset type** you produce often: subject lines, product emails, social posts, ad primary text.
2. **Export performance data** for the last 6 to 12 months and sort by the metric that reflects the goal, not the vanity metric.
3. **Take the top ten and pick three to five that differ** from each other in topic and opening.
4. **Write the "why it worked" line** for each. If you cannot say why, pick another.
5. **Pick one clear underperformer** as the anti-example and write why it failed.
6. **Assemble the prompt** with the template and save the set as its own file with a date.
7. **Run the copy check** on the first three outputs and adjust the set if phrases leak.

## Worked Example

*Hypothetical business; numbers are illustrative.* Halfmoon Roasters sells coffee by subscription and sends a weekly email introducing one new bean. The marketer has been prompting with "write in a warm, knowledgeable, unpretentious voice", and the drafts come back full of tasting-note cliches.

She sorts 40 past emails by click-to-shop rate and picks four of the top ten:

| Email | Opening move | Length | Why it worked |
| --- | --- | --- | --- |
| Guatemala washed | A question about bitter office coffee | 90 words | Starts with a problem the reader has, bean arrives third sentence |
| Decaf launch | An admission that their old decaf was poor | 140 words | Honesty about a past flaw makes the new claim believable |
| Ethiopia natural | Brewing instruction first | 70 words | Gives a use before a description |
| Farm visit | One detail about the grower's drying beds | 180 words | One concrete detail instead of a list of origin facts |

The anti-example is an email that listed six flavour notes in its first line and had the lowest click rate of the year. The label: "Leads with adjectives, gives the reader no reason to care."

Her first run with the set produces a draft that opens with a question about bad office coffee, lifted almost whole from example one. The copy check catches it. The new bean is also a Guatemalan, too close to that example, so she swaps it for a top performer about a cold-brew blend. The next draft opens with an original line about a grinder setting and reads like one of hers.

## Common Mistakes

- **Using competitors' ads as examples.** You inherit their voice and risk echoing their wording. Study them for ideas; build the set from your own work.
- **Choosing favourites instead of performers.** Taste is not proof. Let a metric choose, then apply taste among the winners.
- **Picking examples that are all alike.** The model then clones them. Vary topic, opener and length on purpose.
- **Leaving out the why.** Without annotations the model guesses which features to keep, and often keeps the surface ones.
- **Never updating the set.** Old winners drift out of date. Tie a review to new performance data.

## Action Step

Pick one asset type and pull your three best performers by a single metric. Under each, write one sentence beginning "This worked because". Add one underperformer with "This failed because". Save the four as a dated file named for the asset type.

## Quiz

### Q1. A model given five example posts returns a new post that repeats two full phrases from them. What is the most likely cause?
- [ ] The prompt needed more adjectives describing the tone you wanted
- [ ] Five examples is too many for a model to handle
- [x] The examples are too similar to each other or to the new topic
- [ ] The model ignored the examples

**Why:** A model treats what the examples share as the rule. When examples are alike, or one sits close to the new subject, it reproduces sentences instead of the underlying pattern.

### Q2. Why build the example set from your own work instead of a classic swipe file of competitors' ads?
- [ ] Competitors' ads are usually lower quality
- [ ] Models are unable to learn anything useful from ads written by other companies
- [ ] Your own work is always more persuasive
- [x] It keeps the output in your voice and avoids reproducing someone else's copy

**Why:** Examples pull the output toward their source. Your own proven work pulls toward your voice and removes the copying risk.

### Q3. You have no performance data for a brand-new newsletter. What is the best way to start an example set?
- [x] Use pieces that readers or clients praised unprompted, label the set provisional, and replace entries as data arrives
- [ ] Ask the model to write examples and use those
- [ ] Wait six months before using examples at all
- [ ] Use the three longest pieces you have written

**Why:** Unprompted praise is the best available signal until metrics exist. Model-written examples would only feed the average back in.
