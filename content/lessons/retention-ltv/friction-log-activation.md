---
id: "retention-ltv/friction-log-activation"
title: "Run a Friction Log: Remove What Stops New Customers From Taking the Key Action"
track: "retention-ltv"
module: 3
order: 2
level: "intermediate"
summary: "Walk your own onboarding with a stopwatch, tag every obstacle as a motivation, ability or prompt problem, and fix the step where the most new customers drop out."
objectives:
  - "Record every step, wait and decision between purchase and the activation point in a friction log"
  - "Tag each obstacle as a motivation, ability or prompt problem and choose the cheapest effective fix"
  - "Use step-to-step drop-off to decide which obstacle to remove first and to confirm the fix worked"
builds_on:
  - "BJ Fogg — Fogg Behavior Model: a behavior happens when motivation, ability and a prompt come together at the same moment"
tags: ["activation", "friction", "onboarding", "behavior-design", "drop-off"]
updated: "2026-12"
---

## The Core Idea

When a new customer fails to take the key action, the usual explanation is that they were not serious. More often the path was simply harder than you remember. A friction log is a written record of that path as a newcomer meets it, so you can see what to remove.

## The Baseline

BJ Fogg's Behavior Model says a behavior happens only when three things are present at the same moment: enough **motivation** to want it, enough **ability** to do it, and a **prompt** that says do it now. If the behavior does not happen, at least one of the three is missing.

Two parts of his teaching matter most here. Motivation and ability trade off: a hard action needs high motivation, while an easy one gets done even when motivation is modest. And when a behavior fails, Fogg advises reaching for motivation last. Motivation rises and falls by itself and is expensive to lift; making the action easier is far more dependable.

## The Upgrade

The model explains why a behavior fails. It does not find the failure for you. The friction log does, in four moves.

### 1. Log the path as a stranger

Use a new email address, a device you have never signed in on, and a timer. Start at the payment confirmation and stop at the activation point. Write one row for every:

- **Step**: anything the customer has to do
- **Wait**: any time they cannot proceed (a verification email, an approval, a delivery, a booking slot)
- **Decision**: any choice they must make, especially one they lack the knowledge to make

Your own walk-through has a blind spot: you know where everything is. So also watch two real new customers do it while you stay silent, and add the rows you missed.

### 2. Tag every obstacle

| Tag | The question to ask | Typical sign |
| --- | --- | --- |
| **P** Prompt | Does anything here tell them what to do next? | A blank dashboard, a box with no instructions, silence after payment |
| **A** Ability | Could a distracted first-timer finish this in two minutes with what they have at hand? | Long forms, documents to hunt for, choices among many options, waits |
| **M** Motivation | Does this step give a reason to doubt, or no reason to bother? | Sensitive questions with no explanation, work with no visible payoff |

### 3. Fix in this order

Check prompts first because it takes a minute: if nothing asks for the action, add the ask. Then put most of your effort into ability, which is usually the cheapest thing to change and stays changed. Three standard fixes cover most ability problems:

- **Shrink the first action.** Ask for the smallest version that still produces a real result, and move everything else until after it.
- **Do the setup for them.** Import, pre-fill, configure or assemble it yourself.
- **Supply defaults.** Preselect the choice most customers end up with and let them change it later.

Touch motivation last, and usually with one honest sentence that explains why a step is worth it.

### 4. Measure step-to-step drop-off

For each step, count how many of 100 new customers complete it. The largest fall between two neighboring steps before the activation point is the one to fix first. After the fix, read the same two numbers for the next group of new customers.

## How to Apply It

1. **Write your activation point at the top of the log** so you know where the walk ends.
2. **Walk the path cold** and fill in the rows: number, what is asked, type, time taken.
3. **Watch two new customers** and add what you missed.
4. **Tag each obstacle** P, A or M using the three questions.
5. **Pull completion counts** for each step from whatever you have: analytics, order records or a manual count of the last 50 customers.
6. **Find the biggest drop** and apply a prompt fix or one of the three ability fixes to it.
7. **Re-measure** that step with the next cohort before touching anything else.

