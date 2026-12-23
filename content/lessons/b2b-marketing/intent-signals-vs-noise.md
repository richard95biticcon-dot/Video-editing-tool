---
id: "b2b-marketing/intent-signals-vs-noise"
title: "Intent Signals: Separate Real Buying Research From Noise in the Dark Funnel"
track: "b2b-marketing"
module: 8
order: 2
level: "advanced"
summary: "Grade every intent signal by how it was observed, act only when two independent signals agree on a fit account, and back-test each signal against last quarter's deals."
objectives:
  - "Rank intent signals into reliability tiers by source and by how directly they were observed"
  - "Apply a two-signal rule to decide when an account deserves sales or marketing action"
  - "Back-test a signal against past opportunities to see whether it predicted anything"
builds_on:
  - "Latané Conant (6sense) — No Forms. No Spam. No Cold Calls.: the dark funnel of anonymous buyer research"
tags: ["intent-data", "dark-funnel", "account-scoring", "signals", "privacy"]
updated: "2026-12"
---

## The Core Idea

An intent signal is a claim that an account is researching a purchase. Some of those claims are direct observations and some are statistical guesses sold with a confident label. Before a signal is allowed to trigger a call or a budget line, it has to earn that right twice: by how it was collected, and by whether it predicted your own past deals.

## The Baseline

In *No Forms. No Spam. No Cold Calls.*, Latané Conant of 6sense describes the dark funnel: the research a buying team does anonymously, on your site, on review sites and across the wider web, long before anyone fills in a form. Her argument is that waiting for a form fill means arriving late, and that forms, mass email and untargeted calls irritate buyers. The alternative is to detect which accounts are researching, work out roughly where they are in their process, and engage with something relevant.

The idea is sound. Buyers do research out of sight, and timing matters in a market where few accounts are buying at any moment.

## The Upgrade

The gap is quality control. Signals vary enormously in reliability, vendors do not always show how a signal is built, and a dashboard full of "surging" accounts feels like insight whether or not it is. Three tools close the gap.

### 1. A reliability rubric

| Tier | Source | Examples | Weakness |
| --- | --- | --- | --- |
| A | Your own properties | Pricing or comparison page visits from an identified account, product trial activity, email replies, event attendance | Low volume; only sees accounts that already found you |
| B | Review and comparison sites | An account viewing your category, your profile or a head-to-head comparison | Depends on the site's own identification method |
| C | Third-party topic data | An account reading more than usual about a topic across publisher networks | Broad topics, modelled identity, a method that is often hard to inspect |

Then ask four questions of any signal and lower its tier by one for each "no":

- **Observed, not inferred?** Was a behavior recorded, or modelled?
- **Specific?** Is it about your category or you, rather than a wide topic such as "cloud security"?
- **Recent?** Did it happen in the last 30 days?
- **Resolved to the right account?** Network-address matching can land on the wrong company, a parent group or a home internet provider.

### 2. The two-signal rule

```text
Act on an account only when:
- it fits your ideal customer profile, AND
- two INDEPENDENT signals agree within 30 days
  (different sources, not two readings from one vendor), AND
- at least one of them is tier A or B.

One tier C signal alone  -> no outreach; add to an ad audience at most.
A + B or A + A           -> a sales development rep (SDR) researches and
                            sends a relevant message.
Hand-raiser              -> overrides everything; route to sales now.
```

### 3. The back-test

Take every opportunity opened last quarter among fit accounts, won or lost. For each signal, check whether it fired on that account in the 90 days before the opportunity opened. Then compare:

```text
Flagged rate = flagged accounts that opened an opportunity / all flagged accounts
Base rate    = unflagged accounts that opened an opportunity / all unflagged accounts
Lift         = flagged rate / base rate
```

Lift near 1 means the signal told you nothing. Keep paying only for signals that clear a lift you set in advance, and repeat the test twice a year because sources change.

**On privacy.** Consent and tracking rules differ by country and keep changing, and this lesson is not legal advice. Ask each data provider how the data was collected and on what consent basis, and involve whoever owns privacy at your company. Separately from the law, do not open with what you observed. Lead with something useful about the problem, not with a line that reveals you were watching.

