---
id: "conversion-optimization/segmenting-test-results-without-fishing"
title: "Segment Test Results Without Fishing: Simpson's Paradox, Multiple Comparisons and Follow-Up Tests"
track: "conversion-optimization"
module: 8
order: 1
level: "advanced"
summary: "Read an A/B test by segment with three pre-named cuts, a per-segment split check and a table that exposes thin samples, so real differences surface and invented ones do not."
objectives:
  - "Name up to three segments before a test starts and justify each with a mechanism"
  - "Check each segment's visitor split before comparing rates, and spot a Simpson's paradox reversal"
  - "Sort post-test segment observations into results and leads for follow-up tests"
builds_on:
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: segment differences, Simpson's paradox and multiple comparisons"
tags: ["ab-testing", "segmentation", "simpsons-paradox", "multiple-comparisons", "test-analysis"]
updated: "2026-12"
---

## The Core Idea

A test was sized to answer one question: did the variation beat the control for everyone who saw it? Every segment you open afterwards asks a new question with less data behind it. Segment analysis is worth doing, because averages hide real differences, but it only produces knowledge when the segments were chosen before the data existed and the data inside each one is sound.

## The Baseline

In *Trustworthy Online Controlled Experiments*, Ron Kohavi, Diane Tang and Ya Xu make three points about segments.

**Effects can differ by group.** A change that helps phone visitors may do nothing, or harm, on desktop. The overall figure is a blend.

**Simpson's paradox.** When the two versions hold different proportions of a high-converting group and a low-converting group, the combined result can point the opposite way from every individual group. It appears in tests when the allocation was changed partway through or differs between segments.

**Multiple comparisons.** Each segment comparison has its own chance of showing a difference through noise alone. With a five percent false-positive threshold and twenty independent segments where nothing real is happening, the chance that at least one looks significant is roughly two in three. Look at enough slices and one will always "win".

## The Upgrade

The book explains the dangers. What a small team needs is a set of rules it can follow on a Tuesday afternoon with a results screen open. Here are four, plus a table.

**Rule 1: Three named segments, written before launch.** Add a line to the test plan listing at most three segments, each with a reason the effect might differ there. "Device, because the variation moves the gallery above the price and the phone layout changes most" is a reason. "Let us see what turns up" is not. Only these three count as analysis.

**Rule 2: A stricter bar for the three.** You are now making three extra comparisons. The simplest correction is to divide your significance threshold by the number of segments: with the usual 0.05 and three segments, a segment difference needs to clear about 0.017.

**Rule 3: Check the split before the rate.** For each segment, compare the visitors in control and variation against the planned ratio, exactly as you would for the whole test (see the lesson *Trust the Test Before You Trust the Result*). If a segment's split is off, its rates are unreadable, and a mismatch that differs between segments means the combined result is unreadable too. That is the Simpson's paradox condition.

**Rule 4: Everything else is a lead.** Any pattern you notice in a segment you did not name is logged as a hypothesis for a new test. It is never reported as a result, never used to rescue a losing test, and never shipped to that segment alone on this evidence.

**The segment table.** Sample size sits beside every rate, so nobody can quote a percentage without seeing what it rests on.

```
Segment | Control visitors | Control conv. | Rate | Variation visitors | Variation conv. | Rate | Split OK? | Thin?
```

Mark a row **thin** when either arm falls below a minimum number of conversions you set in advance. A floor of 100 per arm is a workable starting point, not a statistical law. Thin rows are shown and never interpreted.

## How to Apply It

1. **Before launch, write the three segments and their reasons** into the test plan, along with your thin-row floor.
2. **When the test ends, run the validity checks on the whole test first.** Do not open segments on a test that fails them.
3. **Fill in the table** for the three segments. Complete the two "visitors" columns before looking at any rate.
4. **Mark Split OK and Thin for every row.** Stop reading any row that fails either.
5. **For rows that pass, compare rates against the stricter threshold.** A difference that clears it is a segment finding; record it with its interval.
6. **Write leads separately.** Anything else you noticed goes in the backlog with the words "observed after the fact, untested".
7. **Turn the strongest lead into a follow-up test** that targets only that segment and is sized for it.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernhill Outdoor sells camping gear online. It tests a product page that moves the photo gallery above the price, planned as a 50/50 split. The pre-named segments are device, new versus returning, and paid versus unpaid traffic.

