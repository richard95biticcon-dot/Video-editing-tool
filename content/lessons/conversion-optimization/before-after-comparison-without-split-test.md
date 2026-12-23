---
id: "conversion-optimization/before-after-comparison-without-split-test"
title: "When You Cannot Split Traffic: Read a Before-and-After Change Without Kidding Yourself"
track: "conversion-optimization"
module: 7
order: 5
level: "advanced"
summary: "Judge an untested page change with matched weeks, a steady traffic mix, an unchanged comparison page and a noise band set in advance, then label your confidence."
objectives:
  - "Set a noise band from past weekly data before looking at the result of a change"
  - "Use an unchanged comparison page or segment to separate the change's effect from everything else that happened"
  - "Assign one of three confidence labels to a before-and-after reading and report it without overstating"
builds_on:
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: the hierarchy of evidence, interrupted time series and difference-in-differences"
tags: ["before-after-analysis", "low-traffic", "measurement", "causal-inference", "conversion-rate"]
updated: "2026-12"
---

## The Core Idea

Your conversion rate moves every week for reasons unrelated to your page. A before-and-after comparison is only worth reading if you first measure how much it moves by itself, and then ask whether the change pushed it further than that. Most "the redesign lifted conversions 18%" claims are ordinary wobble with a story attached.

## The Baseline

Kohavi, Tang and Xu describe a hierarchy of evidence. Controlled experiments sit near the top because random assignment makes the two groups alike in everything except the change. Observational comparisons rank lower, because whatever else differed between the groups or the periods is mixed into the result.

For situations where an experiment is not possible, they describe methods that recover some rigour. Two matter here:

- **Interrupted time series.** Measure the metric repeatedly before and after the change and look for a break in the pattern, not just a difference between two averages.
- **Difference-in-differences.** Track a second group that did not receive the change. Whatever happened to that group is your estimate of what would have happened anyway. The change's effect is the difference between the two movements.

The authors are plain that these are weaker than experiments and can mislead when something else changed at the same time.

## The Upgrade

Those methods are usually taught with statistical modelling a small site cannot support. Here is a protocol that keeps their logic using a spreadsheet and four rules.

### Rule 1: Whole matched weeks

Compare complete weeks only, Monday to Sunday against Monday to Sunday. Use at least eight weeks before and at least two after, and three if you can wait. Exclude the week the change went live.

### Rule 2: Hold the traffic mix constant

A page's overall rate shifts whenever the blend of visitors shifts. Pick **one stable source and device**, for example organic search on mobile, and read the result inside that slice only. If a campaign started or stopped in the period, that source is out.

### Rule 3: Track a comparison alongside

Choose a page or segment that was **not** changed but is exposed to the same outside forces: a sibling product page, or a different region seeing the old version. Record its rate for the same weeks.

### Rule 4: Set the noise band before you look

From the eight "before" weeks, take the lowest and highest weekly rate. That range is the **noise band**: what the metric does with no help from you. Write it down, then apply this decision rule:

```text
EFFECT DETECTED only if:
  a) every "after" week falls outside the band, on the same side, AND
  b) the comparison page's "after" weeks stay inside its own band.

Otherwise: NO DETECTABLE EFFECT.
```

This is a judgment rule, not a significance test. It is deliberately hard to pass.

### The confidence label

Every reading gets one of three labels, used verbatim in reports:

| Label | When it applies | What you may say |
| --- | --- | --- |
| **No detectable effect** | Any after-week falls inside the band | "We could not see a change. It may have a small effect we cannot measure." |
| **Observed shift, comparison steady** | Rules a and b both met, and the change log is clean | "The rate moved beyond its normal range while a comparable page did not. Likely due to the change; not tested." |
| **Observed shift, confounded** | The changed page moved, but so did the comparison, or something else changed | "The rate moved, and we cannot separate the page change from other causes." |

There is no label that says proven. Keep a **change log** for the period covering prices, promotions, campaigns, outages, tracking or consent changes, and seasonal events. Any entry in the after period caps the label at confounded.

## How to Apply It

