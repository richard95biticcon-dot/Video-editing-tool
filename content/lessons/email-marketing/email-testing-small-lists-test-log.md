---
id: "email-marketing/email-testing-small-lists-test-log"
title: "Tests a Small List Can Trust: Judge on Clicks and Revenue, and Keep a Test Log"
track: "email-marketing"
module: 8
order: 2
level: "advanced"
summary: "Set a conversion floor, test big differences across repeated sends, and record every result in a log, so a small list produces findings you can act on."
objectives:
  - "Choose the right judging metric for a test and set a minimum conversion count before calling a winner"
  - "Design a repeated-send test of a large difference that a list of a few thousand can resolve"
  - "Keep a test log that records hypothesis, result, verdict and the change that follows"
builds_on:
  - "Claude Hopkins — Scientific Advertising: test on a small scale with tracked responses before committing"
tags: ["ab-testing", "small-lists", "test-log", "email-testing", "measurement"]
updated: "2026-12"
---

## The Core Idea

Most email tests on small lists produce a winner that is really a coin flip. The fix is not a bigger list. It is to count the right thing, refuse to decide until you have counted enough of it, and test differences large enough to show up at your size.

## The Baseline

Claude Hopkins argued in *Scientific Advertising* that advertising questions should be settled by measured response, not by debate. His method was to try an approach cheaply on a small audience, trace the replies and sales each version produced using keyed coupons, compare cost against return, and only then spend at scale. Opinions, including the advertiser's own, did not count as evidence.

Email looks like the perfect home for that method: splitting a list is free and results arrive in hours. Most email platforms now include an automatic split test for exactly this reason.

## The Upgrade

Hopkins counted orders and enquiries. The default email test counts something else. A typical tool sends two subject lines to a slice of the list, waits an hour or two, and sends the version with more **opens** to everyone else. That breaks his principle in three ways.

- **The metric is wrong.** Recorded opens include machine-generated ones, and an open is not a response anyway.
- **The count is too small.** A slice of a 3,000-person list yields a handful of clicks per version. Gaps of that size appear by chance all the time.
- **The window is too short.** People who read in the first two hours are not the whole list.

Four decision rules repair it.

**Rule 1: judge on the number closest to money that you can count enough of.** Offer and price tests are judged on orders or revenue per recipient. Angle, format and call-to-action tests are judged on unique clicks per delivered. Nothing is judged on opens.

**Rule 2: set a floor before you send.** As a working floor, do not call a result until each version has about 100 of the conversion you are judging on. Below that, log it as "no call". This is a practical guard against noise, not a guarantee of certainty.

**Rule 3: require a big gap.** At roughly 100 conversions per version, treat anything under about a 30 percent relative difference as a tie. Chance alone regularly produces gaps smaller than that.

**Rule 4: if one send cannot reach the floor, repeat the contrast.** Pick one large difference, such as offer, angle, length or format, and run that same A-versus-B contrast across several sends with a fresh random 50/50 split each time. Add the counts together. Call a winner only when the pooled count clears the floor and the same side led in most of the individual sends.

Small differences, such as one word in a subject line, are not testable on a small list. Stop testing them and use judgment.

### The test log

```text
Test no. / dates:
Hypothesis: Because [observation], [version B] will beat [version A] on [metric].
What differs (one thing):
Judging metric and floor:
Sends included:
Result: A = [count / rate]   B = [count / rate]
Same side ahead in how many sends:
Verdict: win / loss / no call
What changes next:
```

A "no call" is a legitimate entry. Over a year the log is worth more than any single test, because it stops you re-running questions you have already answered.

## How to Apply It

1. **Turn off automatic winner selection on opens.** Send each version to a random half of the full list.
2. **Check what your list can count.** Multiply half your list by your usual click rate. If the answer is far below 100, plan a repeated-send test from the start.
3. **Choose one large contrast** tied to a real decision, and write the hypothesis in the log before sending.
4. **Run it for the planned number of sends.** Do not stop early because one side jumps ahead.
5. **Collect results after at least three days per send**, so late readers and buyers are included.
6. **Pool, apply the floor and gap rules, and record the verdict**, including what you will now do differently.

