---
id: "ethics-compliance/zero-party-data-value-exchange"
title: "Ask, Don't Spy: Design a Zero-Party Data Exchange Customers Welcome"
track: "ethics-compliance"
module: 5
order: 4
level: "intermediate"
summary: "Design a quiz or preference centre where every question pays the customer back at once, and measure whether the exchange is working."
objectives:
  - "Apply the same-session payback rule to every question you ask customers"
  - "Build a short quiz and preference centre using the question template and the use-it filter"
  - "Measure the exchange with answer rate and a holdout-based click lift"
builds_on:
  - "Forrester Research — zero-party data: information a customer intentionally and proactively shares with a brand"
tags: ["zero-party-data", "preference-centre", "personalization", "privacy", "email-marketing"]
updated: "2026-12"
---

## The Core Idea

You can learn what a customer wants in two ways: watch them and guess, or ask them and listen. Asking is more accurate, less unsettling and less dependent on tracking that browsers and regulations keep restricting. But customers only answer when they can see what the answer gets them, so the design problem is the trade, not the questionnaire.

## The Baseline

Forrester Research introduced the term **zero-party data** for information a customer intentionally and proactively shares with a brand, such as their preferences and what they intend to buy. It sits apart from first-party data, which is what you observe from behaviour on your own channels (purchases, clicks, pages viewed), and from third-party data, which is bought or gathered from elsewhere.

The appeal is straightforward. Inferred data is a guess: someone who bought a gift for a friend looks, to a tracking system, like a person with the friend's tastes. Stated data comes from the only person who knows. And because the customer chose to give it, using it rarely surprises them.

## The Upgrade

The rest of this lesson is my own extension of the concept: a design rule, two templates, a filter and a measurement.

### The same-session payback rule

**Every question you ask must produce a benefit the customer can see in the same session or in the very next message they receive.** Not "to improve our service". Something on the screen: a better recommendation, the right size, fewer emails, a skipped step.

Write each question with this template before it goes anywhere near a form:

```text
We ask:     [question, with 3-5 answer options]
So you get: [specific benefit]
Visible at: [results screen / next email / next order]
```

### The use-it filter

A question is cut if any of these is true:

1. The "So you get" line is blank or vague.
2. No system or person will act on the answer within one message.
3. You already hold the answer from an order or an earlier reply.
4. The answer would reveal something sensitive (health, finances, family plans) that the benefit does not require.

### Two templates

**Quiz:** an opening line stating what they get at the end, then the questions that survive the filter, then a results screen that repeats their answers back ("Because you said X, we picked Y"). Offer email capture after the result is shown, as a way to save it, not as the price of seeing it.

**Preference centre:** topics they can switch on and off, a frequency choice with a real lower setting, their quiz answers shown and editable, and a full unsubscribe that is as visible as everything else. The payback here is control, visible in the very next send.

### Measure the trade honestly

- **Answer rate** = people who completed ÷ people shown the prompt. A low rate means the benefit is not clear enough or the ask is too long.
- **Click lift** = the difference in click rate that using the answers produces.

The obvious comparison, answerers versus non-answerers, flatters you. People who answer quizzes were already your most engaged readers. So use a **holdout**: pick a random slice of answerers, send them the generic message, and compare them with answerers who got the personalised one. The gap between those two groups is what the data earned.

If the answer rate is healthy and the lift is near zero, you are collecting answers you do not really use. Fix the personalisation or stop asking.

One reminder: zero-party data is still personal data. Privacy rules apply to it, it should be used only for the benefit you named, and those rules vary by country. This is educational, not legal advice.

## How to Apply It

1. **List what you currently infer** about customers from behaviour, and mark the guesses that are often wrong.
2. **Draft a question for each wrong guess** using the three-line template.
3. **Run the use-it filter** and cut down to five questions at most.
4. **Build the payback first.** Make the results screen and the personalised message work before publishing the quiz.
5. **Publish the quiz and the preference centre**, with answers editable in the centre.
6. **Set a random holdout** of answerers who receive the generic version of the next send.
7. **Read answer rate and lift after several sends**, then cut any question whose answers changed nothing.

