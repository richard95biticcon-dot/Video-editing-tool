---
id: "retention-ltv/churn-reason-codes-root-cause"
title: "Treat Every Lost Customer as Data: Build Churn Reason Codes That Find Root Causes"
track: "retention-ltv"
module: 5
order: 1
level: "intermediate"
summary: "Set up a two-column churn log with eight root-cause codes and a monthly review that ranks losses by revenue and assigns one fix."
objectives:
  - "Record the stated reason and the root cause of each lost customer as two separate fields"
  - "Trace a price complaint to missing value, poor fit or a real budget limit using four questions"
  - "Run a monthly review that ranks root causes by lost revenue and assigns one fix to one owner"
builds_on:
  - "Fred Reichheld — Learning from Customer Defections (Harvard Business Review): search for the root causes of customer departures"
  - "Fred Reichheld and W. Earl Sasser — Zero Defections: Quality Comes to Services (Harvard Business Review): treat lost customers the way manufacturers treat defects"
tags: ["churn", "reason-codes", "root-cause", "churn-diagnosis", "retention"]
updated: "2026-12"
---

## The Core Idea

A cancellation is the most honest piece of feedback your business receives, and most businesses file it under a
single word. What a customer says on the way out is a clue, not a cause. Record both, in separate fields, and a
pile of goodbyes turns into a ranked list of things you can fix.

## The Baseline

In the Harvard Business Review article *Zero Defections: Quality Comes to Services*, Fred Reichheld and W. Earl
Sasser argued that service companies should treat lost customers the way manufacturers had learned to treat
defects. A factory does not shrug at a failed unit. It finds the step that produced the failure and changes that
step. Reichheld developed the idea in a later article, *Learning from Customer Defections*, which is about
searching for the root causes of departures.

His argument was that a departing customer points at something specific that went wrong, that the people leaving
can show you weaknesses that are hard to see from inside the business, and that the learning only happens if
senior people take it seriously. Without that, each loss is treated as bad luck and the same failure keeps
repeating.

## The Upgrade

The principle is sound, but it gives you no filing system. In practice a team adds a dropdown to the cancellation
form, half the answers come back as "too expensive" or "other", and nobody knows what to do next. Three additions
make it work.

### 1. Two fields, never one

**Stated reason** is what the customer told you, in their words. **Root cause** is your judgment, after a look at
the account, of what in your business produced the loss. The stated reason is evidence. Only the root cause gets
counted.

### 2. Eight root-cause codes and an avoidable flag

| Code | Root cause | Usually avoidable? |
| --- | --- | --- |
| FIT | Sold to someone the offer was never built for | Yes, at the sale |
| START | Never got set up or reached a first result | Yes |
| VALUE | Used it, but the result was missing or invisible to them | Yes |
| FAIL | A product fault or service failure, or a slow response to one | Yes |
| ALT | A specific alternative did the job better or more simply | Sometimes |
| DONE | The need ended or they outgrew you | No |
| LIFE | Closure, relocation or a budget cut unrelated to you | No |
| PAY | Payment failed and was never recovered | Mostly |

Add a yes or no **avoidable** flag to every row. It keeps the review focused on what you control and stops
unavoidable losses being used as an excuse for the rest. Keep "other" out of the list. If an account truly fits
nothing, write a sentence, and add a code when the same sentence appears three times.

### 3. The price trace

"Too expensive" is a stated reason, never a root cause. A customer who is getting the result rarely leads with
price. Ask four questions in order and stop at the first no:

1. Were they the kind of customer the offer was built for? No: **FIT**.
2. Did they complete setup and reach a first result? No: **START**.
3. Could they see the result, and was it the one they bought for? No: **VALUE**.
4. Was everything delivered without a serious failure? No: **FAIL**.

If all four are yes, look for a named alternative (**ALT**) or a real change in their budget (**LIFE**). Only an
account that survives all of that tells you something about your pricing.

## How to Apply It

1. **Create the log.** One row per lost customer: date, monthly revenue lost, tenure in months, stated reason,
   root-cause code, avoidable flag, a one-line note.
