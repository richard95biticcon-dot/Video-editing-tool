---
id: "retention-ltv/read-a-retention-curve"
title: "Read a Retention Curve: Three Shapes and What Each One Tells You to Fix"
track: "retention-ltv"
module: 1
order: 3
level: "beginner"
summary: "Build a cohort retention curve in a spreadsheet, match it to one of three shapes, and know whether to fix onboarding, the offer itself or long-term habit first."
objectives:
  - "Build a cohort retention table from a simple export of start and end dates"
  - "Classify a curve as an early drop, a never-flattening slide or a late decay using step survival"
  - "Avoid reading noise in small cohorts as a trend"
builds_on:
  - "Established growth practice: cohort retention curves, where a flattening curve shows customers who found lasting value"
tags: ["retention-curve", "cohort-analysis", "churn", "diagnostics", "spreadsheets"]
updated: "2026-12"
---

## The Core Idea

A single churn rate tells you how many customers you lose. A retention curve tells you *when* you lose them, and the timing points to the cause. Before you spend a week rewriting emails or redesigning a product, the shape of the curve tells you which of those two jobs you actually have.

## The Baseline

A **cohort** is a group of customers who started in the same period, such as everyone who joined in March. A **retention curve** plots the share of that cohort still active after one period, two periods, and so on. It always starts at 100% and slopes down.

The standard reading, used widely in growth and product teams, is to look for the point where the curve goes flat. A flat section means the customers who remain keep staying: they have found lasting value. A curve that keeps sliding toward zero means nobody has, and adding customers on top only postpones the problem. Cohorts also keep old and new customers apart, so a change you made in June shows up in the June cohort instead of being buried in an average.

## The Upgrade

"Look for flattening" is correct and leaves you staring at a line. You still need a way to measure flatness, a rule that links each shape to a fix, and a layout that works with few customers.

### 1. Measure flatness with step survival

Judging flatness by eye is unreliable. Instead, for each period calculate **step survival**: of the customers active at the start of that period, what share were still active at the end?

```text
Step survival (month n) = active at end of month n / active at end of month n-1
```

If step survival climbs toward the high nineties, the curve is flattening. If it sits at roughly the same figure period after period, it is not.

### 2. Match the shape to the fix

| Shape | How it looks in the numbers | Most likely cause | Where to work first |
| --- | --- | --- | --- |
| **Cliff then shelf** | Low step survival in the first period or two, then high and rising | Onboarding failed, or the sale promised something the product does not deliver | The first period: first win, setup, expectations set before purchase |
| **Slide** | Step survival stays at a similar level and never climbs | The offer does not hold anyone: a fit or value problem | The offer and the target customer. Better messages will not fix this |
| **Slow leak** | A shelf forms, then step survival drifts down again later | Use fades into non-use, or the customer's needs change | Reasons to return, and a next stage for customers who outgrow you |

**Decision rule:** check for the slide first. If no cohort and no segment produces a shelf, stop polishing onboarding and go looking for any subgroup whose curve does flatten; that subgroup is your real market. If there is a shelf, fix the cliff before the slow leak, because every customer you save early also benefits from later fixes.

### 3. A layout that survives small numbers

```text
Rows:    one per cohort (start month)
Columns: Start | M1 | M2 | M3 | M4 | M5 | M6
Block 1: count of customers still active
Block 2: Block 1 divided by Start (the curve)
Block 3: each cell in Block 1 divided by the cell to its left (step survival)
```

Always keep the counts visible beside the percentages. In a cohort of 20, one customer is five points. As a working rule, pool monthly cohorts into quarters until each row has at least 30 customers, and do not treat a difference between two cohorts as real unless it amounts to more than two or three actual people. A month that looks better by one customer is noise, not a result.

## How to Apply It

1. **Export three fields** per customer: an identifier, start date, and end date (blank if still active).
2. **Assign each customer to a cohort** by start month.
3. **Fill Block 1** by counting, for each cohort, who was still active at the end of each month.
4. **Pool rows** until each has 30 or more customers, then calculate Blocks 2 and 3.
5. **Ignore incomplete cells.** A cohort that started three months ago has no month-four figure; leave it blank, not zero.
6. **Classify the shape** using Block 3 and the table above.
7. **Write the decision** in one line: shape, the period where the largest loss happens, and the area you will work on.

## Worked Example

*Hypothetical business; numbers are illustrative.* Byte Club runs weekly online coding classes for children aged 8 to 12, billed monthly to parents. Monthly cohorts are around 40 families, so the founder pools January to March into one cohort of 120.

| | Start | M1 | M2 | M3 | M4 | M5 | M6 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Active | 120 | 84 | 72 | 66 | 63 | 61 | 60 |
| Retention | 100% | 70% | 60% | 55% | 53% | 51% | 50% |
| Step survival | | 70% | 86% | 92% | 95% | 97% | 98% |

Step survival rises steadily to 98%. This is a cliff then a shelf: half of families settle in and stay, and 36 of the 60 losses happen in the first month.

The founder had been planning a loyalty reward for families at the one-year mark. The curve says that is the wrong end. The work goes into month one: what a child completes in the first two classes, and whether the sign-up page sets an accurate picture of the weekly commitment.

She also notices February's cohort alone retained 74% at month one against January's 68%. With about 40 families in each, that is a difference of two or three families. She notes it and does not act on it.

## Common Mistakes

- **Plotting one blended line for all customers.** It mixes old and new behavior. Plot by cohort.
- **Declaring a shelf too early.** Two flat months can be a pause. Wait until step survival has stayed high for several periods.
- **Treating a slide as a messaging problem.** If nobody stays, reminders and discounts only delay the exit. Revisit the offer and who it is for.
- **Comparing percentages without counts.** Put the number of customers next to every percentage before drawing a conclusion.
- **Entering zeros for periods that have not happened yet.** It makes recent cohorts look like disasters. Leave them blank.

## Action Step

Export start and end dates for every customer who joined in the last 12 months. Build Block 1 for pooled quarterly cohorts, then calculate step survival for your oldest cohort. Write down which of the three shapes it is and the single period in which you lose the most customers.

## Quiz

### Q1. A cohort's step survival is 88%, 87%, 89%, 88%, 87% and 88% across its first six months. What does this suggest?
- [ ] A cliff then a shelf; fix onboarding
- [ ] A healthy business, since 88% is high
- [ ] A slow leak; build a loyalty reward
- [x] A slide; the offer is not holding any group of customers

**Why:** Step survival never climbs, so no shelf forms and the cohort keeps shrinking at the same pace. That points to fit or value, which messaging cannot repair.

### Q2. Your March cohort of 18 customers retained 61% at month two; your April cohort of 21 retained 71%. You changed the welcome email in April. What is the sound conclusion?
- [ ] The new welcome email raised retention by ten points
- [x] The gap is about two customers, so it is too small to credit to the email
- [ ] April customers are a better fit and should be targeted
- [ ] Retention curves do not work below 100 customers

**Why:** In cohorts this small, ten points is roughly two people. Pool cohorts and wait for a difference larger than a few customers before crediting a change.

### Q3. A curve drops to 45% in month one, holds near 43% through month eight, then slides to 30% by month fourteen. Which is the right order of work?
- [x] Fix the first-month loss, then address the late decay
- [ ] Address the late decay first, since those customers are worth more
- [ ] Rebuild the offer, because the curve never flattens
- [ ] Do nothing until the curve has run for three years

**Why:** A shelf exists, so the offer holds some customers. The biggest loss is the early cliff, and customers saved there also benefit from any later fix.
