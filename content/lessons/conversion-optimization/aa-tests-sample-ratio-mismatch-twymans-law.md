---
id: "conversion-optimization/aa-tests-sample-ratio-mismatch-twymans-law"
title: "Trust the Test Before You Trust the Result: A/A Checks, Sample Ratio Mismatch and Twyman's Law"
track: "conversion-optimization"
module: 7
order: 1
level: "advanced"
summary: "Complete a six-line validity checklist before anyone sees the lift, so a broken test is caught as broken instead of being shipped as a win."
objectives:
  - "Check a finished test for sample ratio mismatch, tracking gaps, flicker and partial weeks before reading its outcome"
  - "Name the consent and cookie causes that drop or re-assign visitors unevenly on current sites"
  - "Apply a written surprise rule that sends an unexpectedly large win to a re-run instead of a launch"
builds_on:
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: A/A tests, sample ratio mismatch and Twyman's law"
tags: ["ab-testing", "test-validity", "sample-ratio-mismatch", "aa-test", "experiment-quality"]
updated: "2026-12"
---

## The Core Idea

A test result is two claims stacked on top of each other: the experiment ran correctly, and the variation performed differently. Almost everyone checks only the second. If the first is false, the lift figure is not a weak answer; it is no answer, and it usually errs in the flattering direction. So you audit the machinery first, and you do it before you know who is ahead.

## The Baseline

In *Trustworthy Online Controlled Experiments*, Ron Kohavi, Diane Tang and Ya Xu describe three habits that separate reliable experimentation from number-watching.

**A/A tests.** Split traffic between two identical versions. Nothing differs, so the tool should report no difference, the split should match the plan, and its counts should agree with your own records. If an A/A test keeps "finding" winners, the setup is faulty. One caution: at a 5% significance level, about one honest A/A test in twenty will show a significant difference by chance alone, so a single odd result is a prompt to repeat, not proof of a fault.

**Sample ratio mismatch (SRM).** You planned a 50/50 split, and the visitor counts came out noticeably uneven. The authors treat this as a sign the experiment is broken, because whatever removed visitors from one side rarely removed a random sample of them. Results from a test with SRM should not be read at all.

**Twyman's law.** Named after the media researcher Tony Twyman, it holds that a figure which looks unusually interesting is usually wrong. A startling lift is more often a bug than a breakthrough.

## The Upgrade

The book gives the concepts. What a small team needs is an order of operations, because once you have seen a 30% lift you will find reasons to forgive every warning sign. The fix is a **pre-read checklist**: one person completes it using visitor counts only, with the conversion columns hidden, and the result is opened only if every line passes.

| # | Check | Pass condition |
| --- | --- | --- |
| 1 | Split | Visitor counts match the planned ratio (see the calculation below) |
| 2 | Tracking parity | A real test conversion registers in each version, and the tool's total conversions are close to the count in your order or lead system |
| 3 | Flicker | On a mid-range phone with a throttled connection, the original never flashes before the variation appears |
| 4 | Whole weeks | The test started and ended on the same weekday and ran at least two full weeks |
| 5 | Consent and identity | Assignment happens at the same moment relative to the consent banner in both versions, and few visitors were recorded in both |
| 6 | Surprise | The expected range of lift was written down before launch |

**The split calculation.** For a 50/50 test, add both counts and halve the sum to get the expected count. Then:

```text
score = 2 x (difference between one version and expected)^2 / expected
Fail the check if score is above 10.83
```

That is a chi-squared test with a strict threshold, roughly a one-in-a-thousand chance of seeing that imbalance by luck. The strictness is deliberate: you want an alarm that rarely cries wolf, so that when it sounds, you stop.

**The causes older guidance does not cover.** Line 5 exists because current sites lose visitors in new ways:

- **Consent timing.** If the testing script waits for consent but the variation changes how quickly or prominently the banner can be answered, one side records fewer people.
- **Short-lived cookies.** Some browsers cap how long a script-set cookie survives. A returning visitor whose cookie has expired is assigned again, possibly to the other version, and may be counted as two people.
- **Redirect and load losses.** If the variation is served by redirect or loads a heavier script, fast leavers disappear before the tracking tag fires. Those missing visitors are mostly non-buyers, which inflates the variation's rate.

