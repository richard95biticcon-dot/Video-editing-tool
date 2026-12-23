---
id: "ecommerce/product-page-first-screen-five-questions"
title: "The Product Page First Screen: Answer Five Buyer Questions Before the Scroll"
track: "ecommerce"
module: 2
order: 1
level: "beginner"
summary: "Audit the top of a product page against five buyer questions, run a five-second phone test with a stranger, and rebuild the first screen so nobody has to hunt before deciding."
objectives:
  - "Check a product page first screen against the five questions a first-time visitor needs answered"
  - "Run and score a five-second phone test with someone who has never seen the store"
  - "Judge a first-screen rebuild by add-to-cart rate with conversion and returns as guard metrics"
builds_on:
  - "Steve Krug — Don't Make Me Think: people scan rather than read, so pages must be self-evident"
tags: ["product-page", "mobile-ux", "add-to-cart-rate", "usability-testing", "ecommerce"]
updated: "2026-12"
---

## The Core Idea

Most visitors to a product page arrive on a phone, from an ad or a search result, knowing nothing about your store. The part of the page they see before scrolling has to answer five questions. Every question it leaves open is a reason to leave, and most people who leave do not tell you why.

## The Baseline

In *Don't Make Me Think*, Steve Krug argues that people do not read web pages. They scan, grab the first thing that looks roughly right, and move on. They do not study how a page is organized, and they will not work to find out. His conclusion is that a page should be self-evident: someone glancing at it should understand what it is and what to do without stopping to puzzle anything out.

Krug also champions cheap usability testing. Watching a handful of ordinary people try to use a page teaches you more than any amount of internal debate, because you can never again see your own page as a stranger does.

## The Upgrade

Self-evident is a standard, not a specification. Krug wrote about websites in general, so he does not say what a product page must make evident, and a store owner told to "make it clearer" has nothing to check against. Here is the specification, and a test to go with it.

### The five questions

The **first screen** is what shows on a small phone before any scrolling. It must answer:

| # | The buyer is asking | What answers it |
| --- | --- | --- |
| 1 | What is it? | A plain product name with the category in it, and an image that shows the whole product |
| 2 | Is it for someone like me? | One fit line: who, what size, what situation |
| 3 | What does it cost delivered? | Price with the shipping cost or the free-shipping condition beside it |
| 4 | When does it arrive? | A delivery estimate as dates or days, not "fast shipping" |
| 5 | What if it is wrong? | One line on returns or the guarantee, next to the buy button |

Questions 3 to 5 are the ones stores bury in a footer or a policy page. They are also the ones a buyer cannot guess.

### The five-second phone test

Find someone who has never seen the store. Open the product page on a phone, hand it over, and take it back after five seconds without letting them scroll. Then ask the five questions and score each answer:

```text
2 = answered correctly and without hesitation
1 = partly right, or guessed
0 = wrong, or "I don't know"

Total out of 10 per tester. Run it with three testers.
Any question scoring 0 with two of three testers is the first thing you fix.
```

Five seconds is deliberately harsh. A real visitor may give you longer, but the test shows what a scanning eye catches first, which is exactly what Krug says you cannot judge for yourself.

### The proof metric

A test with three people tells you what to fix, not whether the fix worked. For that, track **add-to-cart rate**: sessions with an add to cart on that product, divided by sessions that viewed the product page. It responds to the product page more directly than overall conversion does, because checkout problems do not muddy it.

Keep two guard metrics. If add-to-cart rises but completed orders do not, the first screen may be hiding a cost that appears later. If returns rise, the fit line is over-promising.

## How to Apply It

