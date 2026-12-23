---
id: "paid-social/kill-and-keep-rules-that-survive-noise"
title: "How Much Data Is Enough? Kill and Keep Rules That Survive Random Noise"
track: "paid-social"
module: 5
order: 3
level: "intermediate"
summary: "Use a five-row decision table built on multiples of your target CPA to end creative tests on time and stop crowning ads that were only lucky."
objectives:
  - "Set kill, keep and extend thresholds for a creative test as multiples of target CPA and minimum conversion counts"
  - "Use early indicators such as hold rate and click-through rate only as tie-breakers"
  - "Re-check a winner after scaling and tell regression toward the average from a real failure"
builds_on:
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: stopping a test when it looks good inflates false winners"
  - "Twyman's law, as discussed by Kohavi, Tang and Xu: a result that looks unusually interesting is usually wrong"
tags: ["creative-testing", "statistics", "kill-rules", "target-cpa", "regression-to-the-mean"]
updated: "2026-12"
---

## The Core Idea

Three purchases at $40 each on day two tell you almost nothing. Small counts bounce around by chance, and an ad that is merely average will sometimes open with a lucky streak. You need rules, fixed in advance, that say how much spend and how many conversions count as a verdict, so luck gets fewer chances to fool you.

## The Baseline

In *Trustworthy Online Controlled Experiments*, Ron Kohavi, Diane Tang and Ya Xu set out the discipline large technology companies use for A/B tests. Two of their warnings apply directly to ad testing.

First, **peeking**. If you check a running test repeatedly and stop the moment one version is ahead, you will declare far more winners than really exist, because random swings cross any line eventually. The remedy is to decide the sample size or duration before starting and to judge only then.

Second, **Twyman's law**: when a number looks surprisingly good or strange, the most likely explanation is an error in the data or the setup, not a breakthrough. Check the plumbing before you celebrate.

## The Upgrade

Their methods are built for experiments with very large samples. A creative test in a small or mid-sized ad account may get ten. You cannot reach formal statistical significance, but you can still make disciplined decisions by fixing thresholds in units of your **target CPA** (the cost per acquisition you set as your goal).

### Why multiples of target CPA work

If an ad truly converts at your target CPA, spending three times that target should produce about three conversions on average. Assuming conversions arrive independently, the chance of getting none at all by that point is roughly 5%. At two times target it is about 14%. So "three times target with zero conversions" is a kill rule that rarely discards a genuinely good ad. This is arithmetic about chance, not a platform rule, and you can choose a stricter or looser multiple knowingly.

### The decision table

| Situation at check time | Verdict |
| --- | --- |
| Spend reaches 3x target CPA, zero conversions | **Kill** |
| Spend reaches 5x target CPA, CPA above 1.5x target | **Kill** |
| 8 or more conversions, CPA at or under target | **Keep** and graduate |
| Anything in between | **Extend** to a ceiling of 10x target CPA |
| Ceiling reached, still not a keep | **Kill** and record as "not proven" |

Eight conversions is a floor, not proof. It is the smallest count at which a good-looking CPA is more than a couple of lucky orders. If your account can afford more, raise it.

### Early indicators are tie-breakers only

Hold rate (the share of viewers who keep watching past the first seconds) and click-through rate arrive faster than purchases, which makes them tempting. They are allowed two jobs:

- Choosing which of two ads in the **extend** row gets the remaining budget.
- Explaining a result after the verdict (weak opening, or strong opening with a weak page).

They never overrule the table. An ad with outstanding click-through and no sales at 3x target is still killed.

### The Twyman check and the regression re-check

Before keeping any ad whose CPA is far below anything the account has seen, check: is the conversion event firing twice, did the ad land mostly on past customers or a retargeting pool, did a promotion or an email send overlap the test?

Then expect a winner to get worse. You picked it partly because it was lucky, so its next results will tend to drift back toward the account average. This is regression toward the mean. After graduation, measure the **next** block of spend equal to 10x target CPA on its own, ignoring test-period data:

