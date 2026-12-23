---
id: "offline-direct-mail/split-tests-sized-by-responses"
title: "Split Tests That Tell the Truth: Size Cells by Responses, Confirm, Then Roll Out"
track: "offline-direct-mail"
module: 8
order: 1
level: "advanced"
summary: "Size each test cell by the responses it will produce, test the biggest levers first, and confirm a winner before you pay to roll it out."
objectives:
  - "Calculate the cell size a mail or print test needs from the number of responses you expect"
  - "Choose what to test first using a leverage order of list, offer, format and copy"
  - "Decide whether a winning cell is safe to scale using a noise check and a confirming test"
builds_on:
  - "John Caples — Tested Advertising Methods: split-run testing with keyed responses"
  - "Established direct mail practice: the control and the challenger"
tags: ["split-testing", "direct-mail", "sample-size", "control-and-challenger", "rollout"]
updated: "2026-12"
---

## The Core Idea

A test is read in responses, not in pieces mailed. Two cells of 2,000 pieces that bring back 14 and 21 orders have told you almost nothing, however large 2,000 sounds. Plan the test around the number of replies each cell will produce, and treat the first win as a claim that still has to be confirmed.

## The Baseline

In *Tested Advertising Methods*, John Caples made the split run the basis of advertising judgment. Two versions run under the same conditions: same publication, same day, same audience, divided at random. Each version carries its own key, such as a code or a department number in the reply address, so every response can be credited to the version that produced it. Only one thing differs between the two, so the difference in response can be credited to that one thing.

Direct mailers built a working habit on top of this. The best-performing package is the **control**. Each new idea is a **challenger** mailed against it, and the control keeps its place until something beats it.

## The Upgrade

Caples tells you how to run a fair split. Small mailers usually fail at three points he leaves to you.

### 1. Size the cell by expected responses

Response counts bounce around by roughly the square root of the count. A cell that "should" bring 25 orders can easily bring 18 or 32 with nothing changed at all. That gives you a planning formula and a reading rule.

```text
Cell size = target responses per cell / expected response rate

Noise check (two equal cells, A and B responses):
  The gap is probably real only if   A - B   is larger than   2 x square root of (A + B)
```

A common working target is about 100 responses per cell. Even then the check shows what you can see: 100 against 131 only just clears it. So a test of that size detects lifts of roughly 30 percent or more and is blind to small ones. If the cells you can afford will bring back 30 responses each, you can only detect a version that lifts response by about 60 percent or more. That decides what is worth testing.

### 2. Test in order of leverage

Spend scarce test cells where differences tend to be big enough to see:

| Order | Test | Typical question |
| --- | --- | --- |
| 1 | List | Which group of names responds at all? |
| 2 | Offer | Free trial, discount, gift or guarantee? |
| 3 | Format | Postcard, letter package or self-mailer? |
| 4 | Copy | Headline, lead, envelope line |

A small mailer who starts at row 4 is hunting for a 10 percent difference with a test that can only see 50.

### 3. Confirm before rollout

A first result usually flatters the winner. You picked it because it scored highest, and part of that score was luck that will not repeat. So mail the same two versions once more to fresh names, then apply this rule:

- **Roll out** if the challenger wins again and the two tests added together pass the noise check.
- **Budget on the confirming lift**, not the first one.
- **Keep the control** if the direction flips.

### 4. Keep a test log

One row per test: date, list, cell sizes, the single change, responses and revenue per cell, noise check result, decision. Without it, the same losing idea gets tested again in three years.

## How to Apply It

1. **Find your control's response rate** from the last comparable mailing.
2. **Compute the cell size** for 100 responses. If you cannot afford it, compute the responses you can afford and note the smallest lift you could detect.
3. **Pick the highest untested row** in the leverage table and change only that.
4. **Split at random.** Sort the file by a random number and alternate records. Never split by postcode, alphabet or date added.
5. **Key each cell** and mail both on the same day.
6. **Wait for the count to settle**, then run the noise check on responses and compare profit per thousand pieces, since an offer can lift response while lowering order value.
7. **Confirm, decide and log it.**

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernhill Seeds sells vegetable seed by mail order and has 30,000 lapsed customers. Its control reactivation letter offers free shipping and pulls 2 percent.

The owner wants to test a new headline. The arithmetic says no: at 2 percent, 100 responses needs 5,000 names per cell, and a headline rarely moves response by 30 percent. She tests the offer instead: free shipping against a free packet of a new tomato variety.

**Test 1** (6,000 names per cell, about 120 responses expected):

- Control: 118 orders. Challenger: 156 orders.
- Gap 38. Noise threshold: 2 x square root of 274 = 33. Passes. Apparent lift: 32 percent.

**Test 2, confirming** (another 6,000 fresh names per cell):

- Control: 121. Challenger: 143. Gap 22, threshold 32. On its own, not a clear read.
- Combined: 239 against 299. Gap 60, threshold 46. Passes, and the direction held.

Average order value was within a dollar in both cells, and the seed packet costs less than the postage waived, so profit per thousand favours the challenger too. The free packet becomes the new control for the remaining 6,000 names and next season's mailing. She budgets on the confirming lift of 18 percent, not the 32 percent that first excited her. The log records the headline idea as untested, waiting for a season when the file is larger.

## Common Mistakes

- **Declaring a winner on a handful of orders.** Run the noise check before you believe any gap.
- **Changing two things in the challenger.** You will not know which one worked. One change per cell, unless you are deliberately testing whole packages against each other.
- **Splitting by convenience.** North against south, or old names against new, tests the names. Randomise.
- **Counting too early.** Late replies can differ between versions. Use the same cut-off day for both cells.
- **Rolling out on the first lift.** Confirm, then plan on the smaller number.

## Action Step

Take your last mailing's response rate. Work out the cell size needed for 100 responses, then the number of responses your real budget buys per cell. Write one sentence: "With my file I can detect a lift of about ___ percent, so my next test will be ___." Start a test log with that as row one.

## Quiz

### Q1. Your two cells of 3,000 pieces returned 31 and 42 orders. What should you conclude?
- [ ] The challenger won by 35 percent and should be rolled out
- [ ] The test failed because the cells were not exactly equal
- [x] The gap is inside normal bounce, so you have no winner yet
- [ ] The control won because it is already proven

**Why:** The gap of 11 is smaller than 2 x square root of 73, about 17, so chance alone could explain it.

### Q2. A mailer with a 1 percent response rate can afford two cells of 4,000 names. Which test makes the best use of them?
- [x] Two clearly different offers, because only a large difference will be visible at about 40 responses per cell
- [ ] Two versions of the envelope teaser line
- [ ] A blue reply card against a green one
- [ ] Four headlines at 2,000 names each

**Why:** Small cells can only detect large differences, and offers and lists are where large differences tend to live.

### Q3. Your challenger beat the control by 40 percent in a first test that passed the noise check. What is the sound next move?
- [ ] Roll out to the whole file and forecast a 40 percent lift
- [ ] Discard the result because first tests are always wrong
- [ ] Test a new headline on the challenger straight away
- [x] Mail both versions again to fresh names and budget on the confirming result

**Why:** The first lift includes some luck from being picked as the winner; a confirming test shows how much of it survives.
