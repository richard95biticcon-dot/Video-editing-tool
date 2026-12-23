---
id: "conversion-optimization/sample-size-power-minimum-detectable-effect"
title: "Sample Size Before You Start: Power, Minimum Detectable Effect and How Long to Run"
track: "conversion-optimization"
module: 6
order: 2
level: "intermediate"
summary: "Work out how many visitors a test needs before you launch it, and use a go or no-go rule to redesign tests your traffic could never finish."
objectives:
  - "Estimate the sample a test needs from the baseline rate and the smallest effect worth detecting"
  - "Convert that sample into a run time in whole weeks and apply a go or no-go rule"
  - "Redesign a no-go test by making the change bolder, moving it to a busier step or switching method"
builds_on:
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: plan power and sample size in advance from the baseline rate and the smallest effect you need to detect"
tags: ["ab-testing", "sample-size", "statistical-power", "test-planning", "low-traffic"]
updated: "2026-12"
---

## The Core Idea

Whether a test can give you an answer is decided before it starts, by arithmetic. Three inputs (how often visitors convert now, how small a change you want to be able to see, and how much traffic you have) tell you how long the test must run. If the answer is four months, the useful move is to redesign the test, not to launch it and hope.

## The Baseline

In *Trustworthy Online Controlled Experiments*, Ron Kohavi, Diane Tang and Ya Xu treat sample size as a planning step. You fix four things up front:

- **Baseline rate:** the current conversion rate of the step being tested.
- **Minimum detectable effect (MDE):** the smallest difference you want the test to be able to find.
- **Significance level:** how often you accept calling a winner when there is no real difference, conventionally 5 percent.
- **Power:** the chance the test detects an effect of the MDE size when it really exists, conventionally 80 percent.

From these comes the number of visitors each version needs. The book also gives a widely used shortcut for those conventional settings: the sample per version is roughly sixteen times the variance of the metric, divided by the square of the absolute difference you want to detect. For a conversion rate *p*, the variance is *p* times (1 minus *p*).

Two consequences matter more than the formula. Halving the MDE roughly quadruples the sample. And a low baseline rate needs far more visitors than a high one to detect the same relative change.

## The Upgrade

The book's authors write from experience with products that see enormous traffic, where the question is how precisely to measure. For a smaller site the question is harsher: can this test finish at all? Planning tools answer with a number of visitors and leave the decision to you. The worksheet below turns that number into a decision.

### The pre-test worksheet

| Line | Question | Your answer |
| --- | --- | --- |
| 1 | Which step is tested, and what is its current rate? | |
| 2 | What is the smallest relative lift that would change what you do? | |
| 3 | Absolute difference (line 1 times line 2) | |
| 4 | Sample per version: 16 x rate x (1 - rate) / (line 3 squared) | |
| 5 | Eligible visitors per week reaching this step | |
| 6 | Weeks needed: (line 4 x number of versions) / line 5, rounded **up** to a whole week | |
| 7 | Go or no-go | |

Line 2 is a business question, not a statistics one. Choose the smallest lift that would be worth the cost of building and keeping the change. Do not choose the lift you hope for.

### The go or no-go rule

Set a ceiling in whole weekly cycles before you fill in the sheet. Four weeks is a sensible default for a small site; six is a reasonable outer limit. Long tests suffer as cookies expire, campaigns change and seasons shift, so the data at the end is not comparable with the data at the start.

- **Line 6 at or under the ceiling:** go. Run exactly that many whole weeks.
- **Line 6 over the ceiling:** do not run the test as designed. Pick one of three exits:

1. **Make the change bolder.** A change you would expect to produce a larger effect needs a fraction of the sample. Raise the MDE only if the variation honestly justifies it; a button colour does not become a 40 percent idea because the arithmetic wants it to.
2. **Move the test to a busier step.** A step with a higher rate, such as add-to-cart instead of purchase, reaches its sample sooner. The cost: you measure a step, not the sale, so record the final outcome as a check.
3. **Use a non-test method.** Usability sessions or a careful before-and-after read, recorded honestly as weaker evidence. See "Too Little Traffic to Test? A Decision Tree for What to Do Instead".

