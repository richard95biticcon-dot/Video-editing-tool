---
id: "legends-direct-response/caples-tested-learnings-log"
title: "Build a Tested-Learnings Log: Caples's Habit of Making Every Ad Teach the Next One"
track: "legends-direct-response"
module: 2
order: 4
level: "beginner"
summary: "Set up a one-table log that records what each test taught, grades how far to trust it, and retires learnings when the conditions behind them change."
objectives:
  - "Record a test as a reusable learning with hypothesis, variable, audience, result, confidence and context"
  - "Grade a learning as a hunch, supported or a rule using a replication requirement"
  - "Apply retirement triggers so outdated results stop steering decisions"
builds_on:
  - "John Caples — Tested Advertising Methods: treat every advertisement as a test and accumulate what the results teach"
tags: ["caples", "testing", "experiment-log", "measurement", "process"]
updated: "2026-12"
---

## The Core Idea

A test you do not write down teaches one person once. A test you write down badly teaches the wrong thing for years. The value of testing compounds only when each result is recorded with enough context that someone else, or you in a year, can tell what was learned, how much to trust it and when it stops applying.

## The Baseline

John Caples treated advertising as an accumulating body of evidence. In *Tested Advertising Methods* the routine is consistent: give each ad a key so responses can be traced to it, run one version against another, count what comes back, and keep the findings so the next ad starts from what the last one showed. His point was that opinion resets with every meeting, while counted results add up.

The book is itself the output of that habit: conclusions drawn from many tests over many years, not from one campaign.

## The Upgrade

Caples describes the habit but not the record. Most teams that test keep their results in three unreliable places: a dashboard that shows numbers without reasons, a chat thread nobody can find, and somebody's memory. The third is the dangerous one, because memory keeps the conclusion and drops the conditions. "Short subject lines win" survives; "for a discount email, to past buyers, two winters ago" does not. That is how a result turns into folklore.

The fix is a log with a fixed shape, a trust grade and an expiry mechanism.

### The record

```text
ID / date:
Hypothesis:      We believe [change] will [effect] because [reason].
Variable:        The ONE thing that differed between versions.
Held constant:   Audience, offer, timing, format, budget.
Audience:        Who saw it (segment, cold or warm, size).
Result:          Metric, each version's number, sample size.
Learning:        One sentence, written with its conditions.
Confidence:      Hunch / Supported / Rule
Context:         Season, promotions running, anything unusual.
Review trigger:  What would make this stop being true.
Status:          Active / Under review / Retired
```

The hypothesis line matters most. A test without a stated reason produces a number; a test with one produces an explanation you can reuse elsewhere.

### The confidence ladder

| Grade | Requirement | How you may use it |
| --- | --- | --- |
| **Hunch** | One test, small sample, or more than one variable changed | An idea to test again. Never cite it in a brief. |
| **Supported** | One clean test: one variable, sample size set in advance and reached | Use as the default, and schedule a replication. |
| **Rule** | Replicated in a second clean test at a different time or with a different segment | Goes into briefs and templates, with its conditions attached. |

**Replicate before it becomes a rule.** Nothing is promoted to Rule on one result, however large the gap. A second test that fails sends the learning back to Hunch.

### Retirement triggers

Move a learning to **Under review** the moment any of these happens:

- **Offer change:** price, guarantee, product or bundle is different.
- **Audience change:** you are now reaching a new segment, or cold traffic where you tested on warm.
- **Platform or format change:** a new channel, placement or format, or a major change in how the platform delivers.
- **Age:** it has not been retested in 12 months.
- **Contradiction:** a newer clean test points the other way.

Under review means it loses its authority until retested. If the retest fails, mark it Retired and keep the row. A retired learning is still information about what used to work and why.

## How to Apply It

1. **Create the table** in whatever tool your team already opens daily, with the eleven fields as columns.
2. **Back-fill from memory, honestly.** Enter the beliefs your team currently acts on. Most will have to be graded Hunch because the conditions are lost. That is the point.
3. **Write the hypothesis before each new test launches**, and set the sample size you will wait for.
4. **Fill in the result within two days of the test ending**, while the context is still known.
5. **Write the learning with its conditions inside the sentence.**
6. **Schedule the replication** for anything graded Supported.
7. **Review the log monthly for triggers**, and read the Active rules before writing any new brief.

## Worked Example

*Hypothetical business; numbers are illustrative.* Relay Roast is a coffee subscription with 18,000 email subscribers. The team "knows" that subject lines with the roast name beat ones with a discount.

Back-filling the log, nobody can find the original test. It is entered as a Hunch. They rerun it properly:

| Field | Entry |
| --- | --- |
| Hypothesis | Naming the roast will lift orders from past buyers because they buy for the coffee, not the price |
| Variable | Subject line: roast name versus 15 percent off |
| Held constant | Same email body, same send time, same offer inside |
| Audience | 6,000 past buyers, split evenly at random |
| Result | Orders: roast name 96 of 3,000, discount 71 of 3,000; the full 6,000 was the sample set in advance |
| Learning | For past buyers, a roast-name subject line produced more orders than a discount subject line when the offer inside was identical |
| Confidence | Supported |
| Review trigger | New audience segment; change in discount depth |

Six weeks later they replicate with a different roast and a fresh random split. The roast-name line wins again and the learning is promoted to Rule.

Then the audience trigger fires. Relay Roast starts emailing 5,000 new subscribers from a giveaway who have never ordered. The rule goes Under review for that segment, and a retest shows the discount line winning with non-buyers. The log now holds two rules with their conditions, where the team used to have one belief that would have been wrong for 5,000 of its subscribers.

## Common Mistakes

- **Logging the number without the reason.** Write the hypothesis first, or the result cannot be applied anywhere else.
- **Stripping the conditions.** "Roast names win" is folklore. Keep the audience and offer in the sentence.
- **Recording only winners.** A clean test that showed no difference saves the next person from rerunning it. Log it.
- **Promoting on one big result.** Large gaps from single tests often shrink. Replicate first.
- **Deleting retired rows.** Mark them Retired and keep them, with the reason.

## Action Step

Create the table with the eleven fields. Enter the three marketing "rules" your team repeats most often, one per row, and fill in what you can. For each, write the honest confidence grade and one review trigger. Circle the one you would be most embarrassed to find is a Hunch; that is your next test.

## Quiz

### Q1. A single test with a properly set sample shows a new page layout converting far better than the old one. How should it be logged?
- [ ] As a Rule, because the gap is large
- [ ] As a Hunch, because all single tests are worthless
- [x] As Supported, used as the default, with a replication scheduled
- [ ] Not logged until a second test confirms it

**Why:** One clean test earns Supported. Promotion to Rule requires replication, regardless of the size of the gap.

### Q2. Your log holds a Rule about ad creative, tested on your email list's lookalike audience. You are about to launch on a platform you have never used. What happens to the rule?
- [x] It moves to Under review and is retested in the new setting before it guides the brief
- [ ] It applies unchanged, because rules are replicated
- [ ] It is deleted from the log
- [ ] It is downgraded to Retired permanently

**Why:** A platform change is a retirement trigger. The learning loses authority until retested, but the row is kept.

### Q3. Which learning statement is written correctly?
- [ ] Long emails do not work
- [ ] Version B won by 14 percent
- [ ] Customers prefer a friendly tone
- [x] For trial users in their first week, a three-line plain-text email drew more replies than the designed version

**Why:** A usable learning carries its conditions: who, when and what was compared. The others are either bare numbers or folklore without context.