The combined result looks like a clear loss: control converts at 4.0 percent (400 orders from 10,000 visitors), the variation at 3.02 percent (302 from 10,000). The whole-test split is a perfect 50/50. The team is ready to bin the variation until the device table is filled in.

| Segment | Control visitors | Control orders | Rate | Variation visitors | Variation orders | Rate | Split OK? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Phone | 5,000 | 100 | 2.0% | 8,000 | 176 | 2.2% | No |
| Desktop | 5,000 | 300 | 6.0% | 2,000 | 126 | 6.3% | No |

The variation is ahead on phone and ahead on desktop, yet behind overall. Nothing mysterious happened. The variation received far more phone visitors, who convert at a third of the desktop rate, so its blended figure was dragged down. The cause turns up in the change log: a desktop layout bug led a developer to pause the variation on desktop for several days, and the phone share was raised to keep the test on schedule.

The right reading is not "the variation actually won". Both device rows fail the split check, so no rate in this test can be trusted, including the small leads inside each segment. The decision recorded is **invalid, re-run with fixed allocation**.

During the review someone spots that visitors from one email campaign ordered far more often in the variation: 14 orders against 5, from about 300 visitors each. It was not a named segment and both arms are thin. It goes in the backlog as a lead.

## Common Mistakes

- **Opening segments to rescue a loser.** If the overall test lost, a winning slice found afterwards is the multiple-comparisons trap. Log it and test it.
- **Trusting a 50/50 total.** The whole-test split can be perfect while segments are badly lopsided. Check each row.
- **Quoting rates without counts.** "Up 40 percent on tablet" means little if tablet produced 11 orders. Keep the counts in every report.
- **Shipping to a segment on a lead.** Personalising for a group based on a pattern nobody predicted builds on noise. Run the follow-up first.
- **Naming ten segments "in advance".** Pre-registration does not cancel the arithmetic. Three, each with a mechanism.

## Action Step

Open the plan for your next test, or your most recent one if nothing is queued. Add a section headed "Segments" and write three lines: the segment, the reason the effect might differ there, and your thin-row floor. Then paste the table header from this lesson underneath, ready to fill in when the test ends.

## Quiz

### Q1. A test lost overall. Afterwards you notice the variation won clearly among visitors from one referral partner, a group you had not named beforehand. What do you do?
- [ ] Report the test as a win for referral traffic
- [ ] Ship the variation to referral visitors only
- [x] Log it as a hypothesis and run a new test on that traffic
- [ ] Discard the observation because the test lost

**Why:** A pattern found after the fact in an unnamed segment is likely to be noise, but it is still a useful lead. Only a new test aimed at that segment can turn it into a result.

### Q2. Your variation has a higher rate than control on both phone and desktop, but a lower rate when the two are combined. What should you check first?
- [x] Whether the visitor split between control and variation differs by device
- [ ] Whether the significance threshold was set too strictly
- [ ] Whether tablet visitors were left out of the table
- [ ] Whether the test ran for a whole number of weeks

**Why:** A reversal between segment results and the combined result is Simpson's paradox, which arises when the versions hold different mixes of high- and low-converting groups. An uneven split by segment is the cause to look for.

### Q3. You pre-named three segments. One shows a difference with a p-value of 0.04, and both arms have plenty of conversions. How should you treat it?
- [ ] As a confirmed segment finding, since it is below 0.05
- [ ] As invalid, because segment results can never be trusted
- [ ] As a thin row that should be hidden from the report
- [x] As suggestive but short of the stricter bar that three comparisons require

**Why:** Three extra comparisons raise the chance of a false positive, so the threshold is divided by three to about 0.017. A result at 0.04 does not clear it and is best treated as a lead.
