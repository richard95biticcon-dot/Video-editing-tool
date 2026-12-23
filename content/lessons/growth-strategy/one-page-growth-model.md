---
id: "growth-strategy/one-page-growth-model"
title: "Build a One-Page Growth Model That Shows Where the Next Customer Comes From"
track: "growth-strategy"
module: 3
order: 4
level: "intermediate"
summary: "Lay out your business as a three-block spreadsheet, nudge each input by ten percent, and rank which lever moves the twelve-month result most."
objectives:
  - "Write your business as a growth equation with volumes, rates and a retention term"
  - "Run a ten percent sensitivity check and rank inputs by their effect on the outcome"
  - "Use low, expected and high ranges to see which conclusions survive your uncertainty"
builds_on:
  - "Sean Ellis and Morgan Brown — Hacking Growth: the fundamental growth equation"
tags: ["growth-model", "growth-equation", "sensitivity-analysis", "spreadsheet", "prioritization"]
updated: "2026-12"
---

## The Core Idea

A growth model is your business written as arithmetic: a few inputs multiplied and added until they produce customers and revenue. Its job is not to predict the future. Its job is to show which input, if improved a little, changes the result most, so you stop spreading effort evenly across things that matter unequally.

## The Baseline

In *Hacking Growth*, Sean Ellis and Morgan Brown tell every team to identify its fundamental growth equation: the handful of key levers which, combined, produce that particular company's growth. Their point is that the equation is specific to the business. A marketplace, a subscription app and a retailer each have different levers, and writing them down forces agreement on what drives results before anyone argues about tactics.

The equation is a simplification on purpose. It leaves out most of what happens in a business so the few things that matter can be seen.

## The Upgrade

An equation on a slide does not tell you where to experiment. The layout, the check and the range test below do.

### 1. A three-block spreadsheet layout

```text
BLOCK A - INPUTS (cells you type; one row each, with Low / Expected / High columns)
  Volumes:   starting customers, monthly leads per source
  Rates:     conversion per source, monthly churn
  Value:     revenue per customer per month

BLOCK B - MONTHLY ENGINE (formulas only; one column per month, 12 months)
  New customers     = sum over sources of (leads x conversion)
  Customers at end  = customers at start x (1 - churn) + new customers
  Monthly revenue   = customers at end x revenue per customer

BLOCK C - SENSITIVITY (one row per input)
  Month-12 revenue with that input improved 10%, and the % change versus base
```

Keep inputs and formulas strictly apart. If a number is typed inside a formula, you cannot test it.

### 2. The ten percent sensitivity check

Improve one input by ten percent, read month-12 revenue, reset it, and move to the next. For churn, "improve" means reduce it by a tenth, so 6 percent becomes 5.4 percent. Rank the inputs by the size of the change.

There is a trap. In a single chain of multiplications, every input moves the result by exactly ten percent, which tells you nothing. Differences appear only when the model contains the two things real businesses have: **more than one source added together**, and **retention carried from month to month**. That is why Block B separates sources and runs for twelve months.

### 3. Ranges, then a second question

A single guess for each input gives a single confident-looking answer. Fill in a low and a high value you would not be surprised by, then rerun the ranking at each extreme. A conclusion that holds across the range is worth acting on. One that flips is telling you to measure that input properly before betting on it.

Sensitivity shows payoff, not difficulty. So finish by asking of the top two or three inputs: **how hard is a ten percent improvement here?** A lever that ranks second but can be moved with one week of work often beats the first-ranked lever that needs a quarter.

## How to Apply It

1. **Write the equation in words.** Where do customers come from, what share convert, how many leave each month, what does each one pay?
2. **Build Block A** with one row per input and three columns for low, expected and high. Use your last three months for the expected values.
3. **Build Block B** as formulas across twelve monthly columns, referencing only Block A.
4. **Check the model against reality.** Does month one roughly match last month's real numbers? If not, fix the structure before trusting anything else.
5. **Run the sensitivity check** on every input and record the percentage change in month-12 revenue in Block C.
6. **Rerun the ranking at the low and high ends** of your two least certain inputs. Note whether the order changes.
7. **Mark the top two levers** and write beside each how hard a ten percent improvement would be. Those lines go into your experiment backlog.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tidewater Home Care is a recurring house-cleaning service with 120 active customers. Its inputs: 20 referral leads a month closing at 50 percent, 40 paid-ad leads closing at 20 percent, monthly churn of 6 percent, and $280 of revenue per customer per month.