## Worked Example

*Hypothetical business; numbers are illustrative.* Brackenridge Coffee is a small roaster selling beans by subscription. It has been recommending beans based on browsing history, and customers who looked once at a decaf gift keep getting decaf emails.

It drafts six questions. Two fail the filter: "What is your household size?" has no benefit line, and "Which roast did you last buy?" is already in the order history. Four survive:

| We ask | So you get | Visible at |
| --- | --- | --- |
| How do you brew? (espresso, filter, cafetière, pods) | The right grind | Results screen |
| What flavours do you like? (chocolate and nut, fruit, floral) | Three matched beans | Results screen |
| Caffeinated, decaf or both? | No emails about the kind you skip | Next email |
| How many cups a day? | A bag size and delivery gap that will not run out or pile up | Results screen |

The results screen reads back the answers and shows three beans. The preference centre lets subscribers change any answer and choose weekly, monthly or new-roast-only emails.

**Measurement.** The quiz prompt goes to 5,000 subscribers and 1,400 complete it: an answer rate of 28%. For the next email, 200 randomly chosen answerers get the generic version and 1,200 get the one built from their answers.

- Generic to answerers: 8 clicks of 200 = 4.0%
- Personalised to answerers: 78 clicks of 1,200 = 6.5%
- Non-answerers, generic: 2.1%

The honest lift is 2.5 percentage points (6.5% against 4.0%). Comparing 6.5% with the non-answerers' 2.1% would have claimed 4.4 points, most of which is simply that engaged people answer quizzes. A 200-person holdout is small and one send is noisy, so Brackenridge repeats the comparison across the next four sends before drawing conclusions.

## Common Mistakes

- **Gating the result behind an email address.** The customer has paid with answers already. Show the result, then offer to save it.
- **Collecting answers and then sending everyone the same email.** This breaks the trade and teaches people not to answer next time.
- **Treating answers as permanent.** Tastes and circumstances change. Keep answers editable and re-ask occasionally.
- **Using answers for a purpose you did not name.** Passing quiz answers to an ad platform turns asking back into spying.

## Action Step

Write down one thing you currently infer about customers that is often wrong. Turn it into a question with the three-line template, including the exact sentence the customer will see when the benefit appears. If you cannot write the "So you get" line, pick a different inference and try again.

## Quiz

### Q1. A skincare shop wants to add "What is your annual income?" to its routine-finder quiz so it can decide who sees premium products. What does the use-it filter say?
- [ ] Keep it, because it changes which products are shown
- [ ] Keep it, but make it optional
- [x] Cut it: it is sensitive, and the benefit to the customer does not require it
- [ ] Move it to the first question so fewer people abandon later

**Why:** The answer serves the seller's targeting, not a benefit the customer can see, and it reveals financial information the recommendation does not need. Asking about budget per product would do the job.

### Q2. Your quiz has a 31% answer rate. Answerers click the personalised email at 7%, and a random holdout of answerers clicks the generic one at 6.8%. What is the right reading?
- [ ] The quiz is a success, because answerers click far more than the list average
- [x] The answers are barely changing what people click, so improve how they are used or ask fewer questions
- [ ] The answer rate is too low to conclude anything
- [ ] The holdout should be abolished because it costs clicks

**Why:** The holdout isolates the effect of using the data, and a 0.2-point gap says the personalisation is adding almost nothing. People are willing to answer; the payback is the weak side.

### Q3. Which quiz design best follows the same-session payback rule?
- [ ] Five questions, then a message saying the answers will help improve future products
- [ ] Three questions, then a form asking for an email address to unlock the results
- [ ] Eight questions covering everything the team might want to know later
- [x] Four questions, then a results screen showing picks with the reason for each drawn from the answers

**Why:** The benefit appears immediately and is visibly tied to what the person said. The other designs delay the payback, hold it hostage, or collect more than they use.
