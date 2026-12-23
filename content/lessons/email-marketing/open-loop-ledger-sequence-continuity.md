---
id: "email-marketing/open-loop-ledger-sequence-continuity"
title: "Open Loops Without the Letdown: Keep an Open-Loop Ledger for Every Sequence"
track: "email-marketing"
module: 2
order: 3
level: "intermediate"
summary: "Track every open loop in a sequence on a ledger, make each email useful alone, and measure continuity with the repeat-click rate between consecutive emails."
objectives:
  - "Write open loops that link one email to the next and pay off in full"
  - "Build a ledger that records where each loop opens, where it closes and what each email delivers alone"
  - "Calculate repeat-click rate between consecutive emails and act on a weak link"
builds_on:
  - "Andre Chaperon — AutoResponder Madness: story-driven autoresponders that open a question in one email and resolve it in a later one"
tags: ["open-loops", "email-sequences", "nurture", "continuity", "repeat-click-rate"]
updated: "2026-12"
---

## The Core Idea

An open loop is a question you raise now and answer later. It gives a reader a reason to look for your next email. It is also a promise, and a sequence with forgotten or disappointing payoffs teaches readers that your promises are cheap. Write the promises down, close every one, and check that readers are in fact carrying over from one email to the next.

## The Baseline

Andre Chaperon's *AutoResponder Madness* treats an autoresponder as a serial, not a pile of separate messages. An email raises a question, such as what happened next or what the surprising cause was, and a later email resolves it. Loops can overlap, so one closes while another opens, the way an episode of a television drama settles one storyline and starts the next.

The insight is that attention carries forward. A reader who wants an answer does not need to be persuaded again from zero, so emails become things people look for. Done well, this is one of the most effective ways to turn five messages into one experience.

## The Upgrade

In practice the technique fails in three ways. Writers open loops and forget them. Payoffs are far smaller than the build-up. And each email leans so heavily on the previous one that it means nothing to a reader who skipped a day, which many do. A ledger fixes all three.

### The open-loop ledger

One row per loop, kept beside the sequence:

| Loop | Question the reader is left with | Opens in | Closes in | Payoff, in one sentence |
| --- | --- | --- | --- | --- |
| A | ... | Email 1 | Email 2 | ... |

And one row per email:

| Email | Useful on its own because... | Loops opened | Loops closed |
| --- | --- | --- | --- |

### Four rules the ledger enforces

1. **No payoff, no loop.** Write the payoff sentence before you write the tease. If the payoff would not satisfy you as a reader, delete the loop.
2. **Close within two emails.** A longer gap and most readers have forgotten the question. If a loop must run longer, restate it each time.
3. **Every email stands alone.** Fill in the "useful on its own" column for each email. A reader who opens only that one should still get a complete idea. When closing a loop, restate the question in one sentence first so skippers can follow.
4. **Free questions get free answers.** A loop opened in a free email must close in a free email. Saying that the full method is taught in your product is honest. Hinting at an answer and then revealing it is behind a payment is bait.

Limit yourself to two loops open at any time. More than that reads as teasing.

### The metric: repeat-click rate

For each pair of consecutive emails:

```text
repeat-click rate (N to N+1) =
  people who clicked in email N AND clicked in email N+1
  ÷ people who clicked in email N
```

Clicks are used because recorded opens are unreliable. The rate tells you what share of your most engaged readers carried over. Compare the links with each other, not with an outside benchmark: the weakest link in your own sequence is where continuity breaks. Look at the ledger for that pair. Usually the loop was vague, the payoff was thin, or the next email offered nothing worth clicking.

## How to Apply It

