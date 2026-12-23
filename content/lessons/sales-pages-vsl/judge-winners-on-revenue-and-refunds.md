---
id: "sales-pages-vsl/judge-winners-on-revenue-and-refunds"
title: "Judge the Winner on Revenue and Refunds, Not Conversion Rate Alone"
track: "sales-pages-vsl"
module: 8
order: 4
level: "advanced"
summary: "Set one primary metric and three guardrails before a test begins, hold the verdict until the refund window closes, and log every result in a one-page test record."
objectives:
  - "Define a primary metric and guardrail thresholds for a page test before it starts"
  - "Apply a four-outcome decision rule to a challenger once the refund window has closed"
  - "Keep a one-page test record and recognize when a fading control needs a re-test"
builds_on:
  - "Established direct-response practice: the control stays until a challenger beats it in a fair test"
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: guardrail metrics"
tags: ["control-vs-challenger", "revenue-per-visitor", "refund-rate", "guardrail-metrics", "test-records"]
updated: "2026-12"
---

## The Core Idea

A page can raise its conversion rate by promising more than the product delivers. The orders arrive this week; the refunds, complaints and chargebacks arrive next month. If you crown winners on conversion rate at the moment the test ends, you will steadily select for overpromising. Judge on money kept and customers kept, and wait long enough to see both.

## The Baseline

Direct-response marketers call their best-performing piece the **control**. Every new version is a **challenger**, and it runs against the control under the same conditions: same period, same traffic, random split. The control is replaced only when a challenger beats it. The discipline protects you from changing a working page because you have grown tired of it.

The practice says little about what "beats" means. In mail order the answer was typically a response measure such as orders per thousand pieces mailed, and on the web it usually became conversion rate.

## The Upgrade

Ron Kohavi and his co-authors, writing about large-scale online experiments, separate the metric a test is trying to move from **guardrail metrics**: measures that must not get worse, whatever happens to the target. A change that wins on its target while breaching a guardrail does not ship. Bring that idea to the control and you get a stricter, more honest verdict.

### One primary metric, three guardrails

**Primary: revenue per visitor (RPV).** Total revenue divided by visitors sent to that version. It captures conversion rate and order value in one number, so a challenger that sells more of a cheaper option cannot hide.

**Guardrails,** with thresholds you write down before the test:

| Guardrail | How to measure | Example threshold |
| --- | --- | --- |
| Refund rate | Refunds ÷ orders, per version, after the full refund window | No more than 2 points above control |
| Complaints | Support tickets and disputes per 100 orders, tagged by version | No higher than control |
| Buyer quality | One behavior that predicts a good customer: completed onboarding, second purchase, still subscribed at day 30 | No lower than control |

The thresholds are yours to set. What matters is that they exist before you see results.

### The decision rule

| RPV | Guardrails | Verdict |
| --- | --- | --- |
| Higher | All hold | Challenger becomes the control |
| Higher | Any breached | Not a winner. Find what it promised that the product did not deliver |
| Similar | All hold or improve | Keep the control unless a guardrail improved meaningfully; then prefer the challenger |
| Lower | Any | Control stays. Record what you learned |

The verdict date is the day the refund window closes on the last order in the test, not the day traffic stops.

### The test record

One page per test, filed whether it won or lost:

```text
Test name and dates:
Hypothesis (leak, change, expected movement):
What differed (screenshots of both versions):
Visitors / orders / revenue per version:
RPV per version:
Refund rate, complaints, buyer-quality measure per version:
Verdict and date of verdict:
What we now believe about this buyer:
```

After a year this file is worth more than any public collection of famous ads, because it records what your buyers did.

### The re-test rule

Controls wear out as audiences see them repeatedly and competitors copy them. When a control's RPV has declined for three consecutive measurement periods with the traffic mix unchanged, re-run the strongest past challenger from your records before writing anything new. Conditions may have shifted in its favor.

## How to Apply It

1. **Tag every order with its page version** at checkout, so refunds and tickets can be traced back.
2. **Write the primary metric and guardrail thresholds** into the test record before launch.
3. **Run the test** to the order count or date fixed in your hypothesis.
4. **Take a provisional reading** of RPV when traffic stops, and label it provisional.
5. **Wait out the refund window,** then fill in refunds, complaints and the buyer-quality measure.
6. **Apply the decision rule** and file the record.

## Worked Example

*Hypothetical business; numbers are illustrative.* Stillframe sells a $149 photo-editing course for wedding photographers with a 30-day refund policy. The control page promises a consistent editing style. The challenger leads with a bolder claim: edit a full wedding in one evening. Each receives 4,000 visitors. Guardrails are set in advance: refund rate within 2 points of control, and at least as many buyers finishing module one.

| | Control | Challenger |
| --- | --- | --- |
| Orders | 120 (3.0%) | 156 (3.9%) |
| Revenue | $17,880 | $23,244 |
| RPV | $4.47 | $5.81 |
| Refund rate at day 30 | 6% | 24% |
| RPV after refunds | $4.20 | $4.42 |
| Finished module one | 71% | 48% |

On the day traffic stopped, the challenger looked like a 30% improvement. After the window, it is ahead by 22 cents per visitor, about 5%, and both guardrails are breached. Refund notes repeat one theme: buyers expected a one-click process and found a course that takes several weeks of practice.

Verdict: not a winner. The owner, Mirela, does not discard the finding, though. The record notes that speed is a stronger appeal than consistency for this audience. Her next challenger keeps the speed angle but states the honest version: a repeatable workflow that brings editing time down over your first five weddings, with the practice requirement stated beside the price.

## Common Mistakes

- **Calling the test when traffic ends.** Refunds have not arrived. Mark the reading provisional and set a verdict date.
- **Setting guardrails after seeing the result.** You will draw them around the answer you want. Write them first.
- **Filing only the wins.** Losses tell you which appeals and proofs your buyers reject. Record every test.
- **Treating a guardrail breach as a reason to weaken the refund policy.** The page is the cause. Correct the promise, not the guarantee.
- **Replacing a fading control with something untested.** Re-run your best past challenger against it first.

## Action Step

Create the test record template in a document and fill it in for your most recent page test, or your current page if you have never tested. Write your primary metric, your three guardrails and a threshold for each. Then check whether your checkout records which page version each order came from; if it does not, note the change needed.

## Quiz

### Q1. A challenger raises conversion rate from 2% to 2.6%, but more buyers choose the cheaper tier and revenue per visitor is flat. Guardrails hold. What is the verdict?
- [ ] Challenger wins, because conversion rate rose
- [x] Control stays unless a guardrail meaningfully improved
- [ ] Challenger wins, because more customers is always better
- [ ] The test is invalid and must be rerun

**Why:** RPV is the primary metric. With RPV similar and guardrails merely holding, the decision rule keeps the control.

### Q2. Your refund window is 60 days. A two-week test ends today with the challenger ahead on revenue per visitor. When can you declare a winner?
- [ ] Today, since the test has finished
- [ ] In two weeks, to match the test length
- [ ] As soon as the first refund arrives
- [x] Sixty days after the last order in the test

**Why:** The refund guardrail cannot be read until every order in the test has passed through the full refund window.

### Q3. A challenger wins clearly on revenue per visitor after refunds, but its buyers complete onboarding far less often than the control's. What should you do?
- [x] Treat it as a breach, investigate what the page led buyers to expect, and do not crown it
- [ ] Crown it, since net revenue is what counts
- [ ] Remove the onboarding measure from future tests
- [ ] Split traffic permanently between both pages

**Why:** Buyer quality is a guardrail because it predicts retention, repeat purchase and referrals that a single test's revenue figure does not capture.
