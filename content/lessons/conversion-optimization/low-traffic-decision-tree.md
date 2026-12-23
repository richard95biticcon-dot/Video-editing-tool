---
id: "conversion-optimization/low-traffic-decision-tree"
title: "Too Little Traffic to Test? A Decision Tree for What to Do Instead"
track: "conversion-optimization"
module: 7
order: 2
level: "advanced"
summary: "Use a page's monthly conversions to pick between fixing, bold testing, upstream testing and qualitative validation, and label how sure each decision is."
objectives:
  - "Estimate the smallest lift a page can detect from its monthly conversion count"
  - "Route any proposed change down one of four branches and state the evidence that branch requires"
  - "Attach a confidence label to every decision so untested changes are never recorded as proven"
builds_on:
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: statistical power and sample size planning"
  - "Established practice in conversion optimization: research-led changes when a page cannot supply a test sample"
tags: ["low-traffic", "ab-testing", "decision-tree", "statistical-power", "conversion-research"]
updated: "2026-12"
---

## The Core Idea

Whether you can test a page depends on how many conversions it produces, not how many visitors it gets. Once you know that count, the method chooses itself. The damage on low-traffic sites comes from two opposite errors: running tests that can never conclude, and shipping untested opinions while calling them wins.

## The Baseline

Kohavi, Tang and Xu explain that the sample an experiment needs is set by three things: the baseline conversion rate, the smallest effect you want to be able to detect, and how much risk of a false or missed result you accept. Smaller effects need far larger samples, and the relationship is steep: halving the effect you want to detect roughly quadruples the sample.

From that arithmetic, practitioners draw a standard conclusion. When a page cannot reach the required sample in a reasonable time, an underpowered test is worse than no test. It either shows nothing, or it shows a "winner" that is mostly noise. The usual advice is to lean on research instead: fix what is broken, talk to customers, watch people use the page.

That advice is correct and incomplete. "Do research instead" does not tell you which method fits which page, or how much to believe the outcome.

## The Upgrade

The upgrade is a decision tree keyed to one number, plus a label that travels with every decision.

### The number

Count **M**: monthly conversions on the page's deciding metric, both versions combined. Then use this approximation, which holds for the conventional settings of 80% power and 5% significance when conversion rates are low:

```text
conversions needed per version = 16 / (relative lift x relative lift)

50% lift (0.5)  ->  64 per version   -> about 130 a month for a four-week test
30% lift (0.3)  -> 178 per version   -> about 355 a month
20% lift (0.2)  -> 400 per version   -> about 800 a month
10% lift (0.1)  -> 1,600 per version -> about 3,200 a month
```

Treat these as planning figures and confirm with a sample size calculator before launch. The bands below follow from them; they are working rules, not laws.

### The tree

```text
Q1. Is the change a defect fix? (something broken, unreadable, or
    violating a usability convention, confirmed by evidence)
    YES -> BRANCH A: fix and ship. No test at any traffic level.
    NO  -> Q2

Q2. What is M for this page?
    800 or more  -> test conventionally (changes expected to move 20%+)
    150 to 799   -> BRANCH B: test bold changes only
    under 150    -> Q3

Q3. Is there an earlier step with 150+ monthly actions that you have
    shown leads to the conversion?
    YES -> BRANCH C: test a bold change on that upstream step
    NO  -> BRANCH D: validate qualitatively, ship, read before and after
```

### Evidence and label for each branch

| Branch | Evidence required to act | Label to record |
| --- | --- | --- |
| A. Fix and ship | The defect reproduced on a real device, and confirmed working after the fix | **Fixed** |
| B. Bold test | A research-backed reason to expect a 30-50% lift, sample size planned in advance | **Tested** |
| C. Upstream test | Past data showing people who take the upstream action convert at a clearly higher rate | **Tested on proxy** |
| D. Qualitative | Two independent sources agreeing (for example poll answers and usability sessions) | **Judged** before launch, **Observed** after a before-and-after read |

The labels are the point. "Tested" means a controlled experiment reached its planned sample. "Tested on proxy" means the experiment was real but the metric was a stand-in. "Observed" means the number moved with no control group. "Judged" means you acted on reasoning. In a quarterly review, only the first may be called a proven win.