2. **Code within five working days.** Whoever knew the account best codes it while the details are fresh, using
   the usage record and message history, not memory alone.
3. **Run the price trace** on every row where the stated reason mentions cost, budget or value for money.
4. **Hold a 45-minute monthly review.** Total the lost revenue by root-cause code and sort from largest to smallest.
5. **Pick the largest avoidable code and assign one fix,** with one owner and a date. One, not five.
6. **Open next month's review with last month's fix.** Has that code's lost revenue fallen? If it has not after
   two or three months, the fix or the diagnosis was wrong.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernline installs and maintains office plants on monthly
contracts averaging $240. It has about 180 clients and lost 11 last quarter, worth $2,900 in monthly revenue. The
cancellation notes say "cutting costs" seven times, and the owner has been considering a cheaper plan.

The operations lead codes all 11 with the two-field method. Three cost-cutters had closed or downsized their
office: **LIFE**, unavoidable. The other four go through the price trace. All were a good fit and had been set up
properly, so the trace reaches question three. Their visit logs show plants replaced repeatedly and no report of
what Fernline had done each month. The office managers who signed could not tell the service from a cheaper
watering-only competitor. That is **VALUE**.

| Root cause | Accounts | Monthly revenue lost |
| --- | --- | --- |
| VALUE | 4 | $1,150 |
| LIFE | 3 | $640 |
| FAIL | 2 | $610 |
| START | 1 | $280 |
| PAY | 1 | $220 |

The fix assigned is not a cheaper plan. The account manager will send a monthly photo report listing plants
replaced, problems caught and the next visit date, starting with the 40 largest accounts by the first of next
month. The following review tracks VALUE revenue lost, and the two FAIL accounts wait their turn.

## Common Mistakes

- **Letting the customer's dropdown choice stand as the cause.** Keep it as the stated reason and code the root
  cause yourself after checking the account.
- **Ranking by headcount.** Five small accounts can matter less than one large one. Sort by revenue lost, then
  check the count as a second view.
- **Coding in a batch at quarter end.** Detail fades within weeks. Code each loss within five working days.
- **Assigning a fix for every code.** A team that chases six causes moves none of them. One fix a month, measured.
- **Using the unavoidable flag generously.** If more than about half your losses are marked unavoidable, re-read
  the notes with a colleague who has no stake in the answer.

## Action Step

Open a spreadsheet and create the seven columns from step 1. Enter your last ten lost customers from memory and
records, fill in the stated reason for each, then run the price trace on any that mention cost. Total the lost
revenue by code and write the largest avoidable code at the top of the sheet.

## Quiz

### Q1. A customer cancels saying the service costs too much. Their record shows they finished setup but never used the main feature after week two. How should you code the root cause?
- [ ] PRICE, because that is what the customer said
- [ ] LIFE, because budgets are outside your control
- [x] VALUE or START, depending on whether they ever reached a first result
- [ ] ALT, because they must have found something cheaper

**Why:** A price complaint is a stated reason. The record shows no ongoing result, so the trace stops at the setup or value question before price is ever considered.

### Q2. Your monthly review shows FIT caused six small losses worth $900 and FAIL caused two large losses worth $2,400. Both are avoidable. Which gets this month's fix?
- [x] FAIL, because it accounts for the most lost revenue
- [ ] FIT, because it has the most accounts
- [ ] Both, split between two owners
- [ ] Neither until another quarter of data is in

**Why:** The review ranks by revenue lost and assigns one fix. FIT stays on the list and is watched, but the larger leak goes first.

### Q3. After three months, 70 percent of your lost customers are flagged unavoidable. What is the most sensible response?
- [ ] Conclude that churn is mostly outside your control and stop the reviews
- [ ] Remove the flag because it is not useful
- [ ] Switch to asking customers to choose their own code
- [x] Have someone with no stake in the accounts re-code a sample to check the flag is not being used as an excuse

**Why:** The flag is a judgment call that drifts toward comfort. An independent second coding tests whether those losses were really beyond your reach.