### Why whole weeks

Weekday and weekend visitors often differ in device, intent and time available. A test that runs ten days counts some weekdays twice and tilts the mix. Even when the sample arrives in nine days, run fourteen.

## How to Apply It

1. Pull the current rate for the exact step and audience the test covers, over the last four full weeks.
2. Decide the smallest lift worth acting on and write down why.
3. Compute line 4 with the shortcut, then confirm it in a sample size calculator set to 80 percent power and 5 percent significance. The two should be close.
4. Count eligible weekly visitors, not total site traffic.
5. Fill in line 6, compare it with your ceiling and write go or no-go.
6. For a no-go, rework the sheet for each exit and choose the one that fits.
7. Put the end date in the calendar before launch.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kettle and Leaf sells loose-leaf tea online. Its product pages receive 4,000 visitors a week and 3 percent of them buy. The owner wants to test a brewing-guide block under the product photos, with a four-week ceiling.

**As designed.** She decides a 20 percent relative lift (3.0 to 3.6 percent) is the smallest worth keeping. Absolute difference: 0.006. Sample per version: 16 x 0.03 x 0.97 / 0.006 squared, which is about 12,900. Two versions need about 25,900 visitors: 6.5 weeks, rounded up to 7. **No-go.**

**Exit 1, bolder.** Her research shows shoppers unsure which tea suits them. A guided "find your tea" selector replacing the top of the page is a change she could plausibly expect to be worth 40 percent or nothing. Absolute difference: 0.012. Sample per version: about 3,200, so 6,500 in total: under two weeks, run for 2 whole weeks. **Go.**

**Exit 2, busier step.** Keep the brewing guide but decide on add-to-cart, which sits at 12 percent. A 15 percent relative lift is 0.018. Sample per version: 16 x 0.12 x 0.88 / 0.018 squared, about 5,200, so 10,400 in total: 2.6 weeks, run for 3. **Go**, with purchases recorded alongside.

She picks the selector, because it tests the stronger research finding, and books the two-week end date.

## Common Mistakes

- **Choosing the MDE to make the test fit.** Decide what is worth detecting first; if it does not fit, change the test.
- **Counting all site traffic.** Only visitors who reach the tested step and qualify for the test count.
- **Running until the sample arrives mid-week and stopping.** Round up to the whole week.
- **Adding a third and fourth variation casually.** Every extra version needs its own full sample.
- **Reading an underpowered test as "no effect".** A test that could not have detected the change tells you nothing either way.

## Action Step

Fill in the seven-line worksheet for the next test on your list using last month's numbers. Write go or no-go at the bottom. If it is a no-go, rework line 2 or line 1 for one of the three exits and note which you would choose.

## Quiz

### Q1. A page converts at 2 percent and gets 1,500 eligible visitors a week. The worksheet says a 10 percent relative lift needs about two years. What is the sound response?
- [ ] Launch it and stop whenever the result looks clear
- [ ] Raise the MDE to 60 percent on the same small copy tweak so the sheet passes
- [x] Redesign: test a bolder research-backed change, move to a busier step, or use a non-test method
- [ ] Run it for four weeks and treat a flat result as proof the change does nothing

**Why:** The test cannot finish inside any sensible ceiling. Inflating the MDE without changing the variation, or reading an underpowered result, both produce conclusions the data cannot support.

### Q2. Your test reaches its planned sample on day 10. When should it end?
- [ ] Day 10, because the sample is complete
- [ ] As soon as the dashboard shows significance
- [ ] Day 12, to add a small safety margin
- [x] Day 14, so both versions cover two full weekly cycles

**Why:** Whole weeks keep the weekday and weekend mix balanced. Stopping on day 10 over-represents some days of the week.

### Q3. You move a test from the purchase step to the add-to-cart step to reach the sample faster. What do you give up?
- [x] Certainty that the change affects sales, so you record purchases as a check
- [ ] Nothing, because add-to-cart and purchase always move together
- [ ] The ability to run the test in whole weeks
- [ ] The need to set an MDE in advance

**Why:** A busier step is measurable sooner, but it is a step toward the sale, not the sale. More carts with no more orders is not a win.