## How to Apply It

1. **Pull M** for each key page from your order or lead system, averaged over the last three months.
2. **List the changes you want to make** and run each through Q1. Ship the defect fixes this week.
3. **Route the rest** through Q2 and Q3. Write the branch beside each idea.
4. **Check the branch's evidence requirement.** If it is not met, the idea waits; gather the evidence or drop it.
5. **For Branch C, verify the proxy first.** Compare conversion among people who took the upstream action with those who did not.
6. **Record the label** in your change log on the day you act, and update it when later data arrives.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northgate Mechanical sells maintenance contracts for commercial heating and cooling systems. Its quote-request page gets about 2,600 visitors a month and 52 quote requests. So M = 52.

The marketer, Ibrahim, has three ideas.

**Idea 1: the tap-to-call number does nothing on phones.** Q1: defect. He reproduces it on two handsets, the developer repairs it, he confirms it dials. Label: **Fixed**.

**Idea 2: replace the generic headline with the four-hour emergency response commitment.** Not a defect. M is under 150, so Q3. The upstream step is clicking "Request a quote" on service pages, about 310 clicks a month. His records show clickers account for nearly all submitted quotes, so the proxy holds. Branch C: he tests the new headline on the service pages with clicks as the metric, expecting a large change because sales call notes name response time as the top concern. A four-week test at 310 clicks can detect a lift of roughly a third. Label when done: **Tested on proxy**, with quote requests watched as a check.

**Idea 3: shorten the contract-terms summary.** No upstream step isolates it and M is 52. Branch D. Poll answers and three usability sessions both show confusion about cancellation terms. He ships the rewrite as **Judged**, then reads eight weeks before and after and updates it to **Observed**.

None of the three is reported as a winning A/B test, because none was one.

## Common Mistakes

- **Counting visitors instead of conversions.** A busy page with few conversions still cannot conclude a test. Use M.
- **Running the test anyway "to see".** An underpowered test produces a story, not evidence. Take the branch the tree gives you.
- **Picking an upstream metric because it is big.** Clicks that do not lead to sales reward clickbait. Verify the link first.
- **Calling a Branch D change a win.** Record it as Judged or Observed, and say so when you present it.
- **Testing a timid change in Branch B.** If you cannot argue for a 30% effect, the change belongs in Branch D or the bin.

## Action Step

Choose your most important page. Look up its conversions for the last three months, divide by three to get M, and write it at the top of a page. Underneath, list three changes you have been considering and write a branch letter and the required evidence beside each. Circle any you can ship today under Branch A.

## Quiz

### Q1. A pricing page produces 220 trial starts a month. You want to test a slightly reworded subheading. What does the tree say?
- [ ] Run it for four weeks and stop when one version leads
- [x] Do not test it as designed; in this band only bold, research-backed changes are worth a test
- [ ] Run it for six months to collect enough sample
- [ ] Ship it and record it as Tested

**Why:** At 220 monthly conversions the page can only detect lifts of roughly 40% or more in a month. A subheading tweak will not plausibly produce that, so the test cannot conclude.

### Q2. A page has 60 monthly purchases. An earlier "view sizes" click happens 400 times a month. What must be true before you test on that click?
- [ ] The click must be at the top of the page
- [ ] The click count must be at least ten times the purchase count
- [ ] The testing tool must support click goals
- [x] Past data must show that people who click go on to purchase at a clearly higher rate

**Why:** An upstream metric is only useful as a stand-in if it leads to the real conversion. Without that link you would be optimizing for clicks that may not become sales.

### Q3. You fixed a broken discount-code field without a test, and orders rose the next month. How should the change be recorded?
- [x] As Fixed, with any later reading of the order trend noted separately as Observed
- [ ] As Tested, because orders went up
- [ ] As Judged, because no evidence was involved
- [ ] It should not be recorded, since defects are not experiments

**Why:** A verified defect fix earns the Fixed label. The rise in orders had no control group, so it is an observation and not proof of the fix's size of effect.