1. **Pick one product page** with enough traffic to measure. Record its add-to-cart rate for the last four weeks, phone traffic only.
2. **Screenshot the first screen** on a small phone. Mark which of the five questions it answers without scrolling or tapping.
3. **Run the five-second test** with three people outside the business. Write down their words, especially wrong guesses.
4. **Rebuild in this order:** shorten or shrink whatever pushes the buy area down (announcement bars, oversized logos, tall images), rewrite the name to include the category, add the fit line, then put delivered cost, arrival estimate and the returns line directly around the buy button.
5. **Retest with three new people.** Anyone who has seen the old page is no longer a stranger.
6. **Compare add-to-cart rate** for the four weeks after with the four weeks before, and check that the mix of traffic sources did not change in between.

## Worked Example

*Hypothetical business; numbers are illustrative.* Pedalwise sells balance bikes for toddlers. Its best seller, the Scout 12, costs $129. On a phone the first screen shows a promotion bar, a tall lifestyle photo of a child in a park, the name "Scout 12" and half of the price.

Three testers score it. Two think it is a scooter or a bike with pedals. None can say what age it suits, what delivery costs or when it would arrive. Average score: 3 out of 10, with questions 2, 4 and 5 at zero across the board.

The rebuild:

- **Name:** "Scout 12 Balance Bike (no pedals)".
- **Image:** the whole bike on a plain background first; the park photo moves to second place.
- **Fit line:** "For ages 18 months to 4 years. Seat adjusts from 30 to 44 cm."
- **Buy area:** "$129, free delivery. Arrives in 3 to 5 working days. 60-day returns, even if ridden."
- The promotion bar shrinks to one line.

Three new testers average 9 out of 10. Over the following four weeks, phone add-to-cart rate moves from 4.1 percent to 5.3 percent on a similar traffic mix, completed orders rise with it, and the return rate holds steady. Nothing about the bike, the price or the terms changed. The terms were already generous; they were simply one tap away from where the decision gets made.

## Common Mistakes

- **Testing with your team or your regulars.** They already know the answers. Use people who have never seen the store.
- **Answering the questions on desktop only.** Check the smallest phone you can find, because that screen cuts off earliest.
- **Putting the answers in tabs or accordions.** A closed accordion counts as unanswered. Put the one-line version in the open and the detail behind it.
- **Writing a vague fit line.** "For everyone" answers nothing. Name an age, a size, a skill level or a situation, and accept that it will tell some visitors the product is not for them.
- **Stating delivery promises you cannot keep.** An arrival estimate is a commitment. Show the range you actually hit, and update it in busy periods.

## Action Step

Open your best-selling product on your phone and take a screenshot before scrolling. On the screenshot, write the numbers 1 to 5 next to wherever each question is answered. For every number you cannot place, write the one line that would answer it and note where on the first screen it should go.

## Quiz

### Q1. Your product page has a detailed shipping and returns tab lower down. In the five-second test, nobody can say what happens if the product is wrong. What do you conclude?
- [ ] The testers were not paying enough attention, so run it again with longer exposure
- [x] The question is unanswered on the first screen, so a one-line version belongs beside the buy button
- [ ] Returns information is only read after purchase, so no change is needed
- [ ] The tab should be renamed so it is easier to find

**Why:** The first screen has to answer the question for a scanning visitor. Detail in a tab is useful backup, but it does not count as an answer before the scroll.

### Q2. After a first-screen rebuild, add-to-cart rate rises clearly but completed orders stay flat. What is the most useful next check?
- [ ] Whether the product images are high enough resolution
- [ ] Whether the product name is too long
- [ ] Whether the testers were representative of your customers
- [x] Whether a cost or condition is appearing in the cart or checkout that the first screen did not disclose

**Why:** More people adding to cart but not buying suggests they meet a surprise later. That is why completed orders are a guard metric alongside add-to-cart rate.

### Q3. Who is the best tester for the five-second phone test?
- [x] A neighbour who has never visited your store
- [ ] Your most loyal customer
- [ ] The freelancer who designed the page
- [ ] A co-founder who has not looked at the page for a month

**Why:** The test measures what a stranger grasps at a glance. Anyone who already knows the product or the store fills the gaps from memory and hides the problem.