## Worked Example

*Hypothetical business; numbers are illustrative.* Ledgerleaf is invoicing software for freelancers, $19 a month after a 14-day trial. Its activation point is "sends 1 real invoice to a client within 7 days". The founder walks the path and pulls counts for the last 100 signups.

| # | What is asked | Type | Time | Tag | Completed |
| --- | --- | --- | --- | --- | --- |
| 1 | Create account | Step | 1 min | - | 100 |
| 2 | Verify email | Wait | 3 min | A | 88 |
| 3 | Business profile, 11 fields including tax number | Step | 9 min | A, M | 62 |
| 4 | Choose from 14 invoice templates | Decision | 4 min | A | 55 |
| 5 | Connect a payment processor and wait for approval | Wait | 1-2 days | A | 24 |
| 6 | Land on an empty reports dashboard | - | - | P | 24 |
| 7 | Add a client and send the invoice | Step | 5 min | - | 19 |

The biggest fall is step 4 to step 5: 55 down to 24. A freelancer who wanted to bill a client today is told to wait two days.

The fixes, in order:

- **Prompt:** the first screen after signup becomes a single button to create the first invoice, replacing the empty dashboard.
- **Shrink the first action:** payment connection moves to after the first invoice is sent. The first invoice goes out with bank transfer details, and card payments are offered once it has been sent.
- **Defaults:** the most-used template is preselected. The profile drops to three fields; the rest are requested when an invoice needs them.
- **Motivation:** one line beside the tax number field explains that it appears on invoices where local rules require it.

For the next 100 signups the founder watches two numbers: how many reach the invoice editor and how many send within 7 days. If sending rises but connecting payments later falls, that deferred step becomes the next row to work on.

## Common Mistakes

- **Logging from memory.** You will skip the waits and decisions. Do the walk with a timer.
- **Answering drop-off with more persuasion.** Extra reminder emails do not shorten an 11-field form. Fix ability before adding messages.
- **Removing steps the customer needs.** A step that produces the result stays. Cut or defer the ones that serve your records.
- **Fixing the most irritating step, not the leakiest.** Let the drop-off counts choose.
- **Changing five things at once.** You will not know which change worked. Fix the biggest drop, measure, then move on.

## Action Step

Set a 15-minute timer, open a private browser window and start your own signup or purchase as a stranger. In a three-column note write each step, wait and decision, the minutes it took, and a P, A or M tag. Circle the single row a first-timer is least likely to get past.

## Quiz

### Q1. New customers must upload three documents before they can use your service, and half never do. Which fix fits the model best?
- [ ] Send a stronger email about the benefits of getting started
- [x] Let them begin with one document and collect the other two after their first result
- [ ] Add a countdown showing when their account will be closed
- [ ] Offer a discount on the second month

**Why:** This is an ability problem. Shrinking the first action makes the behavior possible at the motivation customers already have, without pressure or a price cut.

### Q2. Your log shows 80 of 100 customers finish setup, but only 30 take the key action. Between the two there is a home screen with menus and no instruction. How should you tag it?
- [ ] Motivation, because customers clearly lost interest
- [ ] Ability, because the key action must be too difficult
- [ ] It should not be tagged, since no step is being asked for
- [x] Prompt, because nothing tells the customer what to do next

**Why:** Customers who completed setup had the motivation and the means. What is missing at that moment is the ask, which is the fastest of the three to add.

### Q3. Drop-off is 12 points at step 2, 31 points at step 5 and 5 points at step 7. Your team finds step 2 the most embarrassing. Where do you start?
- [x] Step 5, because it loses the most customers before activation
- [ ] Step 2, because it comes earliest in the path
- [ ] Step 7, because it is the easiest to change
- [ ] All three in the same release to save time

**Why:** The largest step-to-step fall is where the most activation is lost. Fixing one step at a time also lets you see whether the change worked.
