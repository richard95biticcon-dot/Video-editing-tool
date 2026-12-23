---
id: "ethics-compliance/nudge-or-sludge-line-test"
title: "Nudge or Manipulation? A Three-Question Line Test for Persuasive Design"
track: "ethics-compliance"
module: 4
order: 5
level: "intermediate"
summary: "Judge any default, pre-selection, pop-up or friction point with three yes-or-no questions, and redesign it when two answers come back no."
objectives:
  - "Explain the conditions that separate a fair nudge from sludge and manipulation"
  - "Apply the three-question line test to a single design choice and reach a clear verdict"
  - "Redesign a failing default, pop-up or add-on so that it passes"
builds_on:
  - "Richard Thaler — co-author of Nudge: three conditions for nudging for good, and the term sludge for the opposite"
  - "Nir Eyal — Hooked: the Manipulation Matrix"
tags: ["nudges", "choice-architecture", "defaults", "persuasive-design", "manipulation"]
updated: "2026-12"
---

## The Core Idea

Every screen steers. Something has to be listed first, something has to be the default, and some button has to be the bright one. The useful question is whether a particular piece of steering is one the buyer would accept if they saw it clearly. Three yes-or-no questions settle most cases in a few minutes.

## The Baseline

Richard Thaler, who wrote *Nudge* with Cass Sunstein, describes a nudge as a feature of how choices are presented that shifts behaviour without removing options or significantly changing the incentives attached to them. He has set out three conditions for nudging for good: the nudge should be **transparent and not misleading**, it should be **easy to opt out of**, and there should be good reason to think it is **in the interest of the person being nudged**. He uses the word **sludge** for the reverse: friction and design that make it harder for people to do what is good for them, or easier to do what is not.

Nir Eyal's *Hooked* includes the **Manipulation Matrix**, which puts two questions to anyone building a habit-forming product: would I use this myself, and does it materially improve the user's life? The answers sort makers into four types, from the **facilitator**, who says yes to both, to the **dealer**, who says no to both.

Both are sound. Each has a gap when you are looking at one screen on a Tuesday afternoon. Thaler's conditions are written as principles, without a pass mark. Eyal's matrix judges a whole product and its maker, and a facilitator's product can still contain a manipulative checkout.

## The Upgrade

The line test below is my own combination of the two. It takes Thaler's three conditions and Eyal's habit of asking the maker a blunt question, and applies them to one design choice at a time.

### The three questions

| # | Question | What a yes looks like |
| --- | --- | --- |
| 1 | **Would it still work if we explained it on the screen?** | You could add a sentence saying what the design does and why, and people would still mostly go along with it |
| 2 | **Can the buyer undo it in one step?** | One tap or click, on the same screen, with no penalty and no hunt |
| 3 | **Would the buyer thank us a month later?** | Looking at their statement and their usage, they would say the steer helped them |

### Scoring

```text
3 x yes        -> Keep it.
1 x no         -> Keep the idea; fix the failing part before the next release.
2 or 3 x no    -> Redesign. Do not ship or keep this version.
```

Answer each question for the **median buyer in that flow**, not for your best customer, and write the answers down with a name beside them.

### Redesign moves

- **Fails 1:** put the explanation on the screen. If the effect collapses, the design was relying on inattention; remove it.
- **Fails 2:** put the opposite choice next to the default, at equal size, on the same screen.
- **Fails 3:** change what is being steered toward, usually to the option that fits most people in that flow.

## How to Apply It

1. **List the steering elements** in one flow: defaults, pre-selections, highlighted options, pop-ups, and any step that is deliberately slow or hard.
2. **Write one line for each** stating what it steers the buyer toward and who gains.
3. **Answer the three questions** for the median buyer, yes or no, with a one-line reason.
4. **Apply the scoring rule.** Do not average across elements; each stands alone.
5. **Redesign the failures** using the move that matches the failed question, then re-test the new version.
6. **Check question 3 with data after 30 days:** downgrades, refunds, unused add-ons and complaints tied to that element.

## Worked Example

