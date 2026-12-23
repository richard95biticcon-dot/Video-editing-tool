---
id: "pricing/conjoint-analysis-for-small-teams"
title: "Conjoint Analysis for Small Teams: Measure What Each Feature Is Worth"
track: "pricing"
module: 8
order: 2
level: "advanced"
summary: "Run a lean choice-based conjoint with an ordinary survey tool, convert the choices into a rough money value per feature, and know how far a small sample lets you trust it."
objectives:
  - "Design a choice-based conjoint study with four attributes, realistic levels and a screened sample"
  - "Convert choice shares into an approximate willingness to pay for each feature and state the error range"
  - "Decide when conjoint is worth running and when an interview or a live test is the better tool"
builds_on:
  - "Paul Green and V. Srinivasan — conjoint analysis in marketing research: inferring the value of attributes from trade-offs between whole product profiles"
  - "Jordan Louviere and George Woodworth — choice-based conjoint: respondents pick one option from a set instead of rating profiles"
tags: ["conjoint-analysis", "willingness-to-pay", "pricing-research", "surveys", "tier-design"]
updated: "2026-12"
---

## The Core Idea

Ask buyers what a feature is worth and they will say everything matters and nothing should cost extra. Make them choose between complete offers, where getting one thing means giving up another or paying more, and their choices reveal the trade-offs they actually make. Conjoint analysis is the method for reading those choices, and a stripped-down version is within reach of a team with a survey tool and a spreadsheet.

## The Baseline

Paul Green and his colleagues brought conjoint analysis into marketing research in the 1970s. The idea: describe a product as a bundle of **attributes** (such as contract length), each with a few **levels** (monthly, annual). Show respondents whole product profiles that mix the levels, record what they prefer, and work backwards to how much each level contributed to the preference. Because price is just another attribute, you can express every other level in money.

The choice-based form, associated with Jordan Louviere and George Woodworth, replaced ratings with a more natural task: here are a few options, which one would you pick? It is the version most practitioners use today, usually with specialist software and several hundred respondents.

## The Upgrade

The specialist version is out of proportion for a small business deciding what goes in which tier. The lean version below gives up precision, says so openly, and still answers the question that matters: which features carry the price.

### The lean design

| Element | Lean rule |
| --- | --- |
| Attributes | Four at most, price included. Only things you could really change. |
| Levels | Two or three per attribute, each one you would actually sell. Price levels spanning your plausible range. |
| Choice task | Three offers side by side plus "I would not choose any of these". |
| Tasks per person | Eight to ten. More and people stop reading. |
| Mix | Each level appears about equally often, and no level always travels with the same partner. A randomised draw, checked by eye, is enough. |
| Respondents | Screened to people who buy in your category. A practitioner rule of thumb puts the floor near 50 for a design this size; 100 or more is far better. |

### Reading it without special software

For each level, count **how often an offer was picked when it contained that level**. That pick rate is the level's pulling power.

To turn a feature into money, compare its lift with the drop caused by a price step:

```text
Feature lift   = pick rate with feature - pick rate without it
Price drop     = pick rate at lower price - pick rate at higher price
Rough value    = (feature lift / price drop) x size of the price step
```

This is a simplification of what full conjoint software estimates, so treat the answer as "about this much", never to the dollar.

### Honest error bars

With a small sample, a pick rate is fuzzy. A workable approximation for the margin of error on a percentage is one divided by the square root of the number of people: about plus or minus 10 points with 100 respondents, 14 with 50. A feature whose lift is smaller than that margin has not been shown to matter. Rank features into "clearly valued", "unclear" and "clearly not", and build on the first group only.

### When not to bother

Skip conjoint when you have a single product with no packaging decisions (use the methods in *Gabor-Granger: Build a Demand Curve From One Short Survey*), when you cannot reach 50 genuine buyers, or when you can simply run a live test.

### The AI caution

Language models can now answer surveys in the voice of an imagined customer. That is useful for one job: a dry run that catches confusing wording and absurd combinations before real people see them. It cannot replace respondents. A model has no budget, no boss and nothing to lose, so the trade-offs it reports are echoes of text it has seen, not decisions. Never report simulated answers as willingness to pay.

## How to Apply It