**The surprise rule.** A result is surprising if it falls outside the range you wrote down before launch, or if a small change produced a lift larger than any earlier test on the site. A surprising win is re-run before it is shipped, forecast or announced. Run a fresh A/A test whenever you install a tool, change your consent setup or rebuild page templates.

## How to Apply It

1. **Before launch, write the expected range** of lift in the test plan, alongside the planned ratio.
2. **Do a test conversion in each version** on a phone and a laptop, and confirm both appear in the tool and in your back-end system.
3. **Run to your planned end date**, in whole weeks.
4. **Give the checklist to someone who has not seen the result**, or export visitor counts only.
5. **Calculate the split score.** Above 10.83, stop: diagnose, fix, and run again. Do not salvage the data.
6. **Open the result only after six passes**, then apply the surprise rule.
7. **Record the checklist** with the test, whether it passed or failed.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernhaus sells houseplants online. It tests adding a care-guide panel beside the add-to-basket button, split 50/50, and writes an expected range of 0% to 10% more orders.

After three weeks the dashboard shows 31% more orders for the variation. The marketing lead, Odile, runs the checklist before the team meeting:

- **Split:** control 10,600 visitors, variation 10,000. Expected is 10,300 each. Score = 2 x 300 x 300 / 10,300 = 17.5. That is above 10.83. **Fail.**
- **Surprise:** 31% against an expected ceiling of 10%. **Flag.**

She investigates. The care panel loads a script that delays the analytics tag, so visitors who leave within a second or two are never counted in the variation. The variation is missing about 600 people, nearly all non-buyers, which makes its order rate look far better than it is.

The developer moves the tag ahead of the panel script. The re-run passes all six lines, with counts of 10,410 and 10,370, and shows a 4% difference that is not conclusive. The panel is kept for its service value and recorded as untested for conversion. Nobody announces a 31% win that would have vanished at the bank.

## Common Mistakes

- **Reading the lift first and checking validity afterwards.** Hide the outcome until the checklist is done.
- **Excusing a mismatch because the result is positive.** A failed split invalidates wins and losses alike. Fix and re-run.
- **Trying to correct the data.** Dropping "bad" days or re-weighting after the fact adds a second error. Start again.
- **Treating one odd A/A result as proof of a fault.** Chance produces some. Repeat it and look for a pattern.
- **Trusting only the tool's numbers.** Reconcile conversions with your order or lead system every time.

## Action Step

Open your most recent completed test. Write down the visitor count for each version and the planned ratio, compute the split score, and note the start and end weekdays. Then write one sentence: "This test passes or fails the pre-read on line __." Save the six-line checklist into your test plan template.

## Quiz

### Q1. A 50/50 test finishes with 8,000 visitors in control and 8,600 in the variation, and the variation shows a 12% lift. What should you do?
- [ ] Ship it, because more visitors in the variation makes the result stronger
- [ ] Remove 600 random visitors from the variation and recalculate
- [x] Compute the split score, treat the test as invalid if it fails, find the cause and re-run
- [ ] Extend the test for another week so the counts even out

**Why:** Expected is 8,300 each, giving a score of about 21.7, well above 10.83. The mismatch means something removed or added visitors non-randomly, so the lift cannot be read or repaired.

### Q2. Why is the checklist completed with the conversion data hidden?
- [x] Knowing which version is ahead makes people forgive warning signs that would otherwise stop them
- [ ] Conversion data is not available until the validity checks have run
- [ ] Visitor counts are more accurate than conversion counts
- [ ] It makes the test reach significance sooner

**Why:** The checks are only useful if they can veto a result. Once a team has seen a win, every flaw gets explained away, so the order of operations protects the judgment.

### Q3. A button-colour change shows a 40% lift, passing every validity line. Your written expected range was 0% to 5%. What is the right next move?
- [ ] Announce it, since the test passed validation
- [ ] Discard it as obviously false
- [ ] Halve the figure and use that in the revenue forecast
- [x] Re-run the test before shipping or forecasting from it

**Why:** Twyman's law says an unusually interesting figure is usually wrong. Passing the checklist makes it worth replicating, and replication is what earns it belief.