1. **List the emails** in the sequence, with one line on what each teaches.
2. **Fill in the stand-alone column** for every email before adding any loops.
3. **Find natural loops.** Look for places where one email's content raises a genuine question the next one answers. Do not manufacture mystery.
4. **Write payoff first, tease second,** and enter both in the ledger with open and close positions.
5. **Check the rules:** every loop closed, none longer than two emails, no more than two open at once.
6. **Give every email one link worth clicking,** or the metric has nothing to count.
7. **After a few hundred subscribers have passed through,** export the list of clickers for each email, count the overlap between each consecutive pair, and rework the weakest link.

## Worked Example

*Hypothetical business; numbers are illustrative.* Plumbline Kitchens designs and fits kitchens in one city and sends a five-email sequence to people who download its budget planner.

The original emails were separate tips. The marketer rebuilds them with a ledger:

| Loop | Question | Opens | Closes | Payoff |
| --- | --- | --- | --- | --- |
| A | Which line of a kitchen budget do our clients most often underestimate? | 1 | 2 | Moving pipes and sockets, with a way to check your own plan for it |
| B | How did one family keep cooking at home through a five-week refit? | 2 | 3 | A temporary kitchen in the spare room, listed item by item |
| C | What does a layout look like when it starts from how you cook, not from a showroom? | 3 | 5 | A sample layout drawn from one household's week of meals, with the worksheet |

Loop C spans two emails, so email 4 restates it in a line. Email 2 stands alone as a guide to checking a plan for plumbing and electrical moves, even for someone who never saw email 1.

After 600 subscribers have been through, the repeat-click rates are 44 percent for email 1 to 2, 41 percent for 2 to 3, 19 percent for 3 to 4, and 38 percent for 4 to 5. The ledger shows why the third link is weak: email 4 closes nothing and its only link goes to the page for booking a design visit. The marketer moves loop C's payoff to email 4 and puts the booking link in email 5.

## Common Mistakes

- **Teasing harder than you pay off.** Match the size of the promise to the size of the answer. A modest, accurate tease builds more trust than a grand one.
- **Opening a loop in the subject line of a different email.** Keep the loop and its payoff findable; name the question again when you answer it.
- **Chains that punish skippers.** If an email begins by assuming yesterday's was read, add one sentence of recap.
- **Loops with no content behind them.** A cliffhanger is not a substitute for something worth knowing. Start from the useful material.
- **Reading a low rate as a copy problem only.** Check first that both emails contain a real link to click.

## Action Step

Take one existing sequence and build its ledger in a spreadsheet: one row per email with the stand-alone column filled in, and one row per loop with where it opens and closes. Mark every loop that never closes and every email with an empty stand-alone cell. Fix one of each.

## Quiz

### Q1. Your ledger shows a loop opened in email 2 and closed in email 6. What is the best fix?
- [ ] Leave it, since a longer wait builds more curiosity before the payoff lands
- [ ] Open three more loops in between to hold attention
- [ ] Remove email 6 from the sequence
- [x] Move the payoff earlier, or restate the question in the emails between

**Why:** After a gap of more than two emails most readers have forgotten the question, so the payoff lands on nobody unless it is brought closer or kept alive.

### Q2. Repeat-click rate is healthy for every pair except email 3 to email 4. Where should you look first?
- [ ] The subject line of email 1, since that is where every reader starts
- [x] The loop that email 3 opens and what email 4 delivers and links to
- [ ] The total number of subscribers who have entered the sequence so far
- [ ] The welcome email's delivery link, in case early clicks are miscounted

**Why:** The metric isolates one hand-off, so the cause sits in that pair: a vague loop, a thin payoff, or no link worth clicking in the second email.

### Q3. A free email ends by promising to reveal the one setting that fixes a common problem. The next email says the setting is covered in the paid course. How does the lesson judge this?
- [ ] Fine, because the open question creates urgency to buy the course
- [ ] Fine, as long as the paid course really does cover that setting in full
- [x] It is bait: a loop opened in a free email must close in a free one
- [ ] It is only a problem if the course costs more than readers expect

**Why:** The reader was promised an answer and received a paywall, which is bait; the honest version either gives the answer or says up front that the method is taught in the product.