*Hypothetical business; numbers are illustrative.* Quillpay is an invoicing app for freelancers with three plans: Solo at $9 a month, Pro at $19 and Studio at $39. The team tests three elements.

**Case 1: the default plan.** The pricing page pre-selects Pro with a "Recommended" badge. Account data shows about 70% of new users send fewer than five invoices a month, which Solo covers.

- Q1: No. An honest label would read "recommended because it earns us more", and that would not persuade.
- Q2: Yes. The other plans are one tap away on the same screen.
- Q3: No. Most buyers would be paying $10 a month for features they do not use.

Two noes: redesign. The page now asks one question, "How many invoices do you send a month?", and pre-selects the plan that fits the answer, with the reason shown. Re-tested, it scores three yeses.

**Case 2: the exit pop-up.** When a visitor moves to leave the pricing page, a pop-up offers a free invoice template for an email address. The close control is a faint grey cross.

- Q1: Yes. "Before you go, here is a free template" is already the explanation.
- Q2: No. On a phone the cross is hard to find and hit.
- Q3: Yes. The template is useful and the emails can be stopped.

One no: keep the pop-up and fix the exit with a plainly labelled "No thanks" button at full size.

**Case 3: the opt-out add-on.** Checkout has "Late-payment reminders, $4 a month" already ticked. Usage data shows about a quarter of the customers paying for it have ever switched it on.

- Q1: No. Adding "we have ticked this for you" would send most buyers to untick it.
- Q2: Yes. One tap unticks it.
- Q3: No. Three in four would find a charge for something they never used.

Two noes: redesign. The box is unticked, and the add-on is offered inside the app the first time an invoice goes overdue, when its value is obvious.

## Common Mistakes

- **Answering for your ideal customer.** Power users would thank you for the top tier. Answer for the median buyer in that flow.
- **Treating "they can untick it" as a full defence.** That is only question 2. A reversible design can still fail the other two.
- **Putting the explanation in the terms.** Question 1 is about the screen where the choice is made. Text nobody reads does not count.
- **Passing question 3 on hope.** Use downgrade, refund and usage data. If you have none, count the answer as a no until you do.

## Action Step

Choose the one default or pre-selected option in your checkout that earns you the most money. Write the sentence that would honestly explain it on the screen, answer the three questions for your median buyer, and write the verdict: keep, fix or redesign.

## Quiz

### Q1. A gym's sign-up form pre-selects a 12-month contract; the monthly rolling option is behind a "See other options" link. Most members stop attending within three months. How does the line test score it?
- [ ] Three yeses: keep it, because the longer contract is cheaper per month and the other option is one tap away
- [ ] One no: fix the link colour
- [x] At least two noes: redesign, because it hides the alternative and most buyers would regret it
- [ ] It cannot be scored without an A/B test

**Why:** An honest on-screen explanation would undo the effect, and typical members would not be grateful a month later, so questions 1 and 3 fail whatever one concludes about the extra tap.

### Q2. A retirement-savings app defaults new users into a small automatic monthly deposit, says so in a clear sentence on the set-up screen, and offers a "Change or turn off" button beside it. What is the verdict?
- [x] Keep it: it is explained, reversible in one step, and likely to be welcomed later
- [ ] Redesign it: all defaults are manipulation
- [ ] Fix it: defaults must always be set to zero
- [ ] Redesign it: the user did not choose the amount, so the deposit cannot be in their interest

**Why:** The default passes all three questions. Steering is not the problem; hidden, sticky or self-serving steering is.

### Q3. A team argues that a pre-ticked gift-wrap charge is fine because it takes one tap to remove. What is the flaw in that argument?
- [ ] One tap is too many; it should take none
- [ ] Gift wrap can never be sold as an add-on
- [ ] The argument is sound and the box can stay ticked
- [x] Easy reversal answers only one question; the design still has to survive being explained and still has to serve the typical buyer

**Why:** Passing question 2 leaves questions 1 and 3 open. If saying "we ticked this for you" would make most buyers remove it, and most would not want it, the design has two noes.