1. **Write the decision** the study must settle, such as which of three features gates the top tier.
2. **List attributes and levels** using the lean rules. Describe each level in the words customers use.
3. **Build 20 to 30 choice sets** in a spreadsheet by random draw. Delete any set containing an offer that is best on everything, or one you would never sell.
4. **Split the sets into versions** of eight to ten tasks and load them into your survey tool.
5. **Add a screening question first** about recent behaviour ("Which of these have you paid for in the past year?") and exclude non-buyers.
6. **Pilot with five people**, or a simulated dry run, and fix anything misread.
7. **Field it** to customers, lost leads and your waiting list.
8. **Tabulate pick rates**, compute rough values, attach the error margin, and sort features into the three groups.
9. **Feed the result into packaging**, as in *Leaders, Fillers and Killers: Decide Which Features Go in Which Package*.

## Worked Example

*Hypothetical business; numbers are illustrative.* Loom Works runs a coworking space with 60 desks and is redesigning memberships. The manager tests four attributes: price ($250, $300 or $350 a month), access (weekdays or 24/7), meeting-room hours (2 or 10 a month) and a registered business address (yes or no).

She surveys members, people who toured and did not join, and her newsletter list, screening for anyone who has paid for a workspace in the past year. She gets 110 usable responses, so her margin is roughly plus or minus 10 points.

| Level | Pick rate with | Pick rate without | Lift |
| --- | --- | --- | --- |
| 24/7 access | 41% | 24% | 17 points |
| 10 meeting-room hours | 35% | 30% | 5 points |
| Business address | 38% | 27% | 11 points |

Offers at $250 were picked 39 percent of the time and offers at $350 were picked 25 percent: a drop of 14 points for a $100 step, itself clear of the margin.

Rough values: 24/7 access is worth about (17 / 14) x $100, close to $120 a month. The address comes to about $80, though its lift only just clears the margin. Meeting-room hours, at 5 points, sit inside the noise.

Her decision: 24/7 access becomes the gate between the standard and top tiers, with a price gap well under $120. The address becomes a paid add-on to test live. Extra meeting hours stop being advertised as a reason to upgrade.

## Common Mistakes

- **Testing eight attributes.** Respondents skim and the data turns to noise. Cut to the four tied to a real decision.
- **Using price levels you would never charge.** A fantasy price distorts every other estimate. Stay inside your plausible range.
- **Surveying whoever will answer.** Friends and general panels are not buyers. Screen on past purchase behaviour.
- **Quoting a value to the dollar.** State the range and the sample size next to every figure.
- **Letting simulated respondents fill the gap.** Use them to debug the survey, then discard their answers.

## Action Step

Draft your design table: up to four attributes including price, two or three levels each in customer language, and the one decision the study must settle. Then write your screening question and list the three sources you would recruit respondents from, with a realistic count from each.

## Quiz

### Q1. With 64 respondents, a feature raises pick rate from 30 to 36 percent. How should you treat it?
- [ ] As proven, because any positive lift shows buyers want it
- [x] As unclear, because the lift is well inside a margin of roughly 12 points
- [ ] As worthless, because it failed to double the pick rate
- [ ] As the strongest feature, because small samples understate effects

**Why:** One over the square root of 64 is about 12 points, so a 6-point lift could be chance; it belongs in the unclear group until more data arrives.

### Q2. A feature lifts pick rate by 12 points. Moving price from $40 to $60 lowers pick rate by 8 points. What is the feature's rough value?
- [ ] About $13
- [ ] About $20
- [x] About $30
- [ ] About $60

**Why:** Lift divided by price drop is 1.5, multiplied by the $20 step gives roughly $30, to be reported as an approximation.

### Q3. A colleague proposes skipping fieldwork and having an AI model answer the conjoint as 500 simulated customers. What is the right response?
- [x] Use simulated answers only to pre-test the survey, then collect choices from real screened buyers
- [ ] Accept it, since 500 answers shrink the margin of error
- [ ] Accept it if the model is given detailed customer personas
- [ ] Reject conjoint entirely, since the method no longer works

**Why:** Simulated respondents face no real budget or consequence, so their trade-offs are not evidence of willingness to pay, though they are useful for catching survey flaws.