- CPA within 1.2x target: confirmed.
- CPA between 1.2x and 1.5x: hold budget, give it one more block.
- CPA above 1.5x: it was noise. Reduce or remove it.

## How to Apply It

1. **Write your target CPA** at the top of the page and compute 3x, 5x and 10x in currency.
2. **Copy the decision table** with those figures filled in.
3. **Set check times** in advance, for example when spend crosses each multiple, not every morning.
4. **At each check, read only spend, conversions and CPA.** Apply the row that matches.
5. **Run the Twyman check** on anything that looks too good.
6. **After graduation, start a fresh count** and apply the regression re-check.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northpour Coffee sells a roaster's-choice subscription. Target cost per new subscriber is $40, so the lines are $120, $200 and $400.

Four ads enter testing in separate ad sets:

- **Ad A** reaches $120 with no subscribers. Killed, despite the highest click-through rate of the four.
- **Ad B** has 2 subscribers at $90 on day two, a $45 CPA. Not a keep: too few conversions. It extends, and at $400 has 7 subscribers at $57. Killed as not proven.
- **Ad C** reaches $200 with 2 subscribers, a $100 CPA. Killed at the 5x row.
- **Ad D** shows 9 subscribers at $18 each. That is less than half the account's best ever. The Twyman check finds a welcome-back email went out the same day and four of the nine orders came from lapsed subscribers. With those removed, Ad D has 5 new subscribers at about $32. It extends, reaches 9 at $38, and is kept.

After graduation, Ad D's next $400 brings 9 subscribers at about $44, within 1.2x target. Confirmed, at a more modest level than the test suggested.

## Common Mistakes

- **Stopping at the first good day.** Early leads vanish. Judge only at the thresholds you wrote down.
- **Keeping on two or three conversions.** The CPA of a tiny count is mostly chance. Hold to the minimum.
- **Promoting ads on click-through rate.** Cheap clicks are not customers. Use early metrics to break ties and nothing more.
- **Extending forever.** Without a ceiling, every mediocre ad stays alive. "Not proven" at 10x is a verdict.
- **Blaming scaling when a winner cools.** Some decline is expected regression. Use the re-check bands before concluding the ad broke.

## Action Step

Write your target CPA, multiply it by 3, 5 and 10, and fill those amounts into the decision table. Then open your currently running test ads and write the matching verdict beside each one. Act on every kill today.

## Quiz

### Q1. Your target CPA is $50. A new ad has spent $160 with strong click-through rate and no purchases. What does the table say?
- [ ] Extend to the 10x ceiling, because a strong click-through rate shows purchases are close
- [x] Kill, because spend has passed 3x target with zero conversions
- [ ] Keep, because click-through rate predicts sales
- [ ] Wait until it has spent $500

**Why:** An ad that truly converted at target would very rarely have no conversions by this point. Early indicators are tie-breakers and cannot overrule the kill row.

### Q2. A test ad reports a CPA at one third of anything your account has achieved, after one day. What should you do first?
- [ ] Triple its budget before the opportunity passes
- [ ] Pause all other ads and move their budget to it
- [ ] Duplicate it into five ad sets
- [x] Check tracking, audience overlap with past customers and overlapping promotions

**Why:** Twyman's law says a surprisingly good figure is more likely an error or contamination than a breakthrough, so verify the data before acting on it.

### Q3. A graduated winner had a $30 CPA in testing against a $40 target. Its next spend block comes in at $46. How should you read this?
- [ ] The ad has fatigued and needs replacing
- [ ] Scaling broke the ad, so move it back to the test campaign where it achieved its $30 CPA
- [x] This is expected regression; it is within 1.2x target and counts as confirmed
- [ ] The test was invalid and should be rerun from scratch

**Why:** Winners are selected partly for luck, so later results drift toward average. At $46 the ad is inside the 1.2x band of $48 and passes the re-check.