That gives 18 new customers a month (10 from referrals, 8 from ads). Run forward twelve months, the model ends with about 214 customers and roughly $60,000 of monthly revenue, up from $33,600.

| Input improved by 10% | Month-12 revenue | Change |
| --- | --- | --- |
| Revenue per customer ($280 to $308) | about $66,000 | +10.0% |
| Churn (6.0% to 5.4%) | about $62,600 | +4.4% |
| Referral leads or referral close rate | about $62,500 | +4.1% |
| Paid leads or paid close rate | about $62,000 | +3.3% |

The owner had planned to raise the ad budget. The model says paid leads are her weakest lever, because ads supply fewer customers than referrals do.

She is unsure about churn and the paid close rate, so she tests the range. With churn at 8 percent and paid close rate at 15 percent, month-12 revenue falls to about $47,800; at 4.5 percent and 25 percent it reaches about $72,200. Revenue per customer ranks first at both ends, but churn swings from a clear second at the pessimistic end to last at the optimistic end. A lever whose rank flips like that needs measuring, so her first job is to work out churn properly from twelve months of invoices.

Then the difficulty question. Revenue per customer ranks first, and a ten percent lift could come from offering an add-on such as oven or fridge cleaning to existing customers. Churn ranks second on her expected numbers and may respond to a check-in call after the third visit. Both are cheaper than more ad spend. Those become her next two experiments.

## Common Mistakes

- **Modelling a single chain.** Every input then looks equally important. Split sources and include retention over time.
- **Typing numbers into formulas.** Hidden assumptions cannot be tested. Every assumption gets its own input cell.
- **Trusting the forecast.** The twelve-month figure is a comparison device. Use the ranking, not the dollar amount, and promise nobody that number.
- **Adding thirty inputs.** Detail feels rigorous and blurs the picture. Six to ten inputs is plenty for one page.
- **Stopping at sensitivity.** The biggest lever may be the hardest to move. Weigh payoff against effort before choosing.

## Action Step

Open a blank spreadsheet and build Block A for your business with at least two customer sources, a churn or repeat rate and revenue per customer. Add a twelve-month Block B, improve each input by ten percent in turn, and write down the ranked list.

## Quiz

### Q1. Your model is a single line: visitors x conversion rate x average order value. You raise each by ten percent and each lifts revenue by exactly ten percent. What does this tell you?
- [ ] All three inputs are equally worth working on
- [x] The model is too simple to rank inputs
- [ ] The spreadsheet contains an error
- [ ] Conversion rate should be the priority because it is a rate

**Why:** In a pure multiplication chain every input has identical sensitivity by construction. Differences show up once sources are added together and customers carry over between months.

### Q2. Sensitivity ranks churn first, but the ranking flips when you move churn between your low and high guesses. What is the best next move?
- [ ] Use the expected value and proceed with churn experiments
- [ ] Drop churn from the model because it is unreliable
- [ ] Average the low and high rankings
- [x] Measure churn properly from real records before committing effort based on it

**Why:** A conclusion that changes within your own uncertainty range is not yet a conclusion. Narrowing the range is the most valuable work available.

### Q3. Two levers rank first and second. The first needs a pricing overhaul taking a quarter; the second needs a one-week email change. How should you use the ranking?
- [ ] Always start with the first-ranked lever, since it has the largest payoff
- [ ] Ignore the ranking, since effort matters more than payoff
- [x] Weigh payoff against difficulty, which likely favors the second lever
- [ ] Work on both at once to save time

**Why:** Sensitivity measures payoff only. A slightly smaller payoff that can be tested in a week usually produces learning and results sooner than a larger one that takes months.