## Worked Example

*Hypothetical business; numbers are illustrative.* Switchback Plans sells downloadable training plans to a list of 3,200 amateur trail runners. Its platform has been picking subject-line winners after two hours. The latest: version A opened at 41 percent and version B at 38 percent, so A went to the rest of the list. When the owner checks later, B's slice had produced more clicks and more orders, on counts too small to mean anything either way.

He switches method. The question he cares about is the angle of his weekly plan email: **"race-ready in twelve weeks"** (A) against **"avoid the three mistakes that end a first trail race early"** (B). Half the list is 1,600 people, and his click rate is around 4 percent, so one send gives about 64 clicks per version. That is under the floor. Two sends would clear it, but he plans four so he can also see whether the same side leads each time.

| Send | A clicks | B clicks | A orders | B orders |
| --- | --- | --- | --- | --- |
| 1 | 55 | 71 | 8 | 11 |
| 2 | 49 | 80 | 7 | 13 |
| 3 | 58 | 69 | 9 | 10 |
| 4 | 50 | 81 | 7 | 13 |
| **Pooled** | **212** | **301** | **31** | **47** |

Clicks clear the floor on both sides, B leads by about 42 percent, and B was ahead in all four sends. Verdict: win for the mistakes angle on clicks. Orders point the same way but are below the floor, so the log says "orders consistent, not proven". The change: mistake-led openings become the default, and the next test compares plan bundles against single plans, judged on revenue.

## Common Mistakes

- **Letting the tool decide on opens.** Split 50/50 yourself and judge on clicks or revenue.
- **Stopping when one side pulls ahead.** Early leads reverse often. Fix the number of sends in advance.
- **Changing several things at once.** If subject, offer and layout all differ, you learn nothing reusable. One contrast per test.
- **Testing trivia.** Button colors and single words need far more volume than you have. Test offers and angles.
- **Recording only wins.** Losses and no-calls stop you repeating work. Log every test.

## Action Step

Create the test log as a document or spreadsheet with the nine fields above. Then work out half your list multiplied by your usual click rate, decide how many sends your next test needs to reach 100 clicks per version, and write the hypothesis for one large contrast you will start on your next send.

## Quiz

### Q1. Your list has 2,000 subscribers and a click rate near 3 percent. You want to learn whether a story opening beats a direct opening. What is the best design?
- [ ] Send each version to 10 percent and let the tool pick on opens after an hour
- [x] Split 50/50 and repeat the same contrast over several sends, pooling clicks until each side passes the floor
- [ ] Run one 50/50 send to the full list, wait three days for late readers, and go with whichever side has more unique clicks
- [ ] Test it once on the 200 most engaged subscribers

**Why:** One send yields about 30 clicks per version, far too few to separate signal from chance. Repeating the contrast and pooling is the way a small list reaches a usable count.

### Q2. After a planned test, version A has 104 clicks and version B has 118. What goes in the log?
- [ ] Win for B, because both versions cleared the floor of 100 and B finished ahead
- [ ] Win for A, because B's lead is suspicious
- [ ] Nothing, since the test failed
- [x] No call: the floor was met but the gap is well within what chance produces

**Why:** A gap of about 13 percent at this count is treated as a tie under the gap rule. Recording it as a no-call keeps the log honest and prevents a false lesson.

### Q3. Which test is the best use of a 3,500-person list?
- [x] A payment-plan offer against a single-payment offer, judged on revenue per recipient across repeated sends
- [ ] An emoji against no emoji in the subject line, judged on opens
- [ ] Two shades of button color, judged on clicks from one send
- [ ] Sending at 9am against 10am, judged on opens

**Why:** A small list can only resolve large differences tied to money. The offer test is big enough to detect and is judged on the metric that matters.