1. **Before making the change, export eight whole weeks** of the deciding metric for one stable source and device.
2. **Write down the noise band** for the page and for the comparison page.
3. **Start the change log** and note the launch date.
4. **Ship the change at the start of a week** where possible, and discard the launch week.
5. **Collect two or three whole after-weeks** for both pages in the same slice.
6. **Apply the decision rule**, check the change log, and assign the label.
7. **Record the reading** with the band, the weekly figures and the label, and revisit it after two more weeks.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kerbwise Driving School takes bookings for lesson packages through a single booking system that cannot split traffic. Owner Dagny replaces a five-column package comparison on the beginner page with one recommended starter package and a link to the alternatives.

She reads organic search visitors on mobile only. The unchanged comparison is the refresher-lessons page.

| | Eight weeks before (weekly booking rate) | Noise band |
| --- | --- | --- |
| Beginner page | 3.1, 2.6, 3.4, 2.9, 3.6, 2.8, 3.2, 3.0 | 2.6% to 3.6% |
| Refresher page | 2.2, 1.8, 2.5, 2.0, 2.3, 1.9, 2.4, 2.1 | 1.8% to 2.5% |

She writes both bands down, ships on a Monday and discards that week.

| | Three weeks after |
| --- | --- |
| Beginner page | 3.9, 4.2, 3.8 |
| Refresher page | 2.1, 2.4, 2.0 |

All three beginner weeks sit above 3.6%. All three refresher weeks sit inside their band. Her change log shows no price change and no campaign. One entry gives her pause: school holidays begin in two weeks, though not yet. She notes it.

Her label: **Observed shift, comparison steady.** Her report reads: "Beginner bookings from mobile search rose beyond their normal range after the change while the refresher page did not move. Likely caused by the change. Not a controlled test; to be re-read in two weeks, before the holidays distort it."

Had the refresher page also jumped to 3%, the same beginner figures would have earned **confounded**, pointing to demand and not design.

## Common Mistakes

- **Comparing last week with this week.** Two points have no noise band. Use eight weeks before.
- **Reading the blended page rate.** A shift in traffic mix will pass for an effect. Read one stable slice.
- **Setting the band after seeing the result.** You will draw it to fit. Write it down first.
- **Quoting a percentage lift.** The method detects a shift; it does not size one reliably. Report the label and the ranges.
- **Skipping the change log.** Without it you cannot rule out the promotion you forgot about.

## Action Step

Export the last eight whole weeks of conversion rate for your most important page, for one traffic source on one device type. Write the lowest and highest values on one line as your noise band. Then look at the last change you credited with a win and check whether its after-weeks sat outside that band.

## Quiz

### Q1. A page's noise band is 4.0% to 5.5%. After a change, the three after-weeks are 5.8%, 5.2% and 6.0%. The comparison page is steady. Which label applies?
- [ ] Observed shift, comparison steady
- [x] No detectable effect
- [ ] Observed shift, confounded
- [ ] Proven improvement

**Why:** One after-week, 5.2%, falls inside the band, so the rule's first condition is not met. The change may have helped, but this method cannot distinguish it from ordinary variation.

### Q2. The changed page moves clearly above its band for three weeks, and the unchanged comparison page also moves above its own band. What is the most reasonable reading?
- [ ] The change worked even better than expected
- [ ] The comparison page should be discarded from the analysis
- [ ] The noise band was set too narrow
- [x] Something outside the page, such as demand or a traffic shift, is probably driving both

**Why:** The comparison page shows what happened without the change. If it moved too, the shared cause cannot be the change, so the label is confounded.

### Q3. Why read the result inside one traffic source and device instead of the whole page's rate?
- [x] The overall rate shifts whenever the blend of visitors changes, which can look like an effect of the page
- [ ] Analytics tools cannot report an overall rate accurately
- [ ] Single-source rates are always higher
- [ ] It makes the noise band wider and easier to pass

**Why:** Different sources and devices convert at different rates, so a change in mix moves the blended figure with no change in behaviour. Holding the slice constant removes that explanation.