## How to Apply It

1. **List every signal you receive**, including free ones from your own analytics, and assign each a tier.
2. **Run the four questions** and downgrade where needed. Ask vendors to explain identification in writing.
3. **Back-test each signal** against last quarter's opportunities and a list of fit accounts that opened none.
4. **Set the action rules** using the two-signal template, and write them into the SDR playbook.
5. **Cut or renegotiate** any paid signal with lift close to 1.
6. **Log every signal-triggered outreach** with the signals that caused it, so next quarter's back-test covers actions as well as predictions.

## Worked Example

*Hypothetical business; numbers are illustrative.* Sorrel Audit sells supplier-audit software to cosmetics manufacturers. It has 400 fit accounts, and 29 of them opened an opportunity last quarter. The marketing manager back-tests three signals.

| Signal | Flagged | Flagged that opened | Flagged rate | Base rate | Lift |
| --- | --- | --- | --- | --- | --- |
| Third-party topic surge (tier C) | 120 | 9 | 7.5% | 20 of 280 = 7.1% | about 1 |
| Review-site category views (tier B) | 30 | 8 | 26.7% | 21 of 370 = 5.7% | about 4.7 |
| Pricing page visit, identified account (tier A) | 40 | 14 | 35.0% | 15 of 360 = 4.2% | about 8 |

The topic feed, the most expensive of the three, performed no better than chance. SDRs had been calling every surging account and reporting poor conversations. The new rule: topic surge alone moves an account into a low-cost ad audience and nothing more. A pricing page visit plus a review-site view within 30 days triggers SDR research and a message built around the audit deadline that account type usually faces. Twelve accounts met that bar in the following month, a workload two SDRs can handle with care.

The manager notes the limits: 29 opportunities is a small sample, so the topic feed gets one more quarter at a reduced contract before a final decision.

## Common Mistakes

- **Counting one vendor twice.** Two scores from the same provider share the same blind spots. Independence means different sources.
- **Treating a surge as a lead.** A topic reading is about an account, often loosely. It names no person and no need. Use it to prioritize, not to dial.
- **Skipping the fit check.** Strong signals from accounts you cannot serve waste the most time. Fit comes first in the rule.
- **Back-testing only on wins.** Without the unflagged base rate you cannot tell prediction from coincidence.
- **Opening with the signal.** Telling a buyer what you saw them read damages trust. Offer relevance without the surveillance.

## Action Step

Pick the one intent signal your team acts on most. Pull last quarter's opportunities and count how many had that signal in the 90 days before they opened. Then count how many flagged accounts opened nothing, and how many fit accounts you have in total. Write the flagged rate, the base rate and the lift on one line and share it with your SDR lead.

## Quiz

### Q1. A fit account shows a third-party topic surge and, the same week, a second surge score from the same provider on a related topic. What does the two-signal rule say?
- [ ] Act now, because two signals agree
- [ ] Route to sales as a hand-raiser
- [ ] Ignore the account for the rest of the quarter
- [x] Do not start outreach; these are not independent signals and neither is tier A or B

**Why:** Both readings come from one source with one method, so they do not confirm each other, and the rule also requires at least one higher-tier signal.

### Q2. Your back-test shows 12 percent of flagged accounts opened an opportunity, against 11 percent of unflagged fit accounts. What is the right conclusion?
- [x] The signal has almost no predictive value for you
- [ ] The signal works, because 12 percent of flagged accounts became opportunities
- [ ] The signal should be given to more SDRs to raise the rate
- [ ] Unflagged accounts should be removed from the target list

**Why:** Lift is roughly 1, which means flagged accounts behaved like everyone else. The flagged rate alone looks respectable only until it is set beside the base rate.

### Q3. An SDR wants to email a prospect saying the company noticed them comparing vendors on a review site. What is the better approach?
- [ ] Send it; specificity proves relevance
- [ ] Wait until the prospect fills in a form, since any contact before that would be intrusive
- [x] Be useful on the comparison question without revealing what you observed
- [ ] Phone instead, so nothing is in writing

**Why:** The signal should shape timing and topic, not appear in the message. Naming the observation feels intrusive and can raise consent questions that vary by country.
