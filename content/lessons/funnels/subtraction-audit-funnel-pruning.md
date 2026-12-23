---
id: "funnels/subtraction-audit-funnel-pruning"
title: "The Subtraction Audit: Remove Funnel Steps That No Longer Earn Their Place"
track: "funnels"
module: 8
order: 5
level: "advanced"
summary: "Walk your own funnel on a phone, test every step against three keep questions, and remove the ones that fail while watching the rate of the step after them."
objectives:
  - "Run a quarterly phone walkthrough that records every step a customer must pass through"
  - "Apply the three-question keep test to decide whether each step stays, merges or goes"
  - "Remove a step in a controlled way using a guard metric on the step that follows it"
builds_on:
  - "Leidy Klotz — Subtract: people improving something tend to add and overlook taking away"
tags: ["funnel-audit", "subtraction", "friction", "funnel-pruning", "simplification"]
updated: "2026-12"
---

## The Core Idea

Funnels only ever grow. Each problem gets answered with a new page, email, pop-up or question, and nothing is taken out. After a couple of years the path from first click to purchase includes steps whose original reason nobody remembers. A scheduled audit that asks what to remove will often do more for a mature funnel than another addition.

## The Baseline

In *Subtract*, Leidy Klotz, an engineering professor at the University of Virginia, describes research he carried out with colleagues on how people go about improving things. Asked to make a design, an essay or a schedule better, participants mostly reached for additions. Removing something was frequently the simpler and better answer, yet it tended not to occur to them unless they were prompted to consider it.

Klotz's argument is that this is an oversight more than a preference. People are capable of subtracting and often like the result. They simply do not think of it. His remedy is to make subtraction a deliberate, visible option.

## The Upgrade

A funnel is an ideal habitat for this bias. Conversion dipped, so someone added a pop-up. Sales wanted better leads, so a form gained three fields. A launch needed a bonus page, and it is still there. Nobody is assigned to take things out, and removal feels risky because any step might be quietly doing something.

The upgrade turns the principle into a routine with three parts: a walkthrough, a keep test and a controlled removal.

### The walkthrough

Once a quarter, go through your funnel as a stranger would: on a phone, on mobile data, starting from a real ad or post, using an email address that has never been on your list. Write down every screen, every field, every message received and how long each step took.

### The keep test

Ask three questions of every step on the list.

| Question | A yes looks like |
| --- | --- |
| Does it change a belief the sale depends on? | You can name the belief, and buyers mention it |
| Does it collect information that is used? | Someone or some system acts on the answer |
| Does it route the person somewhere different? | Different people see different next steps because of it |

Then score:

```text
Passes at least one question  -> KEEP (or shorten)
Passes one, and so does its neighbour for the same reason -> MERGE the two
Fails all three               -> REMOVE, using the protocol below
```

A step that passes only in theory still fails: a survey whose answers nobody reads collects information, but not information that is used.

### Controlled removal

Subtraction has a risk of its own. A step can do a job you did not notice. So remove carefully.

1. **Write down the step's presumed job** and ask whoever built it, if you can.
2. **Pick a guard metric:** the rate of the step immediately after the one you remove. Add a downstream check where one applies, such as refund rate or support messages.
3. **Record the guard metric** for a recent, ordinary period.
4. **Remove one step at a time.** If you have enough traffic, split it; otherwise compare before and after over periods of similar length and traffic mix.
5. **Decide in advance** what drop in the guard metric would mean the step goes back.
6. **Keep the removed asset** archived so restoring it takes minutes.

If the next step's rate holds or improves, the removal stands and the funnel is one step shorter. If it falls beyond your threshold, restore the step. You have now learned what it does.

## How to Apply It

1. **Book the walkthrough** as a recurring quarterly task with a named owner.
2. **Do the walkthrough on a phone** and list every step in order, including emails and text messages.
3. **Run the keep test** and mark each step keep, merge or remove.
4. **Rank the removals** by how many people pass through the step. Start with the busiest.
5. **Apply the removal protocol** to one step.
6. **Log the result** with the date, the step, the guard metric before and after, and the decision.

## Worked Example

*Hypothetical business; numbers are illustrative.* Stillpoint Pilates is a reformer studio whose funnel sells an intro pack of three classes for $49. The manager does the walkthrough on her phone from an ad and counts nine steps before a first class is booked:

1. Landing page
2. "What is your goal?" quiz, four questions
3. Email opt-in to see the quiz result
4. Result page
5. A pop-up offering a studio tour video
6. Intro pack sales page
7. Checkout
8. Account creation with a health questionnaire
9. Class booking

The whole path takes eleven minutes. The keep test:

- **Quiz and result page:** every quiz outcome leads to the same sales page, and nobody looks at the answers. Fails all three. Remove.
- **Opt-in:** collects an email used for follow-up. Keep, but it no longer needs the quiz in front of it.
- **Tour video pop-up:** new members often say they worried the studio would be intimidating. It changes a belief, but as a pop-up it interrupts. Merge the video into the sales page.
- **Health questionnaire:** instructors use it before the first class. Keep.

She removes the quiz and its result page first, as one change, since the result page exists only for the quiz. The guard metric is the share of landing page visitors who reach the sales page, which stood at 31 percent over the previous four weeks; she will restore the quiz if it falls below 28. Over the next four weeks it rises to 44 percent, and the purchase rate on the sales page stays level, so the additional visitors are not weaker prospects. The quiz is archived and the tour video is moved the following month, as a separate change.

## Common Mistakes

- **Auditing on a desktop from memory.** Use a phone and a fresh email address, or you will miss what customers actually meet.
- **Removing several steps at once.** You will not know which change moved the number. One at a time.
- **Judging a removal by the step's own metric.** A deleted step has no rate. Watch the step after it.
- **Cutting steps that look slow but pass the test.** Friction that qualifies or routes people is doing a job. The lesson *Set Opt-In Friction on Purpose: How Much to Ask and When* covers that choice.

## Action Step

Take out your phone and go through your own funnel from a real ad or post to the point of purchase, using an unused email address. List every step as you go. Next to each, write B, I, R or a dash for belief, information, routing or none. Circle the busiest step marked with a dash.

## Quiz

### Q1. Your opt-in form asks for company size, but every lead receives the same emails and sales never looks at the field. What does the keep test say?
- [ ] Keep it, because it collects information
- [ ] Keep it, because company size will be useful once sales starts segmenting leads
- [x] Remove it, because the information is not used and it routes nobody
- [ ] Move it to the sales page

**Why:** The test asks whether collected information is used. A field nobody acts on fails all three questions and is a candidate for controlled removal.

### Q2. You remove a pre-checkout video page. Which number tells you whether the removal was safe?
- [ ] The share of visitors who used to play the video, compared with total visits to that page
- [x] The rate of the step that follows it, plus a downstream check such as refunds
- [ ] Total site traffic for the month
- [ ] The opt-in rate at the top of the funnel

**Why:** A removed step has no metric of its own. Its job, if it had one, shows up in what happens at the next step and in later signs such as refunds.

### Q3. Two weeks after you remove a step, the next step's rate drops past the threshold you set in advance. What is the right move?
- [ ] Leave it out and add a new pop-up to compensate
- [ ] Remove a second step to see whether the rate recovers
- [ ] Wait another quarter before deciding
- [x] Restore the archived step and record the job it turned out to be doing

**Why:** The threshold was set so the decision would not be argued afterwards. Restoring the step costs minutes, and you now know what belief or routing it provides.
